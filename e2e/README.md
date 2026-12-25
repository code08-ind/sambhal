# End-to-end tests

Drive the app's web preview in Chrome against the local backend. Slow and needs servers, so the
script is called `e2e`, not `test`: it never runs in the unit-test CI.

## What must be running

- The web preview at <http://localhost:8082> (`E2E_BASE_URL` to change), started with
  `EXPO_PUBLIC_SITE_URL=http://localhost:3100 pnpm web` so that share links point at the website below
- The website at <http://localhost:3100> (`E2E_SITE_URL` to change), for `site.spec.ts`, `dashboard.spec.ts` and `admin.spec.ts`: in `apps/web`, copy
  `.env.example` to `.env.local` with the local key, `pnpm build`, then
  `pnpm dlx wrangler dev --port 3100`
- The local Supabase stack, with its API at <http://127.0.0.1:56321> and the database container
  `supabase_db_sambhal` (the tests use `docker exec ... psql` to seed and to check what reached the
  server; `E2E_DB_CONTAINER` to change)
  `admin.spec.ts` needs authenticator codes on in it: a stack started before they were added to
  `supabase/config.jsonc` must be restarted once (`pnpm db:stop`, `pnpm db:start`; the data stays)
- The Edge Functions (`pnpm functions:serve`), with made-up values in `supabase/functions/.env` (see
  `.env.example`): anything for the five `WHATSAPP_*` settings except `WHATSAPP_NUMBER`, which needs some digits (like `919999999999`: the app reads only the digits, and with none it counts WhatsApp as off), and exactly
  `INBOUND_DOMAIN=bills.example.com`, `INBOUND_SECRET=made-up-inbound-secret` and
  `INBOUND_FILES_URL=http://host.docker.internal:8790`. Without them the app hides bill forwarding, and
  the email, Hindi and WhatsApp tests fail
- In the same file, for file backup: `R2_ENDPOINT=http://host.docker.internal:8791`,
  `R2_BUCKET=sambhal-docs`, `R2_ACCESS_KEY_ID=made-up-r2-key` and
  `R2_SECRET_ACCESS_KEY=made-up-r2-secret`. The test run starts its own stand-in for the storage
  (`storage.ts`) on port 8791
- In the same file, for `review-login.spec.ts`: `REVIEW_CODE=246810`
- Mailpit at <http://127.0.0.1:56324> for the sign-in codes (`E2E_MAILPIT` to change)
- Google Chrome installed (Playwright uses it, no browser download)

## Run

```sh
pnpm --filter @sambhal/e2e e2e                         # everything
pnpm --filter @sambhal/e2e e2e tests/items.spec.ts     # one file
E2E_WORKERS=1 pnpm --filter @sambhal/e2e e2e           # one test at a time
```

Don't start two runs at once: the clean-up at the end deletes every account either run made.

## How it works

- Every test makes its own `e2e-<uuid>@example.com` account and its own browser context (the app's
  database lives in the browser profile). Accounts are deleted at the end of the run.
- A test fails on any uncaught page error or console error that isn't on the short allow-list in
  `helpers.ts` (or allowed in that test with `allowError`, with a reason).
- `forceSync(page)` makes the app sync now instead of waiting for its 60 second timer.
- The local auth server allows about 30 sign-in codes per 5 minutes; the sign-in helper waits and
  asks again when it says "Too many tries".
- Tests marked `test.fixme` are app defects that were reproduced; the reason is next to each.
