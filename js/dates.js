// Utilidades de fechas. Todas las fechas de negocio son strings 'YYYY-MM-DD'
// en la zona horaria del duelo. Nunca se usa la hora local del dispositivo.

/** "Hoy" en la zona horaria indicada, como 'YYYY-MM-DD'. */
export function todayIn(timeZone, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

/** Suma n días a un 'YYYY-MM-DD' (aritmética en UTC sobre el string). */
export function addDays(ymd, n) {
  const d = new Date(ymd + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** true si el día es sábado o domingo. */
export function isWeekend(ymd) {
  const g = new Date(ymd + 'T00:00:00Z').getUTCDay();
  return g === 0 || g === 6;
}

/** Lunes de la semana del día dado (las semanas van de lunes a domingo). */
export function weekStart(ymd) {
  const g = new Date(ymd + 'T00:00:00Z').getUTCDay();   // 0 = domingo
  return addDays(ymd, -((g + 6) % 7));
}

/** Lista de días desde `from` hasta `to` (ambos incluidos). */
export function dayRange(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Zona horaria del dispositivo (se envía al crear o buscar un duelo). */
export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
