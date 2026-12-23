// Las 100 provocaciones de Tym. Tono: competitivo, corto, humor ligero.
//
// La clave es lo que se guarda en la base de datos; el texto puede cambiarse
// libremente. Si agregas, quitas o renombras una CLAVE, actualiza también:
//   - el CHECK de messages.message_key (nueva migración en supabase/migrations)
//   - la copia de TAUNTS en supabase/functions/notify-message/index.ts
// `node --test` falla si las tres listas no coinciden.

export const TAUNTS = {
  // Las 4 originales (no cambiar las claves: hay mensajes guardados con ellas)
  eso_fue_todo:        '¿Eso fue todo?',
  hoy_descansas:       'Hoy descansas, ¿eh?',
  te_alcanzo:          'Te voy a alcanzar...',
  a_entrenar:          '¡A entrenar, perezoso!',

  el_sofa_gana:        'El sofá te está ganando.',
  yo_ya_fui:           'Yo ya fui. ¿Y tú?',
  te_espero_arriba:    'Te espero en la cima.',
  cero_excusas:        'Cero excusas, campeón.',
  sudando_y_tu:        'Aquí sudando. ¿Y tú?',
  pesas_preguntan:     'Las pesas preguntan por ti.',
  manana_empiezo:      '¿"Mañana empiezo" otra vez?',
  racha_arde:          'Mi racha está que arde.',
  te_saco_ventaja:     'Te saco ventaja. Cuidado.',
  sigues_dormido:      '¿Sigues dormido?',
  levantate:           'Levántate y entrena.',
  puntos_gratis:       'Gracias por los puntos gratis.',
  mira_marcador:       'Mira el marcador. Míralo bien.',
  ritmo_tortuga:       'Ritmo de tortuga, ¿eh?',
  sigues_calentando:   '¿Sigues calentando?',
  dia_de_pierna:       'Hoy toca pierna. Sin llorar.',
  mi_sombra:           'Hoy eres mi sombra.',
  mira_atras:          'Mira atrás: ahí voy yo.',
  no_te_rindas:        'No te rindas tan pronto.',
  nos_vemos_gym:       'Nos vemos en el gym... ¿o no?',
  pretextos:           'Los pretextos no levantan pesas.',
  sumar_o_restar:      '¿Vas a sumar o a restar?',
  gym_te_llama:        'El gym te llama. Contesta.',
  hoy_toca:            'Hoy toca. Sin discusión.',
  tan_lento:           '¿Así de lento vas?',
  yo_gano_por_ti:      'Tranquilo, yo gano por ti.',
  te_veo_flojo:        'Te veo flojito.',
  no_sono_alarma:      '¿No sonó tu alarma?',
  cancelaste_gym:      '¿Le cancelaste al gym otra vez?',
  pesas_no_muerden:    'Las pesas no muerden.',
  ultima_llamada:      'Última llamada al gym.',
  cardio_huir:         'Haz cardio: huye de mí.',
  asi_no:              'Así no se gana un duelo.',
  aplausos_para_mi:    'Aplausos... para mí.',
  sigue_sonando:       'Sigue soñando con ganarme.',
  sudor_oro:           'Mi sudor vale oro. ¿Y el tuyo?',
  que_paso:            '¿Qué pasó, campeón?',
  tic_tac:             'Tic, tac... el día se acaba.',
  mi_dia:              'Hoy es mi día. Otra vez.',
  voy_volando:         'Voy volando. Tú, caminando.',
  subele:              'Súbele, que no se nota.',
  me_aburro:           'Me aburro de ganar.',
  dame_pelea:          '¡Dame pelea, por favor!',
  respira:             'Respira. Todavía puedes.',
  entrenador_triste:   'Tu entrenador está decepcionado.',
  mochila_lista:       'Mi mochila ya está lista.',
  a_sudar:             '¡A sudar se ha dicho!',
  domingo_cuenta:      'El domingo también cuenta.',
  puntos_dobles:       'Fin de semana: puntos dobles.',
  miedo_pesas:         '¿Miedo a las pesas?',
  mirar_no_suma:       'Mirar el gym no suma.',
  suelta_pizza:        'Suelta esa pizza.',
  te_dejo_atras:       'Te dejo atrás.',
  ponte_tenis:         'Ponte los tenis. Ya.',
  sin_dolor:           'Sin sudor no hay puntos.',
  nuevo_record:        'Nuevo récord. Para mí.',
  zzz:                 'Zzz... despierta, rival.',
  mi_racha_sigue:      'Mi racha sigue. ¿La tuya?',
  hora_de_sudar:       'Hora de sudar, no de dormir.',
  mira_y_aprende:      'Mira y aprende.',
  casi_casi:           'Casi, casi... pero no.',
  de_nada:             'De nada por la motivación.',
  rival_digno:         'Busco un rival digno.',
  ni_lo_intentes:      'Ni intentes alcanzarme.',
  manos_a_la_obra:     '¡Manos a la obra!',
  musculos_vacaciones: 'Tus músculos están de vacaciones.',
  hoy_tambien:         'Hoy también te gano.',
  bajale_al_sofa:      'Bájale al sofá.',
  dale_con_todo:       '¡Dale con todo o no vengas!',
  vas_a_desaparecer:   '¿Vas a desaparecer otra vez?',
  un_dia_mas:          'Un día más, un punto más.',
  reloj_corre:         'El reloj corre. Tú no.',
  tu_turno_atreves:    'Tu turno. Si te atreves.',
  voy_por_mas:         'Voy por más puntos.',
  ni_sudaste:          '¿Ni sudaste?',
  revisa_racha:        'Revisa tu racha. Ups.',
  rey_del_gym:         'Llámame rey del gym.',
  suelta_celular:      'Suelta el celular y entrena.',
  primera_serie:       'Primera serie hecha. ¿Y tú?',
  sin_piedad:          'Hoy entreno sin piedad.',
  huele_penalizacion:  'Huele a descenso de liga...',
  menos_ocho:          'Tu meta te está esperando.',
  vas_tarde:           'Vas tarde. Muy tarde.',
  ni_en_bici:          'No me alcanzas ni en bici.',
  aguantas:            '¿Aguantas o te rindes?',
  una_invitacion:      '¿Qué esperas? ¿Una invitación?',
  mas_fuerza:          'Te falta fuerza. Y ganas.',
  no_es_paseo:         'Esto es un duelo, no un paseo.',
  constancia:          'Constancia, no excusas.',
  no_se_falta:         'Hoy no se falta.',
  madrugue:            'Madrugué para ganarte.',
  excusas_pesan:       'Tus excusas pesan más.',
  ya_marque:           'Ya marqué. Tu turno.',
  sudando_puntos:      'Sudando puntos.',
  pierdes_ritmo:       'Estás perdiendo el ritmo.',
  gana_quien_va:       'Gana quien no falta.',
};

export const TAUNT_KEYS = Object.keys(TAUNTS);

// Avisos automáticos: los envía el servidor (RPC mark_pause) cuando alguien marca una pausa.
// No se pueden enviar a mano.
export const NOTICES = {
  aviso_descanso:      'Hoy me tomo el día de descanso 🛌',
  aviso_enfermo:       'Estoy enfermo 🤒 Tregua, por favor.',
};

// Frases de ánimo: son las únicas que se pueden enviar mientras el rival está enfermo (tregua).
export const CHEERS = {
  animo_recuperate:    'Recupérate pronto, rival.',
  animo_te_espero:     'Te espero de vuelta en el gym.',
  animo_descansa:      'Descansa. Mañana te gano igual.',
  animo_caldito:       'Tómate un caldito y a dormir.',
  animo_sin_ti:        'Sin ti esto no tiene gracia.',
  animo_vuelve_fuerte: 'Vuelve más fuerte.',
  animo_tregua:        'Tregua firmada. Por ahora.',
  animo_mejorate:      'Mejórate. Te necesito de rival.',
};

/** Texto de cualquier mensaje guardado (provocación, aviso o ánimo). */
export function messageText(key) {
  return TAUNTS[key] || NOTICES[key] || CHEERS[key] || key;
}

/** Todas las claves que acepta la columna messages.message_key. */
export const ALL_MESSAGE_KEYS = [...Object.keys(TAUNTS), ...Object.keys(NOTICES), ...Object.keys(CHEERS)];
