// Felicitaciones rápidas. Las claves deben coincidir con supabase/migrations/009_weekly_league.sql.
export const KUDOS = Object.freeze([
  { key: 'aplauso', emoji: '👏', label: 'Aplauso' },
  { key: 'fuerza',  emoji: '💪', label: 'Fuerza' },
  { key: 'fuego',   emoji: '🔥', label: 'Fuego' },
]);
export const kudosEmoji = (key) => KUDOS.find((k) => k.key === key)?.emoji ?? '👏';
