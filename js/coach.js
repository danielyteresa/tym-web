// La voz de Tym: dos avisos al día, uno en la mañana (8:00) y otro en la noche (21:00).
// La app muestra la misma frase en el marcador. FUNCIONES PURAS.
// El bloque entre las marcas <frases> está copiado en supabase/functions/evening-reminder/index.ts
// (`node --test` comprueba que sean idénticos).

// <frases>
const PHRASES = {
  manana: {
    enfermo: ['Hoy el récord a batir es dormir. Mejórate.', 'El marcador espera. Tu cuerpo primero.'],
    cumplida: ['Meta cumplida. Hoy descansar también es ganar.', 'Ya hiciste tu parte. Lo de hoy es puro lujo.'],
    falta_uno: ['Te falta 1 día para tu meta. Huele a bono.', 'Uno más y la meta cae. ¿Hoy?'],
    justo: ['Hoy sí o sí: la meta ya no perdona otro día libre.', 'Quedan los días justos. Las zapatillas ya lo saben.'],
    normal: ['Buenos días. Tu rival también acaba de despertar.', 'Las pesas amanecieron preguntando por ti.', 'Hoy hay puntos sueltos. Alguien los va a recoger.', 'Desayuna bien. Hay una medalla en juego.'],
  },
  noche: {
    enfermo: ['A dormir. La liga no se mueve sin ti.', 'Tregua, agua y cama. Mañana vemos.'],
    entreno: ['Hoy cumpliste. Ahora duerme, que ahí crece el músculo.', 'Buen trabajo hoy. Tu rival ya se enteró.'],
    descanso: ['Buen descanso. Mañana vuelves con más.', 'Descansar también es entrenar. Bien ahí.'],
    cumplida: ['Meta lista. Sofá autorizado.', 'Semana cumplida. Duerme como campeón.'],
    justo: ['Aún queda un rato: 10 mil pasos también cuentan.', 'Si hoy no sumas, la meta se escapa. ¿Una cuerda rápida?'],
    normal: ['¿Entrenaste y no lo marcaste? Los puntos no se marcan solos.', 'Día libre también vale. Mañana, zapatillas.', 'El día se cierra. El marcador, a medianoche.'],
  },
};
const pickPhrase = (slot, state, day) => {
  const list = PHRASES[slot][state] ?? PHRASES[slot].normal;
  return list[Math.floor(Date.parse(day) / 86400000) % list.length];
};
// </frases>

/** Mañana hasta las 15:00; después, noche. */
export function slotFor(hour) {
  return hour < 15 ? 'manana' : 'noche';
}

/**
 * Situación del jugador para elegir la frase.
 * `left`: días que faltan para la meta · `daysLeft`: días que quedan de semana, hoy incluido.
 */
export function coachState({ slot, sick, trained, resting, goalMet, left, daysLeft }) {
  if (sick) return 'enfermo';
  if (slot === 'noche' && trained) return 'entreno';
  if (slot === 'noche' && resting) return 'descanso';
  if (goalMet) return 'cumplida';
  if (!trained && !resting && left >= daysLeft) return 'justo';
  if (slot === 'manana' && left === 1) return 'falta_uno';
  return 'normal';
}

export function coachPhrase({ slot, day, ...ctx }) {
  return pickPhrase(slot, coachState({ slot, ...ctx }), day);
}

export { PHRASES };
