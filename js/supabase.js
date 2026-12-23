import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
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
