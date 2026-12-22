# Website and dashboard

Home page with the waitlist, privacy policy, terms, support, delete account, and the page behind
family invite links (FR-WEB-1), in English and Hindi (`/hi`). Plain files on Cloudflare: no server.

The dashboard (`/app`, FR-WEB-2 to 5) is in `src/dash`: one page that logs in, reads and saves in the
browser (docs/03_API_DESIGN.md section 12).

The team's admin panel (`/admin`) is in `src/admin` (docs/04_SYSTEM_DESIGN.md section 7a).

- Words: `src/text.ts`, and the app's own words for the dashboard; policy, terms and support: `src/legal.ts` (a draft until a lawyer has read it).
- Settings: `.env.example`. `pnpm dev` to work on it. To see it as Cloudflare serves it, with the
  redirects and security headers: `pnpm build`, then `pnpm dlx wrangler dev --port 3100`.
- Tests: `e2e/tests/site.spec.ts` and `dashboard.spec.ts` and `admin.spec.ts`.

Publishing (`pnpm run deploy`, once the accounts and the domain exist) stops if the address, the
contact email or the Supabase project is missing or made up.
