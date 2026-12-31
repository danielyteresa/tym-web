// Fotos opcionales de los entrenamientos (bucket privado 'workout-photos').
// Se reducen en el teléfono antes de subir; al volver a dibujarlas se pierden los
// metadatos del archivo, incluida la ubicación.
import { supabase } from './supabase.js';
import { isHeic } from './heic.js';

const BUCKET = 'workout-photos';
const MAX_SIDE = 1080;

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
    return await new Promise((res, rej) => {
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('photo_format'))), 'image/jpeg', 0.8);
    });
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
  return path;
}

export async function removePhoto({ duelId, day, path }) {
  const { error } = await supabase.rpc('set_checkin_photo', { p_duel: duelId, p_day: day, p_path: null });
  if (error) throw error;
  dropFile(path);
}

/** Borra el archivo sin esperar (si falla, solo queda un archivo suelto que nadie enlaza). */
export function dropFile(path) {
  supabase.storage.from(BUCKET).remove([path]).then(() => {}, () => {});
}

export async function photoUrl(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}
