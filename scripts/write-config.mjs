// Genera js/config.js a partir de variables de entorno. Lo usa el build de Netlify,
// porque js/config.js no está en el repo (.gitignore).
//   SUPABASE_URL       → Project URL de Supabase
//   SUPABASE_ANON_KEY  → anon public key (pública por diseño; NUNCA la service role key)
import { writeFileSync } from 'node:fs';
import { headersFile } from './headers.mjs';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error('Faltan SUPABASE_URL y/o SUPABASE_ANON_KEY en las variables de entorno.');
  process.exit(1);
}
if (/service_role/.test(Buffer.from(key.split('.')[1] || '', 'base64').toString())) {
  console.error('SUPABASE_ANON_KEY es la service role key. Usa la anon key.');
  process.exit(1);
}
writeFileSync(new URL('../js/config.js', import.meta.url),
  `export const SUPABASE_URL = ${JSON.stringify(url)};\nexport const SUPABASE_ANON_KEY = ${JSON.stringify(key)};\n`);
writeFileSync(new URL('../_headers', import.meta.url), headersFile(url));
console.log('js/config.js y _headers generados.');
