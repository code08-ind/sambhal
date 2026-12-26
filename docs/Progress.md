# Sambhal: Progress

| | |
| --- | --- |
| Last updated | 23 December 2026 |
| Design source | Google Stitch project: https://stitch.google.com/projects/15366964742358407206 |
| Related docs | 01_PRD.md, 05_TECH_STACK.md, 04_SYSTEM_DESIGN.md, 06_DESIGN_DOC.md (v1.2), Project Notes.md |

## Status at a glance

| Area | Status |
| --- | --- |
| Product docs (PRD, spec, DB, API, system design, tech stack) | Done (draft) |
| Design system (light + dark tokens) | Done, in Stitch and in 06_DESIGN_DOC.md |
| Mobile screens, English light | Done (all P0 and P1 screens) |
| Mobile screens, Hindi | Done |
| Mobile screens, dark | Done |
| Web dashboard (desktop) | Done (home page, log in, items, get the app), English / Hindi / dark |
| Clickable prototype (3 key flows) | Done (English light), see Prototype |
| Design images for developers | Done: `Designs/` folder, one folder per screen with English, Hindi and Dark PNGs (see `Designs/README.md`) |
| Design code (`Design Code/`) | Matches Stitch exactly as of 13 Dec 2026, all 249 screens (checked through the Stitch MCP); 18 Feedback and Update frames added 14 Dec (267); the 31 version 2 screens (93 frames) copied on 22 Dec, so every screen in Stitch is here |
| Hindi + dark combination | Handled in development (see below) |
| Native-speaker review of Hindi | To do before release |
| Delivery plan (build, develop, test, deploy) | Drafted 6 Dec 2026; dates dropped on 13 Dec 2026 (phases run in order), see Delivery plan |
| App development | Phases 0 and 1 done on 13 Dec 2026, except the parts that need accounts. Phase 2 started 14 Dec: MVP step 1 (Launch and onboarding) done; Google sign-in waits for the accounts. Steps 2 to 5 done (capture, reminders and claim sharing need a phone check); step 6 is built and Phase 2 has been reviewed. WhatsApp bill forwarding (closed beta) built early on 15 Dec, waiting for the Meta account. Phase 3: all code that needs no accounts built and reviewed (Dec 2026); the rest waits for the accounts, the domain and a phone. Phase 4 started 19 Dec: the web dashboard (except bill files), service history, warranty suggestions, the resale PDF, insights and voice add are built, and reviewed. Phase 5 (version 2): all eight batches built 20 to 21 Dec, reviewed and fixed 22 Dec; the parts that need accounts stay off until they exist |
| Before launch | 22 Dec 2026: monitoring, server limits, the encryption review's fixes and the visual fixes are in; every promise in the docs is checked in `docs/Coverage.md`. The admin panel is built, database and screens (04_SYSTEM_DESIGN.md section 7a; the website's `/admin`) |

## Pending items to watch

Not blocking development, but each must be done by the time shown. Tick them off here as they close.

| Item | Needed by | Phase | Where it's covered |
| --- | --- | --- | --- |
| [x] Decide whether the RO purifier service counts as a "renewal" on Home: yes, everything on Renewals counts (14 Dec) | MVP step 4 (renewals) | 2. MVP build | `Designs/README.md`, "Still to handle in code" |
| [ ] Email sender for sign-in codes (SMTP, e.g. Resend or Amazon SES, on the Sambhal domain), and the code email templates (`supabase/templates/code.html`, and `email-change.html` for "Change email address") and 10-minute code expiry set in both hosted projects. Supabase's built-in sender only allows a few emails an hour | First tester sign-ins | 1. Foundations (with the accounts) | 03_API_DESIGN.md section 3 |
| [x] Move the domain's DNS to Cloudflare (for bill forwarding): `roznio.com` was bought there | Beta | 3. Closed beta | 01_PRD.md section 13 |
| [ ] Meta Business account, WhatsApp Business Platform app and a Sambhal phone number (for WhatsApp forwarding, FR-CAP-10) | Beta | 3. Closed beta | 01_PRD.md section 13 |
| [ ] Designs: Add Sheet with the WhatsApp row, Connect WhatsApp, Settings forwarding rows (prompts in `Designs/README.md`) | Beta | 3. Closed beta | `Designs/README.md` |
| [ ] App icon (a stand-in from the launch screen's mark since 23 Dec: `apps/mobile/assets/icon.svg`) and the 8 category illustrations | Play listing, beta | 3. Closed beta | 06_DESIGN_DOC.md section 10 |
| [ ] Brand service numbers: call the 18 numbers in `supabase/service_numbers.csv` and date them, so Claim Mode can call the brand directly; until then "Call {brand}" searches the web | Just before launch (decided 20 Dec) | 3. Closed beta | Project Notes, step 5 |
| [ ] Line up 12 testers for the Play closed test (14 days in a row) | Beta | 3. Closed beta | 01_PRD.md sections 7 and 11 |
| [ ] Native-speaker review of all Hindi strings | Before v1 | 4. v1 launch | "Handled in development" below |
| [ ] Trademark check for "Sambhal" and chartered accountant advice on income tax and GST | Before charging users | 4. v1 launch | 01_PRD.md section 13 |
| [x] At launch: limit creating a family vault to the Family plan (`can_own_family` in the database) | Before charging users | 4. v1 launch | 02_DB_DESIGN.md 12.5 |
| [x] Confirm the domain, and with it the app ID: `sambhal.roznio.com` and `com.roznio.sambhal` (`roznio.com` bought 23 Dec). Bills are forwarded to `name@roznio.com`. The designs still show `sambhal.in`, which isn't ours | Beta | 3. Closed beta | Project Notes, 23 Dec |
| [x] Trademark search for "Roznio" and "Rozana" (IP India): done by the owner on 23 Dec, who is fine with the name | Before the first store upload | 3. Closed beta | Project Notes, 23 Dec |
| [ ] Legal review of the privacy policy, terms and account deletion text (a full draft in both languages is in `apps/web/src/legal.ts`; also name the grievance officer) | Beta | 3. Closed beta | `apps/web/src/legal.ts` |

## Screens designed (249 in Stitch)

Every screen has three versions: English light, "- Hindi" (light) and "- Dark" (English), unless noted. Screens marked *(13 Dec)* were added on 13 Dec 2026; see `Designs/README.md`.

### Pre-login and onboarding
- [x] Launch (plus two animation keyframes: "Anim 0ms", "Anim 400ms", English only)
- [x] Welcome
- [x] Sign up
- [x] Log in
- [x] Verify email
- [x] Choose mode
- [x] What do you own
- [x] Allow notifications
- [x] App locked

### Main tabs
- [x] Home (plus Home - Empty, Offline, and Home - High contrast in English and Hindi)
- [x] Items (plus Items - Empty, Filters)
- [x] Calendar (Month and List view)
- [x] Family
- [x] Search (plus Search - No results)
- [x] Family - No vault (Family tab before a vault exists) *(13 Dec)*
- [x] Notifications, Push notification

### Add a bill
- [x] Add Sheet
- [x] Scanner
- [x] Share to Sambhal
- [x] Review Details (plus Upload error, Duplicate warning, Duplicate warning - Same file *(13 Dec)*)
- [x] Manual entry
- [x] Saved toast, Saved - LG
- [x] Free limit reached (item 101 on the Free plan) *(13 Dec)*
- [x] Email drafts
- [x] Voice add

### Items and coverage
- [x] Item Detail
- [x] Edit item
- [x] Item actions (sold, given away, disposed, archive, delete)
- [x] Add coverage (and return window version)
- [x] Service history, Add service record
- [x] Resale handover
- [x] Item - Reminder recipients, Item - Move vault

### Renewals and reminders
- [x] Renewals list
- [x] Add renewal
- [x] Renewal Detail
- [x] Reminder timing, Reminder timing - LG
- [x] Settings - Reminders

### Claim Mode
- [x] Claim Step 1, Claim Step 2, Claim Success
- [x] Claim Tracking
- [x] Claim - Warranty expired

### Family
- [x] Family - Invite (QR and link)
- [x] Family - Accept invite
- [x] Family - Member (roles)
- [x] Family - Leave vault

### Settings and account
- [x] Settings, Sign out
- [x] Settings - App lock *(13 Dec)*
- [x] Theme (Light, Dark, High contrast, System)
- [x] Privacy and consents
- [x] Export data
- [x] Delete account dialog
- [x] Paywall, Manage plan
- [x] Insights

### Simple Mode
- [x] Simple Mode Home
- [x] Simple Mode - My things
- [x] Simple Mode - Help, Simple Mode - Help (no helper) *(13 Dec)*

### Web dashboard (desktop 1440)
- [x] Web - Home page (with waitlist)
- [x] Web - Log in
- [x] Web - Items (table + detail panel)
- [x] Web - Get the app
- [x] Web - Add item, Web - Privacy policy (also the layout for terms and support), Web - Delete account *(13 Dec)*

## Prototype (English light)

| Flow | Path | Status |
| --- | --- | --- |
| Add a bill | Home → + → Add Sheet → Scanner → Review Details → Saved - LG → Reminder timing - LG → Home | Working (rewired 6 Dec to the LG screens) |
| Claim warranty | Home → Items → Item Detail → Claim Step 1 → Step 2 → Claim Success → Claim Tracking | Working, tested |
| Invite family | Home → Family → Family - Invite → Accept invite → Family → Member | Working, tested |

**Prototype link:** https://claude.ai/artifact/27AyikLhF2GMDZku96NCTp (private to the owner until shared from its page).

It uses still images of 22 English light screens captured from Stitch on 5 Dec 2026 (Home, Items, Family - Accept invite and Manual entry refreshed on 6 Dec after the copy fixes), with tap areas on buttons, cards and tab bar icons. A guided mode highlights the next tap for each flow; "Show all tap areas" reveals every link. Extra links: the Home bell opens Notifications; Items → Voltas AC opens the expired-warranty claim; Add Sheet → Type it in opens Manual entry; the tab bar works on Home, Items, Calendar and Family.

A local copy lives in `prototype/` (open it with `python3 -m http.server 8765 --directory prototype`; see `prototype/README.md`). It needs no Claude account.

Stitch's own links (added to 25 screens) don't work in its preview ("Not Found"), and its .zip export did not download in the app's browser, so the prototype was built from screenshots instead. If a screen changes in Stitch, its image must be recaptured.

The add-a-bill flow now stays on the LG washing machine from scan to reminder (new screens "Saved - LG" and "Reminder timing - LG", each with Hindi and Dark versions).

## Handled in development (not as separate designs)

- **Hindi + dark:** Hindi screens have no separate dark mockups. Build them by combining the "- Hindi" strings with the "- Dark" tokens. Rules are in 06_DESIGN_DOC.md section 3.5 (colours only from tokens, text only from i18n keys, layouts sized for Hindi). Test every P0 screen in light English, light Hindi, dark English and dark Hindi.
- **Hindi wording review:** the Hindi on the first 13 screens was written as exact strings; the Hindi on later screens was written by Stitch from style rules and a word list. All Hindi strings go into the i18n files during development and must be reviewed by a native speaker before release.
- **Product images:** list thumbnails and category tiles use Lucide icons in tinted tiles (Stitch's remote images kept breaking). Real item photos come from the user; category illustrations are still to be commissioned (Design Doc section 10).

## Design images (Designs folder)

`Designs/` holds 249 PNGs: 225 exported from Stitch on 5–6 Dec 2026 (75 screen folders), plus 24 for the 8 screens added on 13 Dec 2026 (83 folders in all). Each folder has `English.png`, `Hindi.png` and `Dark.png` (High contrast has English and Hindi only); Launch also has two animation keyframes. 36 of the Stitch images were re-rendered on 13 Dec from the corrected code (723 days, solid white text, Saved - LG). `Designs/README.md` explains sizes, flows and what changed. Web screens are saved at 800 px wide (scaled from 1440). If a screen changes in Stitch, recapture its images.

While exporting, 14 small data and copy mismatches were found (for example "412 days" on Launch and Welcome, dollar signs in two illustrations, Hindi dates in English month names). All 14 were fixed in Stitch on 6 Dec 2026 and about 50 affected images were re-saved; see "Fixed on 6 Dec 2026" in `Designs/README.md`. One count question (does the RO purifier service count as a renewal on Home?) is left for development.

**Review on 13 Dec 2026** (details in `Designs/README.md`, "Fixed on 13 Dec 2026"):

- `Design Code/` had been exported before the 6 Dec fixes, so its HTML still had the old data (412 days, the phone number on Settings, "this week" on Home, the old Manual entry example, and others). All 14 fixes are now in the code too.
- The LG washing machine has **723** days left, not 722 (27 Nov 2028 − 5 Dec 2026, counting 29 Feb 2028). Fixed in the code, the PNGs, the prototype and the docs.
- Faded white text (`text-white/70` to `/95`) on the green gradient failed contrast (3.1–4.1:1 on the lighter stop) on 7 screens; it is now solid white, as the Design Doc requires.
- New screens for states that had none: Family - No vault, Free limit reached, Settings - App lock, Simple Mode - Help (no helper), Duplicate warning - Same file, Web - Add item, Web - Privacy policy, Web - Delete account. "Saved - LG" now has a code export.
- Docs: identical files are never saved twice in a vault (Design Doc 6.4, DB, API, PRD); migrations live in `supabase/migrations` (the CLI default), not `packages/db`.

## Delivery plan: build, develop, test, deploy

Phases run in order, with no fixed calendar dates: a phase ends when its exit criteria are met, and the next one starts then. The sizes below are rough guides for one developer, not deadlines. The phases follow the release plan in 01_PRD.md section 7. Stack, CI/CD and environments come from 05_TECH_STACK.md and 04_SYSTEM_DESIGN.md section 8; feature IDs (FR-...) are from 01_PRD.md section 8.

### Phases at a glance

| Phase | Rough size | Goal | Ships to | Gate to next phase |
| --- | --- | --- | --- | --- |
| 0. Setup | A few days | Accounts, repo, environments, CI, tokens | Nothing user-facing | CI green on an empty app that builds on Android |
| 1. Foundations | About 2 weeks | Database, auth, local database, sync, UI kit | Internal dev builds | Sign in and see an empty Home that syncs |
| 2. MVP build | About 6 steps (roughly a week each) | All P0 features, English and Hindi, free tier | Internal testers (EAS internal, `staging` channel) | MVP checklist below done, P0 end-to-end tests pass |
| 3. Closed beta | About 4 weeks (Play needs 14 days of testing) | Real users, P1 beta features, stability | Google Play closed test (12+ testers for 14 days) | Beta exit criteria (01_PRD.md section 11) |
| 4. v1 launch | About 3 months | Paid plans, voice, web dashboard, store launch | Play Store production, then App Store | v1 exit criteria |
| 5. v2 | About 6 months | AI questions and complaints, digest, WhatsApp | Production | Roadmap review |

### Ways of working (every phase)

- **Branches:** short-lived feature branches, pull request into `main`, Conventional Commits. `main` is always releasable to staging.
- **Definition of done for a feature:** works offline where the PRD says so; strings in `en.json` and `hi.json`; colours and sizes only from tokens; light, dark and high contrast checked; Standard and Simple Mode checked; accessibility labels set; unit and component tests written; matches the screen in `Designs/`; merged with CI green.
- **Environments:** Local (Supabase CLI in Docker, Wrangler dev, Expo dev build) → Staging (second Supabase project, staging Worker and bucket, EAS `staging` channel) → Production (Mumbai Supabase project, `production` channel).
- **Releases:** merge to `main` deploys to staging automatically; a `v*` tag builds production. Database migrations go to staging first, then production after manual approval. JavaScript-only fixes ship through EAS Update; native changes need a store release.

### Phase 0: Setup

**Build and develop**
- [ ] *(Left for later, 13 Dec)* Create accounts: GitHub (private repo), Expo/EAS, Supabase (staging + production projects in Mumbai), Cloudflare (R2 buckets, Workers), Sentry, PostHog, RevenueCat, Google Play Console (personal). Apple Developer Program can wait until phase 4.
- [x] Monorepo with pnpm workspaces and Turborepo, using the layout in 05_TECH_STACK.md section 6 (`apps/mobile`, `apps/web`, `packages/shared`, `packages/tokens`, `supabase/` with `migrations/`, `seed.sql` and `tests/`, `workers/email-inbound`).
- [x] TypeScript strict, ESLint (with React Native accessibility plugin), Prettier, `lefthook` pre-commit.
- [x] `packages/tokens` from 06_DESIGN_DOC.md section 9: one Tailwind preset used by NativeWind (mobile) and Tailwind (web); light, dark and high-contrast palettes.
- [x] `packages/shared/i18n` with `en.json` and `hi.json` and a script that fails when a Hindi key is missing.
- [ ] Expo app (SDK 58, Expo Router, dev build) that opens on an Android phone. *(App written and its Android bundle builds; `expo-doctor` passes 20/20. Opening it on a phone needs a dev build, from EAS once the account exists or locally with Android Studio.)*
- [ ] Secrets set up as listed in 05_TECH_STACK.md section 10; nothing secret in the repo. *(Nothing secret in the repo; the secrets themselves wait for the accounts.)*

**Test**
- [x] Jest and Vitest wired up with one sample test each; React Native Testing Library installed.

**Deploy**
- [x] `ci.yml` runs on every pull request (and push to `main`): install, i18n key check, formatting, lint, type-check, unit tests. First run green on GitHub on 13 Dec 2026.
- [ ] `mobile-preview.yml`: merge to `main` makes an EAS internal build (and an EAS Update to `staging` once the app has `expo-updates`). *(Written; it stays off until the repository variable `EAS_PROJECT_ID` and the secret `EXPO_TOKEN` are set.)*

**Exit:** a pull request runs CI green, and an internal Android build installs from EAS.

**Left for later (13 Dec):** the accounts, their secrets, and the first EAS build. To finish Phase 0 then: create the Expo account, run `eas init` in `apps/mobile`, set `EAS_PROJECT_ID` (repository variable) and `EXPO_TOKEN` (secret) in GitHub, and install the first internal build on an Android phone.

**Setup choices made on 13 Dec** (latest versions that work together; see 05_TECH_STACK.md section 13):
- TypeScript 6.0, not 7.0: `typescript-eslint` supports up to 6.0.
- ESLint 9, not 10: Expo's lint config and the accessibility plugin don't support 10 yet.
- Tailwind 3 in the app and on the web: NativeWind 4 (the stable release) needs Tailwind 3. Move both to Tailwind 4 with NativeWind 5.
- App ID `com.roznio.sambhal` (Android package and iOS bundle ID; `in.sambhal.app` until 23 Dec) in `apps/mobile/app.config.ts`. It can't change after the first store upload.
- Supabase's CLI now writes `supabase/config.jsonc` (not `config.toml`).
- Dark values the Design Doc doesn't give, taken from the Stitch notes or the prototype, or chosen and contrast-checked in `packages/tokens/src/tokens.test.ts`: status chip backgrounds, brand tint `#173328`, `ink-400` = `ink-600`, `line-strong` `#8C9097`, `info-600` `#8AB4F8`.

### Phase 1: Foundations

**Build and develop**
- [x] SQL migrations for the full schema in 02_DB_DESIGN.md section 4 (enums, profiles, vaults, items, documents, coverages, renewals, service records, claims, reminders, devices, consents, entitlements, usage, audit, reference data, triggers).
- [x] Row-level security policies (02_DB_DESIGN.md section 5) and seed data (warranty defaults by category). *(Changes from the doc: 02_DB_DESIGN.md section 12.1. The 12-month warranty defaults are starting values to check.)*
- [ ] Auth: Google and email one-time code (FR-AUTH-1). No Apple sign-in (decided 23 Dec). Profile created on first sign-in. *(Email code done 13 Dec: Create account, Log in, Enter the code, sign-out (clears the phone's copy, warns about changes not yet backed up), session in Keychain / Keystore, profile and personal vault on first sign-in. Tested against the local auth server, including the email. Google sign-in waits for the Google Cloud and Supabase accounts.)*
- [x] Device database: `expo-sqlite` + Drizzle schema mirroring the server tables, with FTS5 for search (02_DB_DESIGN.md section 6). *(`apps/mobile/src/db`, migrations in `apps/mobile/drizzle`; English and Hindi prefix search tested.)*
- [x] Sync engine: outbox, `POST /sync-push`, `GET /sync-pull` with the `server_seq` cursor (02_DB_DESIGN.md section 7, 03_API_DESIGN.md section 4). *(Server: 03_API_DESIGN.md section 4.3. Phone: `apps/mobile/src/sync`. Runs on sign-in, when the app comes to the foreground, and every 60 seconds while open.)*
- [x] Files: `files-upload-url`, `files-complete`, `files-download-url` Edge Functions with R2 signed URLs; upload queue on the phone (20 Dec; off until the R2 settings exist).
- [x] UI kit in `apps/mobile/src/components`: buttons, cards, chips, list rows, coverage bar, bottom sheet, tab bar, toasts, empty states (06_DESIGN_DOC.md). *(In `apps/mobile/src/ui`: text (Inter / Noto Sans Devanagari, Hindi line height, Simple Mode sizes), buttons, icon button, card, status chip, Coverage Bars, segmented control, screen header, tab bar, empty state. Still to do: list rows, bottom sheet and toasts, built with the screens that first need them in MVP steps 2 and 3.)* *(22 Dec: list rows, bottom sheet and toasts are built too: `ui/BottomSheet.tsx`, `ui/Toast.tsx`, and rows such as `SettingsRow`.)*
- [ ] App shell: tab bar (Home, Items, Calendar, Family), theme switching, language switching, Sentry. *(Done except Sentry, which needs the account. Theme, language and mode are in Settings, apply at once and are remembered on the phone.)*

**Test**
- [x] pgTAP tests for every table as non-member, viewer, member and owner (`supabase test db`). *(119 tests.)*
- [x] Deno tests for each sync and file function: happy path, auth failure, validation. *(All done.)*
- [x] Unit tests for the sync merge rules and the date and money helpers. *(Sync rules and date helper done; money helper comes with the item forms.)* *(22 Dec: money too, `packages/shared/src/format.test.ts`.)*
- [x] Add pgTAP and function tests to `ci.yml` against a local Supabase.

**Deploy**
- [ ] `db-migrate.yml`: migrations to staging on tag, production after approval. *(Written; it runs once the hosted Supabase projects and their secrets exist.)*
- [ ] Edge Functions deployed to the staging project.

**Exit:** a tester signs in on two phones, adds a test row on one, and sees it on the other within 60 seconds (NFR-3). *(Automated in CI with two simulated phones against the real functions: `twoPhones.integration.test.ts`. The check on real phones needs sign-in and a dev build.)*

### Phase 2: MVP build

Build in this order, one step at a time (each roughly a week of work). Screens to match are in `Designs/` and `prototype/`.

| Step | Features | PRD IDs |
| --- | --- | --- |
| 1 | Onboarding: Launch, Welcome, language, sign up/in, verify email, Choose mode, What do you own, Allow notifications | FR-AUTH-1 to 5 |
| 2 | Items and coverages: Items list, filters, Item Detail, Edit item, Manual entry, coverages incl. part and return window, daily status, item actions | FR-ITEM-1, 2, 3, 5, 7; FR-CAP-5 |
| 3 | Capture: Add Sheet, Scanner (ML Kit / VisionKit) to PDF, import from files, share-in, on-device OCR filling Review Details, Saved toast | FR-CAP-1 to 4 |
| 4 | Renewals and reminders: Renewals list, Add renewal, Renewal Detail, repeat rules, local notifications with default timings, Reminder timing, quiet hours, notification opens the right item | FR-REN-1 to 4; FR-REM-1, 2, 3, 5 |
| 5 | Claim Mode (steps 1–2, kit PDF, call/WhatsApp/email/share, tracking, expired case); Home, Calendar, Search (offline, FTS5) | FR-CLM-1 to 5; FR-ORG-1 to 3 |
| 6 | Settings: theme, Simple Mode screens (Help without a helper), app lock (Settings - App lock), consents, export PDF/CSV, delete account, **Send feedback** and **Update available** (notification, Settings row, Please update); Home - Empty, Offline, Family - No vault ("Coming soon"), Free limit reached states; polish and bug fixing | FR-AUTH-6; FR-SET-1 to 4, 6, 7; FR-SHR-1 |

**Step 1 status (14 Dec 2026):**
- [x] Welcome in full (illustration card, days-left pill with Coverage Bars, icon rows, EN / हिं).
- [x] Choose mode, What do you own, Allow notifications, with the 3-step header and Skip. Mode applies on Continue; owned types are saved on the profile (`reminder_defaults.owned_types`, 02_DB_DESIGN.md section 12.2); the notification prompt (`expo-notifications`, Android channel "Reminders") only shows after tapping Allow.
- [x] Routing: a new account goes from Enter the code to onboarding; a returning account goes to Home and takes its mode, theme and owned types from the profile after the first sync (a language picked on Welcome is kept and saved). An onboarding left half-way resumes on the next start. Settings changes are saved to the profile too (`apps/mobile/src/prefs/profile.ts`).
- [x] Tests: screen tests in English, Hindi and Simple Mode; profile push and pull against the device database; start routing.
- [x] Launch screen with its motion (Design Doc 6.0), 14 Dec. Shown on a new install, before Welcome. The six household objects are the design's own vector drawings, ported to `react-native-svg` (`apps/mobile/src/features/launch/LaunchArt.tsx`); swap in the commissioned illustrations there when they arrive. Motion uses Reanimated: objects spring in from their corners (600 ms, 60 ms stagger), logo scales 0.6 → 1 with a 400 ms fade, tagline fades up 300 ms later, buttons slide up last; Reduce Motion fades only. Tested in English and Hindi.
- [ ] Continue with Google: built 23 Dec for the app and the website, hidden until the server has it. Left: the Google Cloud client and the Supabase settings (03_API_DESIGN.md section 3), then a try on a phone.
- [ ] Check on a real phone (needs a dev build); no emulator on the development Mac.

**Step 2 status (started 14 Dec 2026):**
- [x] Data layer (`apps/mobile/src/features/items/model.ts`): items and coverages read from the phone's database with today's status (covered / expiring / expired, worked out again each day and when the app reopens); the coverage that speaks for an item on cards is its longest whole-item coverage (part warranties only when there is nothing else); filters by status, category and room; sort by expiry, recently added or price; grouping by room (or category when no room is set); add, edit, sold / given away / disposed, archive, delete (with its coverages); add and change coverages. Shared date maths (`addMonths`, `coverageEnd`, `windowEnd`) and price parsing (`parseRupees`). 13 model tests on the designs' example data.
- [x] Archive: new `items.archived_at` column (server migration `20261214100000_items_archive.sql`, device migration `0002_items_archive`), because FR-ITEM-1 and Item actions have Archive but the schema had no way to store it. See 02_DB_DESIGN.md section 12.2.
- [x] UI kit additions: bottom sheet, choice chips, dropdown chips, date field (the phone's own date picker, `@react-native-community/datetimepicker`), full-width status bar. Toasts come with the Saved toast in step 3.
- [x] Items list (Designs/Items, Items - Empty, Filters): status bar (All / Expiring / Covered / Expired), Category and Room chips, Filters sheet with "Show N items", sort, groups by room, cards with icon (picked from the name), store · date, status chip and mini Coverage Bars. Sold, given away and archived items sit in their own section behind "Show". The tab bar's + opens Add item until the Add sheet arrives in step 3.
- [x] Add item (Manual entry): only the name needed; category guessed from the name until picked; brand, store, purchase date, price, warranty (1 year, 2 years, custom months; from the purchase date, or today when none), room.
- [x] Edit item: all details including model, serial number and delivery date, and the item's coverages with Add coverage.
- [x] Item Detail: stats (bought, price, store), the lead coverage with Coverage Bars and days left, other coverages with time left, a note when sold / given away / disposed / archived, Add coverage when there is none.
- [x] Item actions sheet: edit, add coverage, mark sold / given away / disposed (or make active again), archive / unarchive, delete with confirmation.
- [x] Add and Edit coverage: warranty, extended warranty, part warranty (part name), return window; preset lengths or a custom last day; starts from purchase, delivery or another date; live "Covered until … · N days" / "Return closes …" summary; delete.
- [x] Tests: 32 screen and model tests for items (English, Hindi, Simple Mode), on the designs' example data.
- Left for their own steps: item photo and documents (step 3, needs files), reminder timing on coverages (step 4), Claim warranty (step 5), service history (P1, beta), Vault filter and Move to Family vault (beta), Search button on Items (step 5).

**Step 3 status (14 Dec 2026):**
- [x] Bill reading rules (`packages/shared/src/billText.ts`): store, date, total, GSTIN (with checksum), brand, each marked sure or "Please check".
- [x] Files kept on the phone (`local_files`); document rows sync as `pending` and upload when R2 exists. Same file never saved twice (SHA-256, Duplicate warning - Same file).
- [x] Add sheet (Scan, Upload, Type it in), scanner to one PDF, file picker, on-device text reading of photos and scans (not PDFs), Check details with the bill preview, the "too blurry" state, Saved toast (return-window nudge for online stores), Documents on Item Detail with "Add a bill or photo", Save to Sambhal for files shared from other apps (Android).
- [x] 27 new tests (rules, flow, screens).
- [ ] Check on a real phone: scanner, text reading and share-in are native and untested until a dev build.
- Left out: Voice (Plus, v1), Forward by email (beta), Renewal document on share (step 4), duplicate by details (P1).

**Step 5 status (14 Dec 2026):**
- [x] Claim Mode (Claim Step 1, Step 2, Claim Success, Claim - Warranty expired; FR-CLM-1 to 4): what's wrong (fault chips per category, description, optional photo with the camera or gallery), the kit to review (details, which documents to send, the message in English or Hindi, editable), then WhatsApp, email, "Call {brand}" (finds the service number on the web, see note), Share PDF (cover page plus the bills, merged on the phone with `pdf-lib`), and Add follow-up reminder (a one-time renewal in 7 days). Expired or no warranty: extended warranty / AMC, the brand's service, a local repair shop, Add an AMC renewal.
- [x] Claim status (Claim Tracking; FR-CLM-5): timeline (kit sent with how and when, technician visited, resolved, rejected), complaint number with copy, notes, Add update, Mark resolved. Item Detail has Claim warranty and the item's claims.
- [x] Home (Designs/Home): greeting, things protected and total value, Expiring soon (opens Items filtered), Renewals due this month, Needs attention (returns, warranties within 30 days, renewals due or late), This week strip. Search and Settings in the header (see note).
- [x] Calendar (Calendar, Calendar - List view; FR-ORG-3): month grid with a dot per day by urgency, previous and next month, the chosen day's list; List view of everything ahead by day.
- [x] Search (Search, Search - No results; FR-ORG-1): items (FTS5 prefix search: name, brand, model, serial, store), words on bills (text read on the phone is now kept on the document), renewals; All / Items / Documents / Renewals; highlight; works offline.
- [x] Tests: 13 new (claims, Home, Calendar, Search; English and Hindi).
- [ ] Check on a real phone: camera, PDF merging, WhatsApp and email hand-off.

**Step 6 status (14 Dec 2026, in progress; paused at the user's request):**
- [x] Settings (Designs/Settings): account card, Language / Mode / Theme sheets, Reminders and quiet hours, App lock, Privacy and consents, Export my data, Plan (Free; plans come with the store launch), Help and support, Send feedback, sign out, Delete account, version. Update available card on top.
- [x] App lock (Settings - App lock): the phone's own unlock (fingerprint / face, PIN fallback), lock after 0 / 1 / 5 / 15 minutes away, hide the screen in recent apps (also blocks screenshots). "Phone PIN only" left out: the phone decides which method its prompt shows.
- [x] Privacy and consents (FR-SET-1): AI reading, email forwarding, analytics; each change is a new `consents` row (needs internet). Export (FR-SHR-1): PDF summary and CSV made on the phone; the ZIP with bill files waits for file storage.
- [x] Delete account (FR-SET-2): dialog with tick and "DELETE"; new Edge Function `account-delete` marks the profile deleted, removes family memberships, blocks sign-in and signs out every phone; the purge after 30 days is `cron-purge` (with the hosted accounts). Tested.
- [x] Send feedback (FR-SET-6): Bug / Something's not right / Idea, message, reply email, device details; kept on the phone and sent when online (new `feedback` table). Screenshot waits for file storage.
- [x] Update available (FR-SET-7): new `app_releases` table; notification once per version outside quiet hours, Settings card with What's new, Please update screen when below the minimum version (or when sync gets 426). Over-the-air updates join with the EAS account.
- [x] Simple Mode (15 Dec): Home with four big buttons and Coming up; My things with one plain line each; Help tab (read reminders aloud with the phone's voice in English or Hindi, bigger text in two steps, questions, support) with a More list to Renewals, Calendar, Search and Settings; "Something broke" picks a thing and opens its claim.
- [x] Home - Empty, Offline banner on Home (pending count, "Not synced" on the things affected; syncs as soon as the connection is back), Family - No vault with a Coming soon note, Free limit reached (sheet at item 101, then a toast; "Not backed up" on the item's card).
- [x] Sync: items refused over the free limit are kept marked and queued again, with their warranties, bills, renewals and claims, once older items are removed. Before this they were never retried. Tested against the real functions.
- [x] Fixed: tapping a tab crashed the app (Expo Router 58 changed what it gives a custom tab bar; a type cast hid it). Fixed: screens had transparent backgrounds, so tabs drew over each other. `tabs.test.tsx` now taps the real tab navigator.
- [x] Phase 2 review agents (15 Dec): Code Reviewer, Manual QA and End-to-end testing over all work so far. What they found and what was fixed: Project Notes.md, "Phase 2 review". End-to-end suite in `e2e/` (19 flows; see `e2e/README.md`).

**Web preview (14 Dec):** `pnpm db:start` and `pnpm functions:serve` at the root, then in `apps/mobile` run `pnpm web` and `pnpm web:proxy`, and open http://localhost:8082 (one tab only). Sign-in codes arrive in Mailpit at http://localhost:56324. Web-only stand-ins (`*.web.ts`) cover the scanner, secure storage and the FTS search index.

**Added 14 Dec 2026 (user request): Feedback and updates, built in step 6** (FR-SET-6, FR-SET-7):
- [x] Designs for Settings - Feedback, Feedback sent, Settings - Update available, Update sheet, Please update, Update notification: made in Stitch (English, Hindi, Dark), exported to `Designs/` and `Design Code/` on 14 Dec.
- [x] Send feedback: type (Bug, Something's not right, Idea), message, optional screenshot and reply email; app version, phone, OS and language attached. New server table `feedback` (insert-only for the signed-in user, readable by the team only); on the phone a queue sends it when online. Screenshots wait for file storage (R2). *(Built in step 6; screenshots wait for file storage, listed under Phase 4.)*
- [ ] Update check: over-the-air updates with `expo-updates` (needs the EAS account) and store releases from a new server table `app_releases` (platform, latest version, minimum supported version, what's new in English and Hindi). Local notification once per new version, outside quiet hours; tapping it opens the Update sheet. Play's in-app update flow when the Play Console account exists. *(Built in step 6: `app_releases`, the local notification and the Update sheet (`features/update`). Over-the-air updates and Play's in-app update wait for the EAS and Play accounts.)*

**Step 4 status (14 Dec 2026):**
- [x] Rules in `packages/shared`: default reminder timing per group (warranty 30/7/1, return window 2/0, insurance and PUC 15/3/0, other renewals 7/1), the user's own defaults read from the profile, quiet hours, when each reminder fires (`reminders.ts`); repeat rules and next due date (`renewals.ts`). 16 tests.
- [x] Renewals (Designs/Renewals): Upcoming, All, Done; grouped by month with Later; chips and date pills as designed; suggestions from What do you own when empty. Reached from Home (until the real Home in step 5) and from the item's Renewal card.
- [x] Add and Edit renewal: the eight kinds, name, linked item, provider, policy or reference number, amount, next due date, One time or every N days, months or years (defaults per kind), reminders.
- [x] Renewal Detail: days to go with the period bar, details, reminders, documents (policy PDF, certificate; FR-REN-4), history, Snooze, Mark as renewed (date and amount, next due date, Undo), edit and delete.
- [x] Reminder timing sheet (Reminder timing, Reminder timing - LG): days before, custom days, time of day with quiet hours, "Use these for all …". On renewals, on Item Detail (lead coverage) and on Add / Edit coverage.
- [x] Settings - Reminders: default timing for each group, quiet hours, family reminders (saved for the server's P1 push), monthly digest (Plus, later).
- [x] Local notifications (FR-REM-3): scheduled on the phone from coverages and renewals, kept in step after every change; a tap opens the item or renewal; "Mark renewed" and "Remind tomorrow" buttons. Cancelled on sign-out.
- [x] New column `renewals.history` (server and phone), synced; the two-phone test now covers a renewal.
- [x] Tests: 16 shared, 34 app (model, planner, scheduler, screens in English and Hindi), 1 more two-phone sync test.
- [ ] Check on a real phone: notifications only fire on a phone (needs a dev build).
- Decided: services count as renewals on Home (see Project Notes, step 4).


**Test**
- [x] Unit tests: coverage status and days-left maths, reminder scheduling and quiet hours, renewal repeat rules, OCR field rules, entitlements. *(22 Dec: `coverage.test.ts`, `reminders.test.ts` (quiet hours), `renewals.test.ts`, `billText.test.ts` (bill text rules) in `packages/shared`, `reminders/__tests__/plan.test.ts`; entitlements in the pgTAP tests.)*
- [x] Component tests for every P0 screen in English and Hindi, Standard and Simple Mode (19 Dec 2026: `src/test/__tests__/everyScreen.test.tsx` opens 36 screens in all four; App lock, Privacy, Export, Sign out, Delete account, Feedback and Update have their own tests).
- [ ] Maestro end-to-end flows: onboarding; scan to save; reminder opens item; claim kit share; offline add then sync. *(Written so far: `apps/mobile/.maestro/sign-up.yaml` and `family-invite.yaml`; the rest, and running them, need a dev build on a phone.)*
- [ ] Manual check of each P0 screen in the four combinations: light English, light Hindi, dark English, dark Hindi.
- [ ] Device matrix: a 3 GB RAM Android phone and a mid-range Android. Cold start under 2.5 s; 500-item list at 60 fps; Android download under 40 MB (NFR-1, NFR-9).

**Deploy**
- [ ] Every merge goes to staging; internal testers install from EAS.
- [ ] Use the example data in `docs/Project Notes.md` as staging seed data.

**Exit:** every P0 requirement works on a 3 GB RAM Android phone, Maestro P0 flows pass in English and Hindi, crash-free sessions in internal testing above 99%.

### Phase 3: Closed beta

**Build and develop (P1 beta scope)**
- [x] Email forwarding (FR-CAP-6), code and tests, 18 Dec 2026: the Email Worker (`workers/email-inbound`), `webhook-inbound`, the address in Settings - Bill forwarding and on the Add sheet, emailed bills in Forwarded bills. Hidden in the app until it is set up.
- [ ] Email forwarding, with the Cloudflare account and the hosted Supabase project: the steps in `workers/email-inbound/README.md`, then forward real bills from Gmail and Outlook.
- [x] WhatsApp forwarding (FR-CAP-10), code and tests, 15 Dec 2026: `webhook-whatsapp`, `whatsapp-link`, `forwarded-file`, the tables in 02_DB_DESIGN.md 12.4, WhatsApp on the Add sheet, Connect WhatsApp, Forwarded bills, Settings - Bill forwarding, the "to review" card on Home. Hidden in the app until the number exists.
- [ ] WhatsApp forwarding, once the Meta account and number exist: set the five secrets (`supabase/functions/.env.example`), point Meta's webhook at `webhook-whatsapp` (field `messages`), then try it from a real phone (photo, PDF, order message, a sender with a WhatsApp username).
- [x] WhatsApp forwarding: the file is stored on arrival once R2 exists, so bills not reviewed within 7 days keep theirs (22 Dec).
- [ ] WhatsApp forwarding, once server push exists: "New bill from WhatsApp. Review?".
- [x] Family vault (FR-FAM-1 to 6), 18 Dec 2026: create, rename, invite by code or QR (7 days, one person), join, roles, handing over, moving items and renewals, who gets reminders, helping a Simple Mode member, leaving; Family, Member, Invite, Join and Move screens, the vault filter and the vault choice on Add item. See 02_DB_DESIGN.md 12.5 and Project Notes.
- [ ] Family vault, once the website is published: `EXPO_PUBLIC_SITE_URL`, and `/.well-known/assetlinks.json` on the website with the fingerprint of the app's signing key (from EAS, and from Play App Signing), so invite links open in the app. The Android side is in `app.config.ts` (23 Dec); iOS (`associatedDomains`) comes with iOS.
- [ ] Family vault, once R2 exists: bill files reach the other members, and moving an item copies its uploaded files.
- [ ] Family vault, on a real phone: scan an invite's QR code.
- [x] Your name (18 Dec): tap the account card in Settings. It starts as the first part of the email, and family members see it. Not in a design yet.
- [x] Nightly purge (18 Dec): erases accounts 29 days after deletion, blanks things deleted over 30 days ago, clears old forwarded bills and messages (02_DB_DESIGN.md 12.8).
- [ ] Purge, with the hosted accounts: check `pg_cron` runs it, watch `purge_runs` in `health.yml`, and check the backup bucket deletes after 5 days. Look in `auth.audit_log_entries`: if log-ins are written there, erasing an account must clear them (`purge_runs.problems` stays empty); or turn that log off in the project's auth settings. Once R2 exists: delete the files in `files_to_delete`.
- [x] Server reminders (FR-REM-4), code and tests, 19 Dec: pushes to phones that haven't heard of a deadline, "new bill to review", delivery receipts. Off until the accounts exist.
- [ ] Server reminders, once the Expo and Supabase accounts exist: `EAS_PROJECT_ID`, the FCM key in EAS, `CRON_SECRET`, and the two vault secrets (end of `20261219120000_push_reminders.sql`); then check on a real phone.
- [x] AI bill reading (FR-CAP-7), code and tests, 19 Dec: offered on Check details, with its own consent and monthly quota. Off until the server has a key.
- [x] Bill reading on the phone, second version, 23 Dec: model, serial or IMEI, warranty, several things on a bill, tilted photos and scanned PDFs (Project Notes).
- [ ] Bill reading: try 10 or more real bills on a real phone, and add what is read wrongly to `billCorpus.ts`.
- [ ] AI bill reading, once there is a Google AI key on a project with billing on (free projects may be used to improve Google's products): set `AI_API_KEY`, then try 20 or more real bills, Hindi ones too, and compare with what is printed.
- [x] Duplicate detection (FR-CAP-9): the exact same file (Phase 2), and the same shop, date and amount, which can be saved anyway (19 Dec).
- [x] Website (FR-WEB-1), 18 Dec 2026: home page with the waitlist, privacy policy, terms, support, delete account (works without the app, hands over a family vault first) and the page behind invite links, in English and Hindi, light and dark (`apps/web`). *(23 Dec: redesigned throughout; the home page plays the app in four steps.)*
- [ ] Website, before it is published: the address `sambhal.roznio.com` given to the worker in Cloudflare, a contact mailbox someone reads, and the legal review. Then `pnpm run deploy` in `apps/web`.
- [ ] Fix what testers report.

**Test**
- [x] Maestro: family invite flow written (`apps/mobile/.maestro`), 19 Dec. Not run yet: it needs a phone or an emulator.
- [x] pgTAP: family roles and vault moves (`supabase/tests/family.test.sql`), and an end-to-end test on two phones (`e2e/tests/family.spec.ts`), 18 Dec.
- [x] Function tests: inbound email (done 18 Dec), WhatsApp (signature, link code, unknown number, media download, quota), AI extract (quota, consent off). *(22 Dec: WhatsApp in `whatsapp_test.ts` (signature, link code, unknown sender, consent, file to its user only) and `whatsapp.test.sql` (quota); AI extract in `ai_test.ts` (off without a key, consent, counting).)*
- [x] Restoring a backup: `scripts/restore.sh`, tried on 19 Dec with local data (every row and counter matched). `backup.yml` repeats it every Sunday.
- [ ] Restore the first real backup into a scratch project once, by hand.
- [ ] Native-speaker review of all Hindi strings starts.

**Deploy**
- [x] Production Supabase project, Worker and R2 buckets live (24 Dec 2026): the website and the app's `live` build use it; sign-up by code, Google, bills on phone and website, nightly backup with a trial restore, the second copy of bills, and a real payment of ₹129 all tried on it. `production` update channel: with `expo-updates`.
- [x] Workflows written and linted, 19 Dec, each off until its accounts exist (the settings are at the top of each file): `mobile-release.yml`, `web-deploy.yml`, `db-migrate.yml`, `backup.yml`, `health.yml`.
- [ ] Turn the workflows on and run each once. In EAS, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` for `preview` and `production`: a build stops without them.
- [ ] Recruit at least 12 testers and keep them opted in for 14 days in a row (needed for a new personal Play account).

**Exit (from 01_PRD.md section 11):** 12+ testers for 14 days; crash-free sessions above 99%; testers add 5+ items on average; all P0 flows pass end-to-end on a 3 GB RAM phone in English and Hindi, Standard and Simple Mode; privacy policy, terms and deletion pages live; nightly backup running and restore tested.

### Phase 4: v1 launch

**Build and develop**
- [x] Paid plans through Razorpay on the website: buying, cancelling, `subscription` and `webhook-razorpay`, the plan in the app (FR-SET-5, built 23 Dec 2026; tried with test keys 24 Dec 2026: bought, noticed, cancelled; still to do: live keys, after deploying `subscription` again).
- [x] Service history (FR-ITEM-6), 19 Dec 2026: on Item Detail, a list with the total spent; add, edit and delete a record (date, work, cost, technician, note, receipt, under warranty). On the web dashboard (view only) and in the CSV export.
- [x] Default warranty suggestions (FR-ITEM-4), 19 Dec 2026: Add item, in the app and on the web, offers the usual period for the brand or category when none is set.
- [x] Brand periods for the suggestions, 26 Dec 2026: Samsung, LG, Bosch and Daikin, by product, from their own websites (`packages/shared/src/brandWarranty.ts`, with the links). In code, not in `warranty_defaults`, which has no product. Read the pages again in December 2027.
- [ ] More brands: Whirlpool, Voltas, Haier, Panasonic, Sony, Godrej, IFB (no clear page found, or an offer that needs registering).
- [x] Resale handover PDF (FR-SHR-2), 19 Dec 2026: from Item actions, with the warranty left and service history; name, address and price can be hidden; then "Mark as sold".
- [ ] Check on a real phone: the handover PDF with attached files (merging is native), and sharing it.
- [x] Insights (FR-ORG-4), 19 Dec 2026: in Settings. Spending this year or all time by category, year and store, and a coverage summary.
- [ ] Insights, with paid plans: the Free plan shows this year only (`insights.full`).
- [x] Voice add in English and Hindi (FR-CAP-8), 19 Dec 2026: the phone's own speech recognition; the thing, shop, day, price and warranty are picked out on the phone and checked in the usual form.
- [ ] Check voice add on real phones (needs a dev build): speech in en-IN and hi-IN, with and without internet, the permission question, and how well shop and brand names are heard.
- [ ] Voice add, with paid plans: Plus only (`voice.add`).
- [x] Web dashboard, 19 Dec 2026 (`apps/web/src/dash`, at `/app` and `/hi/app`): log in with an email code, items table with search, filters and sorting, item panel, add and edit by typing (with a warranty, and the same-bill warning), claim kit in English or Hindi saved as a PDF from the browser's print window (FR-WEB-2 to 5).
- [x] Web dashboard: upload a bill with a new or saved item, open bills, and print photos of papers with the claim kit (22 Dec). Off until R2 and `NEXT_PUBLIC_FILES_URL` exist.
- [ ] Web dashboard, once R2 exists: allow the site in the bucket's CORS rule and try upload and download for real. Once the Google account exists: its log-in button.
- [ ] iOS: share extension, VisionKit scanner, TestFlight build.

**Test**
- [ ] Purchases in Play and App Store sandbox: buy, renew, cancel, restore, family sharing.
- [x] Playwright tests for the dashboard, 19 Dec 2026: `e2e/tests/dashboard.spec.ts` (log in, view, edit, add, roles, free limit, claim kit, Hindi at 320 px). Downloading bills is added with R2.
- [ ] Device matrix adds an older iPhone.
- [x] Security review of RLS, functions and secrets, and the DPDP checklist, 19 Dec 2026 (Project Notes, "Security and DPDP check").
- [ ] Security, with the hosted accounts: "Confirm email" ON in both Supabase projects (`health.yml` checks it), GraphQL not exposed, never `supabase config push` (it would bring the tests' phone numbers and codes; `health.yml` checks), 60 seconds between codes, two-step log-in on every service, Dependabot alerts on in GitHub.
- [x] Security check again for file backup and share links, which open new ways in (20 Dec; Project Notes, "Share links").
- [ ] Hindi review finished and applied.

- [x] Phase 4 code so far reviewed by the three agents and fixed, 19 Dec 2026 (Project Notes, "Phase 4 review").
- [x] Keep both changes when two people edit different fields of one item while one is offline (20 Dec; the same field: the later edit wins).
- [x] File backup (20 Dec): server, phone and the four Batch 1 screens (Settings - Backup, Item Detail - Document states, New phone, Storage full), plus a list of the largest files where a bill can be deleted. Off until the R2 settings exist.
- [ ] File backup, once the Cloudflare account exists: private bucket `sambhal-docs` with the CORS rule and token in `supabase/functions/.env.example`; the four `R2_*` secrets; then on real phones: upload and download on Wi-Fi and mobile data, a 20 MB file, the progress ring, and a new phone.
- [ ] Second copy of the files (written 24 Dec 2026: `scripts/copy-files.mjs`, the job `files` in `backup.yml`): every night new files go from the first bucket to one of their own, with a token the functions don't have and a bucket lock of 5 days on `files/`. A file gone from the first is deleted from the second 3 days later, not 5: with the nights in between, 5 could pass the 35 days the privacy policy promises. When more than 20 files and a quarter of all are gone at once, nothing is deleted and the run fails. No lock on the first bucket: an upload that is tried again writes the same key, which a lock refuses, and the readable copy of a bill made extra private must go at once. Left: the bucket, its lock, two tokens and the variables `FILES_BUCKET` and `COPY_BUCKET`; then try it with a real bill, and put one back with `--back`.
- [ ] CAPTCHA at sign-in, with the Cloudflare account: a Turnstile key, then the app and website send its token (`options.captchaToken` in `signInWithOtp`), and only after that version is out turn it on in Supabase (Auth, Bot protection): on before that, nobody could sign in. The waitlist form needs it too. Nothing is built: until then Supabase's limits per address and per IP are the protection.
- [x] After file backup: bills in the web dashboard (view, upload, claim kit), "Full backup (ZIP)" in Export, feedback screenshots, and keeping WhatsApp files on arrival (22 Dec; the ZIP works now, the rest once R2 exists).
- [x] Every promise in the docs checked against the code, 22 Dec: `docs/Coverage.md`.

**Deploy**
- [ ] Before charging users: trademark check for "Sambhal", chartered accountant advice on income tax and GST, store listings in English and Hindi, data safety / privacy labels.
- [ ] Play Store production with a staged rollout (10% → 50% → 100%), watching Sentry crash rates at each step.
- [ ] App Store submission after Android is stable.
- [ ] Web dashboard to production.

**Exit (v1 → v2):** day-30 retention near 25%; paid users cover running costs.

### Phase 5: v2

- [x] AI "Is this covered?" (FR-CLM-6), 20 Dec: server and the five Batch 3 screens. Off until there is an AI key; reads scans only with file backup on.
- [ ] "Is this covered?", once there is an AI key: try 30 or more real questions on real cards (English and Hindi, good and bad photos), and check every quote against the card. The free plan has none since 23 Dec 2026.md).
- [x] Complaint when a claim is refused (FR-CLM-7), 20 Dec: the three Batch 4 screens, the plain letter (works now, no account needed) and the AI's (off until there is an AI key).
- [ ] Have the plain complaint letter and "What you can do" read by the lawyer and the Hindi reviewer. Check 1915 and e-jagriti.gov.in again before launch.
- [x] Monthly summary email (FR-REM-6) and WhatsApp reminders (FR-REM-7), 20 Dec: the three Batch 6 screens, sending, and stopping from the message itself. Off until the accounts exist.
- [ ] Monthly summary, once there is a domain and an email sender: `EMAIL_API_KEY`, `EMAIL_FROM`, `SITE_URL`; then look at it in Gmail, Outlook and on a phone, and press Gmail's Unsubscribe.
- [ ] WhatsApp reminders, once there is the Meta account: get the template in `_shared/whatsapp.ts` (`whatsappRemindersOn`) approved in English and Hindi, set `WHATSAPP_REMINDER_TEMPLATE`, and check the price per message.
- [ ] At launch: limit both to paid plans (`messages_allowed` in the database; 01_PRD.md section 6).
- [x] Time-limited share links (FR-SHR-3), 20 Dec: make, list and stop on the phone; the page on the website. Needs the app's `EXPO_PUBLIC_SITE_URL`.
- [x] Service centres, 20 Dec: the two Batch 5 screens, used by claims, "Is this covered?" and Item actions. Shows nothing until numbers are checked.
- [x] *(Decided 24 Dec 2026: the app launches with all 18 marked "from the brand's website, not checked", so nobody has to call them first.)* Optional, later: call each number in `supabase/service_numbers.csv` (18 lines, from the brands' own sites on 20 Dec 2026), correct it, and write the day in `checked_on`; then `pnpm --silent service-numbers` makes the SQL for the hosted database. Again every three months.
- [x] Service centres "Near you" as designed, 20 Dec: distance, opening hours, call and directions, from Google Maps through our server, with the person's location only when they tap, or a place they type. Off until there is a Maps key.
- [ ] "Near you", once there is a Google Cloud account: a key for the Places API (New) only, `GOOGLE_MAPS_KEY`, `GOOGLE_MAPS_MONTHLY_MAX`, a budget alert, and the price per search; then try it for five brands in three cities. Say in the stores' forms that the app uses location (approximate, not kept).
- [x] Extra-private (end-to-end encrypted) things, 21 Dec: the five Batch 8 screens, the recovery code (PDF and print), opening on a new phone with the code or by approving it from another phone, encrypted bills, and the server keeping only placeholders. Works now: no account needed.
- [x] Extra private: the encryption read again with fresh eyes and what it found fixed, and what stays readable said in the privacy policy, 22 Dec (03_API_DESIGN.md section 14; Project Notes).
- [ ] Extra private, before launch: try it on two real phones (Keychain, Keystore, printing, screenshots, the recovery code PDF).
- [x] Phone number sign-in (FR-AUTH-7), 21 Dec: the three Batch 7 screens (Email or Phone on Create account and Log in, the SMS code, Settings > Ways to sign in), adding an email to a phone account or a phone to an email account, and log-in by phone on the website. Off until a hosted project has an SMS sender; on locally with test numbers.
- [x] Phone codes on WhatsApp instead of SMS (cheaper, no DLT), 23 Dec: `auth-send-code`, limits on how many are sent, new wording. Tried locally against the real auth server with a stand-in for Meta.
- [ ] Turn phone sign-in on: Meta app, number and approved code template, and the settings in 03_API_DESIGN.md section 3; then try it on a real phone.
- [ ] Move to Supabase Pro when the upgrade triggers in 04_SYSTEM_DESIGN.md section 6 are hit.

### After launch (ongoing)

- **Monitoring:** Sentry (crashes, errors), PostHog (opt-in product analytics, events in 01_PRD.md section 10), Supabase logs, `daily_metrics`, `health.yml`. All built 22 Dec 2026 (04_SYSTEM_DESIGN.md section 7).
- [ ] Monitoring, once the accounts exist: Sentry projects (EU region) for the app, website and functions, and a PostHog project (EU); set `EXPO_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_KEY`, and `SENTRY_ORG`, `SENTRY_PROJECT` and the secret `SENTRY_AUTH_TOKEN` in EAS for readable crash reports; turn off IP storage; alerts for new issues and crash-free sessions under 99.5%. Then break something on purpose in each and see it arrive.
- [x] Bot check before a log-in code, 25 Dec 2026: Cloudflare Turnstile on the website and, through the website's `/captcha` page, in the app. Off until its keys exist. Tried locally against the real auth server with Cloudflare's test keys (website log-in; the app's page on its own, not yet inside the app on a phone).
- [ ] Turn the bot check on, **in this order**: (1) make a Turnstile widget for sambhal.roznio.com, (2) publish the website with `NEXT_PUBLIC_TURNSTILE_KEY`, (3) build the app with `EXPO_PUBLIC_CAPTCHA=1` and try it on a phone, (4) when everybody has that version, turn on Captcha protection in Supabase with the secret key. Doing 4 early stops everybody on an older app from logging in.
- [x] Play listing, 25 Dec 2026: icon, pictures, texts in English and Hindi, answers for the forms (in the owner's Downloads folder). Pages the app opens on the website hide plans and log-in (`?from=app`).
- [x] Play review: Google's reviewers log in without reading an emailed code (`review-sign-in`, 26 Dec 2026).
- [ ] Turn it on: the migration and function on the live server, the secret `REVIEW_CODE`, a new app build, and the address and code in the Play Console (App access).
- [ ] Fair design check (`/fair-design`): repeat by December 2027 and after any change to how plans are sold; change the date in `apps/web/src/legal.ts`.
- [ ] When file backup is turned on: change the help text on the website that says bill files stay on the phone (`apps/web/src/legal.ts`, "I have a new phone").
- **Targets:** crash-free sessions 99.5% (NFR-4); sync within 60 seconds (NFR-3).
- **Incidents:** roll back JavaScript with EAS Update; pause a staged rollout in Play Console; follow the breach plan in 04_SYSTEM_DESIGN.md section 9 for any data incident.
- **Release rhythm:** EAS Update for small fixes as needed; a store release every 2–4 weeks.

## Next steps

1. **Resume here (23 Dec):** the three-agent review (Code Reviewer, Manual QA, End to End) is done, fixed and merged to `main`; 111 end-to-end tests pass. All screens in Stitch are built and copied to `Designs/`. The owner's five decisions are made (23 Dec, `docs/Coverage.md` "Needs the owner"). The private things list and "Call Amit" (Stitch Batch 9) are built (23 Dec). The domain is `roznio.com` (23 Dec). Next: the accounts (Next steps below), and the first look on a real phone, with the tests the owner put off until then (scanner, app lock, sharing in, notifications) and the narrow-screen fixes of Manual QA. A local Supabase started before 22 Dec needs one restart (`pnpm db:stop`, `pnpm db:start`) for the admin panel's authenticator codes.
2. Share the prototype with beta testers (share it from its claude.ai page).
3. Commission the 8 original category illustrations and the app icon (needed before the Play listing in phase 3).
4. Find a native speaker for the Hindi review (starts in phase 3).
