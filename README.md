# Sambhal

An India-first app for bills, warranties and home admin (renewals, reminders, warranty claims), in English and Hindi. Android first, then iOS and a web dashboard.

The features of versions 1 and 2 are written, except paid plans and what needs an account that doesn't exist yet: `docs/Coverage.md` lists every promise and where it stands. Nothing has run on a real phone yet. The repository is a pnpm and Turborepo monorepo laid out as in `docs/05_TECH_STACK.md`.

## Where things are

| Folder | What it holds |
| --- | --- |
| `docs/` | PRD, database, API, system design, tech stack, design doc, `Progress.md` (status and delivery plan), `Project Notes.md` |
| `Designs/` | Screenshots of every screen: one folder per screen with `English.png`, `Hindi.png`, `Dark.png` (read its README) |
| `Design Code/` | HTML/Tailwind exported from Google Stitch, one folder per screen, plus the design system notes |
| `prototype/` | Clickable prototype of the three key flows (read its README) |
| `apps/mobile/` | Expo app (SDK 58, Expo Router, NativeWind) |
| `apps/web/` | Next.js website and web dashboard, exported as static pages |
| `packages/tokens/` | Design tokens and the Tailwind preset shared by the app and the web |
| `packages/shared/` | Code shared everywhere: `i18n/en.json` and `hi.json`, date helpers |
| `supabase/` | Supabase project: migrations, functions, tests, seed |
| `workers/email-inbound/` | Cloudflare Email Worker for forwarded bills |

## Start here

1. `docs/Progress.md`: current status and the build, develop, test and deploy phases.
2. `docs/01_PRD.md`: what the app does and why.
3. `docs/06_DESIGN_DOC.md`: design tokens and rules.

Open the prototype:

```bash
python3 -m http.server 8765 --directory prototype
```

Then go to http://localhost:8765.

## Develop

Needs Node.js 22 and pnpm 11.

```bash
pnpm install          # also installs the git pre-commit hook
pnpm lint             # ESLint everywhere
pnpm typecheck        # TypeScript everywhere
pnpm test             # Jest (app) and Vitest (packages)
pnpm i18n:check       # fails if hi.json is missing a key from en.json
pnpm format           # Prettier
```

Run the backend locally (needs Docker): `pnpm db:start`, then `pnpm functions:serve`. Sign-in emails land in the local mail catcher at http://127.0.0.1:56324. Copy `apps/mobile/.env.example` to `apps/mobile/.env.local` and fill in the key from `pnpm exec supabase status`.

Run the app on an Android phone or emulator (needs a development build, made with Android Studio or EAS):

```bash
cd apps/mobile
pnpm android          # builds and installs the dev build, then starts Metro
```

Run the web app: `pnpm --filter @sambhal/web dev`, then go to http://localhost:3000.

After changing a colour in `packages/tokens`, run `pnpm --filter @sambhal/tokens build:css` to update `web.css`.
