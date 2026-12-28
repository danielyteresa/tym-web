// Copia propia con versión fija (cómo actualizarla: README, "Librería de Supabase").
import { createClient } from './supabase-lib.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const isConfigured =
  /^https:\/\/.+/.test(SUPABASE_URL || '') &&
  !SUPABASE_URL.includes('TU-PROYECTO') &&
  !!SUPABASE_ANON_KEY &&
  SUPABASE_ANON_KEY !== 'TU-ANON-KEY';

export const supabase = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;
