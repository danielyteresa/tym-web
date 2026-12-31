/** HEIC/HEIF: el formato "alta eficiencia" de algunas cámaras. Chrome no sabe abrirlo. */
export function isHeic(bytes) {
  const text = String.fromCharCode(...bytes.subarray(4, 12));
  return /^ftyp(hei|hev|mif1|msf1)/.test(text);
}
