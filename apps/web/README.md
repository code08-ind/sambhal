# Website

Home page with the waitlist, privacy policy, terms, support, delete account, and the page behind
family invite links (FR-WEB-1), in English and Hindi (`/hi`). Plain files on Cloudflare: no server.

- Words: `src/text.ts`; policy, terms and support: `src/legal.ts` (a draft until a lawyer has read it).
- Settings: `.env.example`. `pnpm dev` to work on it. To see it as Cloudflare serves it, with the
  redirects and security headers: `pnpm build`, then `pnpm dlx wrangler dev --port 3100`.
- Tests: `e2e/tests/site.spec.ts`.

Publishing (`pnpm run deploy`, once the accounts and the domain exist) stops if the address, the
contact email or the Supabase project is missing or made up.
