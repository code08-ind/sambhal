# Sambhal: Tech Stack Design

| | |
| --- | --- |
| Version | 1.0 (draft) |
| Date | 5 December 2026 |
| Related docs | 04_SYSTEM_DESIGN.md, 06_DESIGN_DOC.md |

Versions: use the **latest stable release at project start** for every package and pin it in the lockfile. Where a version is named below, it was checked on 5 December 2026.

---

## 1. Stack at a glance

| Layer | Choice |
| --- | --- |
| Language | TypeScript everywhere (strict mode) |
| Mobile | React Native with Expo (SDK 58), Expo Router, EAS Build / Submit / Update |
| Web | Next.js 16 (App Router) on Cloudflare Workers via vinext or the OpenNext adapter |
| Backend | Supabase: Postgres, Auth, Edge Functions (Deno), pg_cron |
| Files | Cloudflare R2 (S3-compatible API, signed URLs) |
| Email intake | Cloudflare Email Routing + Email Worker + `postal-mime` |
| AI | Gemini Flash-Lite-class vision model through a server-side adapter (swappable) |
| Payments | Razorpay, on the website (it was RevenueCat with the app stores until 23 Dec 2026) |
| Push | Expo push service (FCM and APNs) |
| Monitoring | Sentry, PostHog (opt-in), Supabase logs |
| CI/CD | GitHub Actions, EAS Workflows, Wrangler |
| Monorepo | pnpm workspaces + Turborepo |

## 2. Mobile app

| Need | Library | Notes |
| --- | --- | --- |
| Framework | `expo`, `react-native` | Expo dev builds, not Expo Go (native modules) |
| Navigation | `expo-router` | File-based routes; typed routes; deep links for invites and reminders |
| Styling | `nativewind` (Tailwind for RN) | Shares design tokens with the web Tailwind config (see 06_DESIGN_DOC.md) |
| Animation | `react-native-reanimated` | Coverage bars, tab bar pill, sheets; honours "reduce motion" |
| Gestures | `react-native-gesture-handler` | |
| Bottom sheets | Our own (`src/ui/BottomSheet.tsx`, on Reanimated) | Add menu, filters, confirmations |
| Lists | React Native `FlatList` through Reanimated; `react-native-gesture-handler` for swiping a card | Only the rows near the screen are drawn |
| Icons | `lucide-react-native` | 1.75 px stroke outline icons to match the references |
| SVG | `react-native-svg` | Custom charts: coverage bars, month calendar dots |
| Images | `expo-image` | Caching, WebP thumbnails |
| Local database | `expo-sqlite` + `drizzle-orm` | Typed queries, migrations bundled in the app; FTS5 search |
| State | `zustand` | Local data is read straight from SQLite |
| Forms | Plain React state; the parsing rules are the app's, in `packages/shared` | Same Zod schemas as the server |
| Document scanner | `react-native-document-scanner-plugin` | ML Kit Document Scanner on Android, VisionKit on iOS |
| On-device OCR | `@infinitered/react-native-mlkit-text-recognition` | Expo module (new architecture). Swapped on 14 Dec from `@react-native-ml-kit/text-recognition`, which expo-doctor flags as untested on the new architecture |
| Image processing | `expo-image-manipulator` | Resize and compress before PDF |
| PDF building | `expo-print` | HTML templates from `packages/shared/pdf` render claim kits and handover PDFs |
| Files | `expo-file-system` (`File.pickFileAsync`, `digest`, `preview`), `expo-sharing` | `File.pickFileAsync` replaces `expo-document-picker` |
| Share-in | `expo-sharing` (`useIncomingShare` and its config plugin) | Expo's own share-in since SDK 58, instead of `expo-share-intent`. Android on now; iOS share extension with iOS (phase 4) |
| Voice add | `expo-speech-recognition` | Uses the phone's speech engine; English and Hindi |
| Notifications | `expo-notifications` | Local scheduling plus push tokens |
| Security | `expo-secure-store`, `expo-local-authentication` | Tokens in Keychain/Keystore; biometric app lock |
| Localisation | `expo-localization`, `i18next`, `react-i18next` | `en` and `hi` JSON files in `packages/shared/i18n` |
| Haptics | `expo-haptics` | Light feedback on save and claim actions |
| Purchases | None in the app | Sold on the website through Razorpay's checkout |
| Supabase | `@supabase/supabase-js` | Auth and `/functions` calls |
| Errors | `@sentry/react-native` | Source maps uploaded from EAS |
| Analytics | `posthog-react-native` | Only after analytics consent |

## 3. Web (home page and dashboard)

| Need | Choice |
| --- | --- |
| Framework | Next.js 16, App Router, React Server Components |
| Hosting | Cloudflare Workers static assets: the public pages are a static export (18 Dec 2026), so no adapter is needed. The dashboard is static too, with sign-in in the browser (19 Dec 2026) |
| Styling | Tailwind CSS with the shared token preset; Radix UI primitives for menus and dialogs |
| Auth | `@supabase/supabase-js` in the browser, session in `sessionStorage` (03_API_DESIGN.md section 3) |
| Forms | `react-hook-form` + `zod` |
| i18n | `apps/web/src/text.ts` for the site's own words; the dashboard also takes the app's words from the same `en`/`hi` files (`src/dash/words.ts`) |
| Fonts | Anek (Latin and Devanagari) for headlines, DM Sans and Noto Sans Devanagari for text, self-hosted with `next/font` (23 Dec 2026; the app uses the same fonts) |
| Tests | Playwright for the dashboard flows |

## 4. Backend

| Need | Choice | Notes |
| --- | --- | --- |
| Database | Supabase Postgres (Mumbai) | Free plan until the upgrade triggers |
| Migrations | Supabase CLI, plain SQL in `supabase/migrations` (the CLI's default folder) | Forward-only |
| Functions | Supabase Edge Functions (Deno, TypeScript) | One folder per function; shared code in `supabase/functions/_shared` |
| Validation | `zod` (shared schemas) | |
| R2 access | `aws4fetch` (small, Deno-friendly S3 signer) | Signed PUT/GET URLs |
| Scheduled jobs | `pg_cron` + `pg_net` calling functions | See 03_API_DESIGN.md section 11 |
| PDF on server | `pdf-lib` | Claim kits when files aren't on the phone |
| AI adapter | `_shared/ai.ts` with one interface: `extract(file, schema)` | Swap providers without touching callers |
| RLS tests | `pgTAP` via `supabase test db`, files in `supabase/tests` | Every table tested as non-member, viewer, member, owner |

## 5. Email Worker (Cloudflare)

| Need | Choice |
| --- | --- |
| Runtime | Cloudflare Workers, `email()` handler |
| Parser | `postal-mime` |
| Storage | R2 binding for raw email and attachments |
| Auth to Supabase | HMAC-SHA256 signature with a shared secret |
| Deploy | Wrangler from GitHub Actions |

## 6. Repository layout

```text
sambhal/
├─ apps/
│  ├─ mobile/                 # Expo app
│  │  ├─ app/                 # Expo Router routes
│  │  │  ├─ (tabs)/           # home, items, calendar, family
│  │  │  ├─ item/[id].tsx
│  │  │  ├─ claim/[itemId].tsx
│  │  │  ├─ add/              # scan, upload, manual, voice, review
│  │  │  └─ settings/
│  │  ├─ src/
│  │  │  ├─ components/       # UI kit (see 06_DESIGN_DOC.md)
│  │  │  ├─ features/         # items, coverages, renewals, claims, family, sync, reminders
│  │  │  ├─ db/               # drizzle schema, migrations, live queries
│  │  │  ├─ sync/             # outbox, push, pull, file queue
│  │  │  └─ lib/              # supabase client, i18n, analytics
│  │  └─ app.config.ts
│  └─ web/                    # Next.js site and dashboard
├─ packages/
│  ├─ shared/                 # zod schemas, types, entitlements, date and money utils, pdf templates
│  │  └─ i18n/                # en.json, hi.json
│  └─ tokens/                 # design tokens -> tailwind preset (RN + web)
├─ supabase/                  # Supabase CLI project (default folder names)
│  ├─ migrations/             # SQL migrations, forward-only
│  ├─ seed.sql                # seed data (warranty defaults)
│  ├─ tests/                  # pgTAP tests
│  ├─ functions/              # sync-push, sync-pull, files-*, ai-*, vault-*, webhook-*, cron-*
│  └─ config.jsonc           # written by the Supabase CLI (older CLIs used config.toml)
├─ workers/
│  └─ email-inbound/          # Cloudflare Email Worker
├─ .github/workflows/
└─ turbo.json
```

## 7. Code standards

- TypeScript `strict`, `noUncheckedIndexedAccess`.
- ESLint (with `eslint-plugin-react-native-a11y` on mobile) and Prettier; run on commit with `lefthook`.
- No hard-coded strings in UI: every string comes from `en.json`/`hi.json`; CI fails on a missing Hindi key.
- No hard-coded colours or sizes: only tokens from `packages/tokens`.
- Money as integer paise; format with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`.
- Dates through one helper (`date-fns` with the `hi` and `en-IN` locales).
- Domain name in one config value (`SAMBHAL_DOMAIN`).
- Conventional Commits; small pull requests; every PR runs the full test suite.

## 8. Testing

| Level | Tool | What |
| --- | --- | --- |
| Unit | Jest (mobile), Vitest (shared, web) | Date maths, coverage status, entitlements, sync merge rules, OCR field rules |
| Component | React Native Testing Library | Screens in English and Hindi, Standard and Simple Mode; accessibility labels present |
| Database | pgTAP | RLS for every table and role; triggers; constraints |
| Functions | Deno test with a local Supabase | Every endpoint: happy path, auth failure, quota, validation |
| End-to-end, mobile | Maestro | Onboarding, scan to save, reminder opens item, claim kit share, family invite, offline add then sync |
| End-to-end, web | Playwright | Login, view, add, download |
| Device matrix | Real devices | A 3 GB RAM Android phone, a mid-range Android, an older iPhone |

## 9. CI/CD

| Workflow | Trigger | Steps |
| --- | --- | --- |
| `ci.yml` | Every pull request | Install, lint, type-check, unit tests, pgTAP against local Supabase, function tests, i18n key check |
| `mobile-preview.yml` | Merge to `main` | EAS Build (internal). EAS Update to the `staging` channel once the app has `expo-updates` |
| `mobile-release.yml` | Tag `v*` | EAS Build (production), EAS Submit to Play closed test / TestFlight; its summary lists what is left by hand (the `app_releases` row) |
| `email-worker-deploy.yml` | Tag | The email worker to Cloudflare, after approval |
| `web-deploy.yml` | Merge to `main` (staging), tag (production) | Build, deploy to Cloudflare Workers with Wrangler |
| `db-migrate.yml` | Tag | `supabase db push` and the functions to staging, then production after manual approval |
| `backup.yml` | Nightly 02:00 IST | `pg_dump`, encrypt with `age`, upload to the backup bucket (kept 5 days); on Sundays also a trial restore. A second job copies new bill files to a bucket of their own (`scripts/copy-files.mjs`) |
| `health.yml` | Hourly | The website and backend answer, the purge ran, reminders went out, database size, the tests' phone numbers don't work; its summary counts new feedback and the waitlist |

Hotfixes to JavaScript will ship through EAS Update, once the app has `expo-updates`; until then, and always for native changes, a fix needs a store release.

Actions are pinned to a commit, and `scripts/workflows.test.mjs` checks it in CI, with the workflows' permissions and the app's build settings. An app build needs `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` in EAS's `preview` and `production` environments, and stops without them. The profile `live` is the store's app as an APK: the live database, installed by hand.

## 10. Accounts and secrets

| Service | Account | Secrets stored in |
| --- | --- | --- |
| Google Play Console | Personal developer account | n/a |
| Apple Developer Program | Individual | n/a |
| Expo / EAS | Personal | EAS secrets (Sentry DSN, Supabase anon key) |
| Supabase | Free plan, 2 projects | Function secrets (service role, R2 keys, AI key, HMAC secret, Razorpay keys and webhook secret) |
| Cloudflare | Free plan | Worker secrets (HMAC secret), R2 tokens |
| Razorpay | A fee on each payment | Key id, key secret, webhook secret |
| GitHub | Private repository | Actions secrets (backup DB role, `age` public key, Wrangler token) |

The Supabase anon key is safe in the app; everything else is server-only.

## 11. Monthly cost at launch

| Service | Plan | Cost |
| --- | --- | --- |
| Supabase | Free (2 projects) | $0 |
| Cloudflare Workers, Email Routing, R2 | Free allowances | $0 at launch scale |
| Expo EAS | Free plan | $0 (limited low-priority builds) |
| Sentry, PostHog | Free tiers | $0 |
| GitHub | Free | $0 within free Actions minutes |
| AI | Pay as you go | Fractions of a rupee per bill; mostly paid users |
| One-time / yearly | Google Play registration (one-time), Apple Developer Program (yearly) | Fixed fees |

Upgrade triggers and the move to Supabase Pro are in 04_SYSTEM_DESIGN.md section 6.

## 12. Alternatives considered

| Choice | Alternative | Why not now |
| --- | --- | --- |
| Expo | Flutter, native | You asked for React Native/Expo; one TypeScript codebase with the web |
| Supabase | Firebase | Postgres, SQL, RLS and self-hosting option fit relational data better |
| Custom sync | PowerSync, WatermelonDB sync | Extra cost or complexity; can switch later because the data model already uses a sequence cursor |
| R2 | Supabase Storage | 1 GB free limit; egress fees |
| Cloudflare Workers | Vercel | Vercel's free plan forbids commercial use |
| Razorpay, on the website (23 Dec 2026) | RevenueCat with the app stores; Paddle | UPI AutoPay in rupees; Paddle's fixed fee is too much at our prices |

## 13. Versions in use

Set up in Phase 0 on 13 December 2026. The lockfile (`pnpm-lock.yaml`) pins the exact versions.

| Tool | Version | Note |
| --- | --- | --- |
| Node.js | 22 (`.nvmrc`) | |
| pnpm | 11.1 (`packageManager` in `package.json`) | Install scripts allowed only for the packages in `pnpm-workspace.yaml` |
| Turborepo | 2.11 | Tasks: `build`, `dev`, `lint`, `typecheck`, `test` |
| TypeScript | 6.0 | 7.0 is out, but `typescript-eslint` supports up to 6.0 |
| ESLint | 9.39 | Expo's config and `eslint-plugin-react-native-a11y` don't support ESLint 10 yet; the a11y plugin runs through `@eslint/compat` |
| Prettier | 3.10 | |
| lefthook | 2.3 | Pre-commit: ESLint, Prettier, i18n check |
| Expo SDK | 58 (React Native 0.88, React 19.3) | Add Expo libraries with `pnpm exec expo install`, so versions match the SDK |
| NativeWind | 4.2 with Tailwind CSS 3.4 | The web uses Tailwind 3.4 too, so one preset behaves the same in both |
| Next.js | 16.5 | Website and dashboard, as a static export |
| Jest | 30 with `jest-expo` 58 and React Native Testing Library 14 | App tests |
| Vitest | 5.1 | Package tests |
| Supabase CLI | 3.6 | Not installed in the repo yet; run with `npx supabase` |
