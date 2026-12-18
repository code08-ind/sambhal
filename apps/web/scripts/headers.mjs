// Writes out/_headers (Cloudflare reads it): security headers, with the Supabase project as the only
// other address the pages may talk to
import { writeFileSync } from 'node:fs';
import { settings } from './env.mjs';

const api = settings().NEXT_PUBLIC_SUPABASE_URL;
const policy = [
  "default-src 'self'",
  // Next puts its start-up data in inline scripts, and static files can't carry a nonce
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  `connect-src 'self'${api ? ` ${new URL(api).origin}` : ''}`,
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];
const headers = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': policy.join('; '),
};
const lines = Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`);
writeFileSync('out/_headers', `/*\n${lines.join('\n')}\n`);
