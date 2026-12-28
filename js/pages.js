// Supabase entrega como máximo 1000 filas por consulta. Esto pide todas, por páginas.
const PAGE = 1000;

/**
 * `query()` crea la consulta (con `count: 'exact'` y un orden fijo) y devuelve algo con `.range()`.
 * Avanza según lo recibido, así que funciona aunque el tope del proyecto sea menor que PAGE.
 */
export async function fetchAll(query) {
  const rows = [];
  for (;;) {
    const { data, count, error } = await query().range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (!data.length || rows.length >= (count ?? 0)) return rows;
  }
}
