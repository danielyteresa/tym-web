// Fotos opcionales de los entrenamientos (bucket privado 'workout-photos').
// Se reducen en el teléfono antes de subir; al volver a dibujarlas se pierden los
// metadatos del archivo, incluida la ubicación.
import { supabase } from './supabase.js';
import { isHeic } from './heic.js';

const BUCKET = 'workout-photos';
const MAX_SIDE = 1080;
const MAX_BYTES = 150 * 1024;            // peso al que se intenta llegar
const QUALITIES = [0.8, 0.7, 0.6, 0.5];  // el mismo número pesa mucho más en iPhone que en Android
const KEEP = 'tym-photos';               // copia en el dispositivo, solo de los últimos días

/** En Android el selector de fotos ya no ofrece la cámara: hay que preguntar antes. En iPhone sí la ofrece. */
export const needsSourceChoice = () => /android/i.test(navigator.userAgent);

/** Abre el selector (o la cámara directamente). Resuelve con el archivo, o null si se cancela. */
export function pickPhoto({ camera = false } = {}) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (camera) input.setAttribute('capture', 'environment');
    input.hidden = true;
    const done = (file) => { input.remove(); resolve(file); };
    input.addEventListener('change', () => done(input.files[0] ?? null));
    input.addEventListener('cancel', () => done(null));
    document.body.append(input);   // suelto, el navegador puede descartarlo mientras se usa la cámara
    input.click();
  });
}

/** Segunda forma de abrir una imagen: aguanta fotos que createImageBitmap rechaza. */
async function decodeWithImg(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { img, width: img.naturalWidth, height: img.naturalHeight, free: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function decode(blob) {
  try {
    const img = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    return { img, width: img.width, height: img.height, free: () => img.close() };
  } catch {
    return decodeWithImg(blob);
  }
}

/** Reduce la foto a JPEG. Falla con 'photo_unreadable', 'photo_heic' o 'photo_format'. */
export async function shrinkPhoto(file) {
  let bytes;
  // Se copia entera a memoria: las fotos que están solo en la nube fallan aquí y no a medias.
  try { bytes = new Uint8Array(await file.arrayBuffer()); } catch { throw new Error('photo_unreadable'); }
  if (!bytes.length) throw new Error('photo_unreadable');
  let pic;
  try {
    pic = await decode(new Blob([bytes], { type: file.type }));
  } catch {
    throw new Error(isHeic(bytes) ? 'photo_heic' : 'photo_format');
  }
  try {
    const k = Math.min(1, MAX_SIDE / Math.max(pic.width, pic.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(pic.width * k));
    canvas.height = Math.max(1, Math.round(pic.height * k));
    canvas.getContext('2d').drawImage(pic.img, 0, 0, canvas.width, canvas.height);
    let blob;
    for (const q of QUALITIES) {
      blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', q));
      if (!blob) throw new Error('photo_format');
      if (blob.size <= MAX_BYTES) break;
    }
    return blob;
  } finally {
    pic.free();
  }
}

/** Sube la foto y la enlaza al día. Devuelve la ruta nueva. */
export async function savePhoto({ duelId, userId, day, blob, oldPath }) {
  const path = `${duelId}/${userId}/${day}-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw error;
  const { error: linkErr } = await supabase.rpc('set_checkin_photo', { p_duel: duelId, p_day: day, p_path: path });
  if (linkErr) { dropFile(path); throw linkErr; }
  if (oldPath) dropFile(oldPath);
  const job = Promise.resolve(URL.createObjectURL(blob));   // la mía ya la tengo: no se descarga
  ready.set(path, job);
  keep(path, blob, job);
  return path;
}

export async function removePhoto({ duelId, day, path }) {
  const { error } = await supabase.rpc('set_checkin_photo', { p_duel: duelId, p_day: day, p_path: null });
  if (error) throw error;
  dropFile(path);
}

/** Borra el archivo sin esperar (si falla, solo queda un archivo suelto que nadie enlaza). */
export function dropFile(path) {
  forget(path);
  supabase.storage.from(BUCKET).remove([path]).then(() => {}, () => {});
}

// ---------- Ver fotos sin esperar ----------
const ready = new Map();   // ruta → promesa con la dirección local de la foto
const keyOf = (path) => `/_foto/${path}`;
const openKeep = async () => { try { return await caches.open(KEEP); } catch { return null; } };   // sin caché, se descarga

/** Guarda la copia, salvo que la foto se haya borrado o se haya cerrado sesión mientras tanto. */
async function keep(path, blob, job) {
  const store = await openKeep();
  if (!store || ready.get(path) !== job) return;
  await store.put(keyOf(path), new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })).catch(() => {});
  if (ready.get(path) !== job) await store.delete(keyOf(path));
}

/** Dirección local de la foto: de la memoria, de la copia del dispositivo o, si no, del servidor. */
export function photoUrl(path) {
  if (ready.has(path)) return ready.get(path);
  const job = (async () => {
    const saved = await (await openKeep())?.match(keyOf(path));
    if (saved) return URL.createObjectURL(await saved.blob());
    // download() es una sola petición; con enlace firmado eran dos.
    const { data, error } = await supabase.storage.from(BUCKET).download(path);
    if (error) throw error;
    keep(path, data, job);
    return URL.createObjectURL(data);
  })();
  ready.set(path, job);
  job.catch(() => { if (ready.get(path) === job) ready.delete(path); });
  return job;
}

function forget(path) {
  ready.get(path)?.then((url) => URL.revokeObjectURL(url), () => {});
  ready.delete(path);
  openKeep().then((store) => store?.delete(keyOf(path))).catch(() => {});
}

/** ¿Sobra esta copia? Las de días viejos y las de este duelo que ya no están enlazadas. */
export function isStale(path, { duelId, paths, since }) {
  const [duel, , file = ''] = path.split('/');
  return file.slice(0, 10) < since || (duel === duelId && !paths.includes(path));
}

/** Trae de antemano las fotos que se ven en el historial, de una en una, y limpia las que sobran. */
export async function preloadPhotos({ duelId, paths, since }) {
  const store = await openKeep();
  for (const req of await store?.keys() ?? []) {
    const path = decodeURIComponent(new URL(req.url).pathname).slice('/_foto/'.length);
    if (isStale(path, { duelId, paths, since })) forget(path);
  }
  if (navigator.connection?.saveData) return;
  for (const path of paths) {
    try { await photoUrl(path); } catch { return; }   // sin red: se pedirá al tocar el día
  }
}

/** Al cerrar sesión no queda ninguna foto en el dispositivo. */
export async function forgetPhotos() {
  for (const job of ready.values()) job.then((url) => URL.revokeObjectURL(url), () => {});
  ready.clear();
  try { await caches.delete(KEEP); } catch { /* sin caché no hay nada que borrar */ }
}
