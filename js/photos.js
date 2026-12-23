// Fotos opcionales de los entrenamientos (bucket privado 'workout-photos').
// Se reducen en el teléfono antes de subir; al volver a dibujarlas se pierden los
// metadatos del archivo, incluida la ubicación.
import { supabase } from './supabase.js';

const BUCKET = 'workout-photos';
const MAX_SIDE = 1080;

/** Abre la cámara o la galería. Resuelve con el archivo, o null si se cancela. */
export function pickPhoto() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', () => resolve(input.files[0] ?? null));
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

export async function shrinkPhoto(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * k));
  canvas.height = Math.max(1, Math.round(img.height * k));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return new Promise((res, rej) => {
    canvas.toBlob((b) => (b ? res(b) : rej(new Error('bad_image'))), 'image/jpeg', 0.8);
  });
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
