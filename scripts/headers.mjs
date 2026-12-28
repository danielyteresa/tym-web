// Cabeceras de seguridad de la web (archivo _headers de Netlify). Las usan write-config.mjs
// (al publicar desde GitHub) y package.mjs (al arrastrar la carpeta).
export function headersFile(supabaseUrl) {
  const { host, origin } = new URL(supabaseUrl);
  const csp = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",   // los personajes (SVG) usan atributos style
    "font-src 'self'",
    `img-src 'self' data: blob: ${origin} https://*.googleusercontent.com`,   // fotos y foto de Google
    `connect-src 'self' ${origin} wss://${host}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  return `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), microphone=(), camera=(), payment=(), usb=()

/sw.js
  Cache-Control: no-cache
`;
}
