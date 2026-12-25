// Writes out/_headers (Cloudflare reads it): security headers, with the Supabase project, the bill
// storage and Sentry (for error reports) as the only other addresses the pages may talk to
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { settings } from './env.mjs';

const {
  NEXT_PUBLIC_SUPABASE_URL: api,
  NEXT_PUBLIC_FILES_URL: files,
  NEXT_PUBLIC_SENTRY_DSN: sentry,
  NEXT_PUBLIC_TURNSTILE_KEY: turnstile,
} = settings();
const origins = (...urls) => urls.map((u) => (u ? ` ${new URL(u).origin}` : '')).join('');
// The same project's "something changed" messages (src/dash/live.ts)
const live = api ? ` ${new URL(api).origin.replace(/^http/, 'ws')}` : '';
// Razorpay's payment window, on the dashboard only (src/dash/plan.ts)
const PAY = ' https://checkout.razorpay.com';
const PAY_ALL = ' https://*.razorpay.com';
// "Are you a person?", on the pages that send log-in codes (src/captcha.ts)
const ASK = ' https://challenges.cloudflare.com';
const policy = (scripts, pay = false, ask = false) => [
  "default-src 'self'",
  // Next puts its start-up data in inline scripts: only the ones this page was built with may run
  `script-src 'self' ${scripts.join(' ')}${pay ? PAY : ''}${ask ? ASK : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data:${origins(files)}`,
  `connect-src 'self'${origins(api, files, sentry)}${live}${pay ? PAY_ALL : ''}`,
  ...(pay || ask ? [`frame-src${pay ? PAY_ALL : ''}${ask ? ASK : ''}`] : []),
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
};

/** The inline scripts of built pages, as the policy names them */
const hashes = (files) => [
  ...new Set(
    files.flatMap((file) =>
      [
        ...readFileSync(`out/${file}`, 'utf8').matchAll(
          /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g,
        ),
      ].map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`),
    ),
  ),
];
const csp = (files, pay, ask) =>
  `  Content-Security-Policy: ${policy(hashes(files), pay, ask).join('; ')}`;
const rule = (path, lines) => [path, ...lines].join('\n');

const pages = readdirSync('out', { recursive: true })
  .map(String)
  .filter((f) => f.endsWith('.html') && !/^(index|404|_not-found)\.html$/.test(f));
const rules = [
  // The home page, and any address that isn't a page (the 404 page). One rule for both: "!" below
  // doesn't work for "/".
  rule('/*', [
    ...Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`),
    csp(['index.html', '404.html']),
  ]),
  ...pages.flatMap((file) => {
    const path = `/${file.replace(/\.html$/, '')}`;
    // An invite link /j/CODE is the join page, and /s/TOKEN the page of a shared thing (public/_redirects)
    const also = /^(\/hi)?\/join$/.test(path)
      ? [path.replace('/join', '/j/*')]
      : /^(\/hi)?\/s$/.test(path)
        ? [`${path}/*`]
        : [];
    // "!" takes away the one from /*, or a browser would want both
    return [path, ...also].map((p) => {
      const pay = /^(\/hi)?\/app$/.test(path);
      const ask = !!turnstile && /^(\/hi)?\/(app|admin|delete-account|captcha)$/.test(path);
      return rule(p, [
        '  ! Content-Security-Policy',
        csp([file], pay, ask),
        // Razorpay checks which website opened it: the site's name, never the page
        ...(pay ? ['  ! Referrer-Policy', '  Referrer-Policy: strict-origin'] : []),
      ]);
    });
  }),
];
const long = rules
  .join('\n')
  .split('\n')
  .filter((l) => l.length > 2000);
if (long.length) throw new Error('A header is longer than Cloudflare takes (2,000 letters)');
writeFileSync('out/_headers', `${rules.join('\n\n')}\n`);
