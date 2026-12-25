# Sambhal: System Design

| | |
| --- | --- |
| Version | 1.0 (draft) |
| Date | 5 December 2026 |
| Related docs | 02_DB_DESIGN.md, 03_API_DESIGN.md, 05_TECH_STACK.md |

---

## 1. Goals and constraints

| Goal | How the design meets it |
| --- | --- |
| Works offline, fast on low-end phones | Full local copy in SQLite; UI reads only from the local database |
| Reminders never missed | Scheduled on the device; server push as a backup |
| Private and secure | RLS on every table, private file bucket, short-lived signed URLs, secrets only on the server |
| Near-zero running cost at launch | Supabase Free, Cloudflare Free (Workers, Email Routing, R2 allowance), Expo free plan |
| One developer can run it | Managed services only; no servers to patch |
| Room to grow | Postgres scales vertically to hundreds of thousands of users; files on R2 scale without limit |

Constraints: individual publisher; Supabase Free limits (500 MB database, 1 GB files, 50,000 MAU, 5 GB egress, pauses after a week without activity, no backups); Google Play's closed-test rule for new personal accounts.

## 2. Architecture

```mermaid
flowchart LR
  subgraph Phone["Phone app (Expo, React Native)"]
    UI[Screens<br/>Standard + Simple Mode]
    LDB[(SQLite<br/>local copy)]
    OB[Outbox]
    SCN[Scanner + on-device OCR]
    LN[Local notifications]
    UI <--> LDB
    UI --> OB
    SCN --> LDB
    LDB --> LN
  end

  subgraph CF["Cloudflare"]
    WEB[Next.js site + dashboard<br/>Workers]
    EW[Email Worker]
    R2[(R2 bucket<br/>documents)]
    R2B[(R2 bucket<br/>backups)]
  end

  subgraph SB["Supabase (Mumbai)"]
    AUTH[Auth]
    PG[(Postgres + RLS)]
    EF[Edge Functions]
    CRON[pg_cron jobs]
  end

  subgraph EXT["Outside services"]
    AI[AI vision model]
    PUSH[Expo push<br/>FCM / APNs]
    RC[Razorpay<br/>UPI and cards, on the website]
    GH[GitHub Actions]
  end

  OB -- sync-push / sync-pull --> EF
  UI -- sign in --> AUTH
  UI -- signed PUT/GET --> R2
  EF <--> PG
  EF -- sign URLs --> R2
  EF --> AI
  CRON --> EF
  EF --> PUSH
  PUSH --> LN
  RC -- webhook --> EF
  UI -- purchase --> RC
  EW -- HMAC webhook --> EF
  EW --> R2
  WEB --> AUTH
  WEB --> PG
  WEB --> EF
  GH -- nightly pg_dump --> R2B
```

### Component responsibilities

| Component | Responsibility | Holds state? |
| --- | --- | --- |
| Phone app | UI, local database, scanning, OCR, local reminders, outbox, PDF building | Yes (full copy of the user's vaults) |
| Supabase Auth | Accounts, sessions, phone, Google and email sign-in | Yes |
| Postgres | Source of truth for rows, membership, entitlements, usage | Yes |
| Edge Functions | Sync, signed URLs, AI calls, invites, webhooks, export, deletion | No |
| pg_cron | Triggers scheduled functions | No |
| Cloudflare R2 | Files, OCR text, claim kits, exports, backups | Yes |
| Email Worker | Receives forwarded bills, stores raw email and attachments, calls the inbound webhook | No |
| WhatsApp Cloud API (Meta) | Sambhal's WhatsApp number; delivers users' messages to `webhook-whatsapp` and sends the replies | No |
| Next.js site | Home page, legal pages, web dashboard | No |
| Razorpay | Payments and subscription state | Yes (mirrored to `subscriptions` and `entitlements`) |
| Expo push | Delivers push notifications to FCM and APNs | No |
| GitHub Actions | CI, nightly backup, scheduled health checks | No |

## 3. Key flows

### 3.1 Add a bill by scanning

```mermaid
sequenceDiagram
  participant U as User
  participant App
  participant DB as SQLite
  participant EF as Edge Functions
  participant R2
  participant AI

  U->>App: Tap + then Scan
  App->>App: Native scanner (ML Kit / VisionKit), compress to PDF
  App->>App: On-device OCR, rule-based field guess
  alt Plus, or free quota left, and AI consent given
    App->>EF: files-upload-url
    EF-->>App: Signed PUT URL
    App->>R2: PUT file
    App->>EF: ai-extract(document_id)
    EF->>R2: Read file
    EF->>AI: Image + JSON schema
    AI-->>EF: Fields + confidence
    EF-->>App: Fields
  end
  App->>U: Review screen (low-confidence fields highlighted)
  U->>App: Save
  App->>DB: Insert item, document, coverages
  App->>App: Schedule local reminders
  App->>EF: sync-push (in background)
```

If the phone is offline, the item and reminders are saved locally at once. The file upload and AI step run later; AI suggestions then show as an "Improve with AI" card on the item.

### 3.2 Forwarded email bill

1. The user forwards an order email to `name@roznio.com`.
2. Cloudflare Email Routing hands it to the Email Worker (free up to 100,000 events a day).
3. The Worker parses it with `postal-mime`, stores the raw email and attachments in R2, and calls `/webhook-inbound` with an HMAC signature.
4. The function checks the sender against the user's verified addresses, consent and quota, then adds it to `forwarded_bills` with its files.
5. Push: "New bill from Croma: LG washing machine. Review?" The draft syncs to the phone; the user confirms in one tap.

### 3.2a Bill sent on WhatsApp (FR-CAP-10)

1. Once: Add sheet → "Connect WhatsApp" → the app gets a one-time code from `/whatsapp-link` and opens WhatsApp with "LINK K7X2Q9" typed to Sambhal's number; the user taps Send and the number is linked.
2. Later the user sends or forwards a bill photo, PDF or order message to that chat.
3. Meta calls `/webhook-whatsapp`; the function checks the signature, the linked sender, consent and quota, adds the bill to `forwarded_bills`, and replies in the chat.
4. The app shows it on Home and under Forwarded bills. Review fetches the file through `/forwarded-file` (kept in R2 on arrival; until R2 exists, straight from WhatsApp, which has it for 7 days), reads it on the phone and opens Check details. Saving makes the item (`source = 'whatsapp'`).

### 3.3 Reminders

```mermaid
flowchart TD
  A[Coverage or renewal saved on phone] --> B[Phone schedules local notifications<br/>for each offset, respecting quiet hours]
  A --> C[Row syncs to server]
  C --> D[cron-plan-reminders, daily 02:30 IST<br/>creates reminder rows for next 14 days<br/>for every member with gets_reminders]
  D --> E[cron-reminders every 15 min<br/>sends due rows via Expo push]
  E --> F{Device already showed<br/>the local one?}
  F -- yes --> G[App suppresses duplicate<br/>using the reminder key]
  F -- no --> H[Notification shown]
```

- The local notification ID and the server reminder share one key (`{target_id}:{offset}`), so the app can drop a duplicate push.
- Server push matters for reinstalls, new devices, and family members who did not create the item.

### 3.4 Sync

- **Push**: outbox batches of 200, retried with exponential backoff (2 s, 4 s, 8 s, up to 5 minutes).
- **Pull**: `server_seq` cursor, pages of 500.
- **Triggers**: app open, resume, right after every local change, on a Realtime "changed" message after a change on another device or by a family member, and every 60 s in the foreground (15 s while Realtime isn't connected). See 03_API_DESIGN.md section 4.2.
- **Files** upload separately and resume after network loss; a document shows "Waiting to upload" until done.
- Conflict rules are in 02_DB_DESIGN.md section 7.

### 3.5 Claim Mode

1. The user taps "Claim warranty"; the app reads coverage status from SQLite.
2. Optional fault photo is added as a `photo` document.
3. The app builds the claim kit PDF **on the device** when the documents are local (fast, works offline); otherwise it calls `/claim-kit`.
4. The share sheet sends it by WhatsApp, email or call script; a `claim_events` row records the channel.

### 3.6 Family sharing

1. The owner calls `/vault-invite`; the app shows a link and a QR code.
2. The invitee opens the link (the app's universal link) and calls `/vault-join`.
3. The next pull returns the whole vault to the new member's phone.
4. Changes by any member bump `server_seq`; other members get a silent push hint and pull.

### 3.7 Purchases

1. The website's Settings show Plus and Family, monthly and yearly.
2. Razorpay's own window takes the payment; card and UPI details never reach our page or server.
3. Razorpay calls `/webhook-razorpay`; the server asks Razorpay how the subscription stands and updates `entitlements`.
4. The app asks `/subscription` with every sync, keeps a copy for offline, and backs up what was over the free limit once a plan is on.

## 4. Data protection

| Layer | Control |
| --- | --- |
| Transport | TLS everywhere; certificate pinning not used in v1 (Expo update compatibility); revisit for v2 |
| At rest, server | Supabase Postgres encryption at rest; R2 encryption at rest |
| At rest, phone | Database and files in app-private storage; tokens in Keychain/Keystore; app lock with biometrics; no Android cloud or cable backup |
| Access | RLS on every table; vault-scoped file keys; 10-minute signed URLs |
| Secrets | Supabase function secrets and Cloudflare secrets; never in the app bundle or the repo |
| AI | Only with consent; provider plan that does not train on API data; no images kept after processing |
| Logs | No document content, OCR text, names, phone numbers or emails in logs; request IDs only |
| Abuse | Rate limits; email sender allow-list; file type and size checks |
| Optional E2E (v2) | Per-item client-side encryption; server features (AI, email) then unavailable for that item |

## 5. Reliability and failure modes

| Failure | Effect | Handling |
| --- | --- | --- |
| No internet | Sync, AI, email intake pause | App fully usable; outbox and file queue resume later |
| Supabase project paused (free tier, a week of no activity) | Sync fails | Unlikely once real users are active; `cron-health` and an external uptime check (free tier) alert; un-pause from the dashboard |
| Supabase outage | Sync, sign-in fail | Local app keeps working; users already signed in are unaffected |
| R2 outage | Uploads and downloads fail | Files kept on device and retried; local copies still open |
| AI provider down or slow | Extraction fails | Timeout at 20 s; fall back to on-device fields; "Try AI again" button |
| Push not delivered | Missed server reminder | Local notification already scheduled on the device |
| Bad app release | Crashes | EAS Update rollback within minutes; staged Play rollout (10%, 50%, 100%) |
| Bad migration | Data errors | Forward-only, backward-compatible migrations; nightly backups; restore drill |
| Lost phone | Data on device | Everything synced is restorable after sign-in; app lock protects the lost phone |

### Targets

| Measure | Target |
| --- | --- |
| API availability (monthly) | 99.5% (limited by managed services) |
| Recovery point objective | 24 hours (nightly backup); near zero for data still on devices |
| Recovery time objective | 4 hours |

## 6. Scalability

| Stage | Users | Change |
| --- | --- | --- |
| Launch | Up to about 6,000 | Supabase Free, Cloudflare Free |
| Upgrade trigger hit | Database above 400 MB, MAU above 40,000, egress above 4 GB a month, or first paying users | Move to Supabase Pro |
| 100,000+ | Larger Supabase compute; read replica for the web dashboard if needed; partition `reminders` and `audit_log` by month |

Why this holds up:

- Most reads happen on the phone, so the server mostly handles sync traffic.
- Files go straight between the phone and R2 using signed URLs; they never pass through Supabase, so Supabase egress stays low.
- Sync pulls use the `(vault_id, server_seq)` index and return only changes.

### Rough load at 10,000 daily active users (estimate)

| Traffic | Estimate |
| --- | --- |
| Sync pulls | About 10 per user per day, so about 100,000 a day, most returning nothing |
| Sync pushes | About 3 per user per day, so about 30,000 a day |
| File uploads | About 0.5 per user per day at 400 KB, so about 2 GB a day to R2 |
| AI calls | Mostly paid users; a few thousand a day |

These are planning numbers to check against real analytics after launch.

## 7. Observability

Built 22 Dec 2026; everything that needs an account stays off until its key is set.

| What | How | Turned on by |
| --- | --- | --- |
| Crashes and errors in the app | Sentry (`apps/mobile/src/lib/monitoring.ts`), only with the "Usage analytics" consent. Errors the app gets over by itself (sync, backup, reminders, the device database) are reported too, once each time it is opened | `EXPO_PUBLIC_SENTRY_DSN` |
| Errors on the website and dashboard | Sentry (`apps/web/src/monitoring.ts`), without the address, since links can hold a code or token | `NEXT_PUBLIC_SENTRY_DSN` |
| Errors in the functions and the email Worker | Sentry, through `sentry.ts` (no SDK) | `SENTRY_DSN` |
| Function logs | One JSON line for each call (function, status, time taken, request id) and each problem (`_shared/log.ts`), in Supabase's logs. Every function starts with `serve(name, handler)`, never `Deno.serve` | Always on |
| Metrics | `daily_metrics`: one row for each number each day (accounts, active people, items, reminders sent and missed, files, AI calls, sizes), written at 03:45 IST by `record_metrics()` | Always on |
| Health | `health_problems()`: one line for each thing to look at (a job that failed or didn't run, functions answering errors, reminders not sent, files not deleted, the free plan's limits). `health.yml` asks every hour, puts the metrics in its summary, and a failed run emails the owner | `SITE_URL` and the variables in `health.yml` |
| Product analytics | PostHog (`apps/mobile/src/lib/track.ts`), the events in 01_PRD.md section 10, only with the "Usage analytics" consent, under a made-up id | `EXPO_PUBLIC_POSTHOG_KEY` |

Sentry and PostHog projects are made in the EU region (the privacy policy says so). Before anything is
sent, `scrub()` takes out addresses, emails, phone and account numbers, tokens, quoted values and a
query's values; user, request, breadcrumbs and the phone's name are dropped. In the Sentry project also
turn on "Prevent storing of IP addresses", and set alerts: a new issue, and crash-free sessions under 99.5%.

`select * from public.health_problems();` and `select * from public.daily_metrics order by day desc, name;`
in the SQL editor show the same at any time.

## 7a. Admin panel

For the team only: health and daily numbers, users and sales, feedback, the waitlist, app releases, news on Home, service numbers, usual warranties, and a log of what was done. The website's `/admin` page (`apps/web/src/admin`), in English and Hindi, light and dark; not in the sitemap or any menu. Designs: `Designs/Admin - ...` (their prompts: `Designs/Admin panel prompts.md`).

- **The database is the gate** (`20261223100000_admin.sql`), not the page: every `admin_*` function checks that the caller has a row in `admins` and typed a code from their authenticator app in the last 12 hours. A taken-over email address is not enough, and removing the row shuts a person out at once.
- `admins` is written only in Supabase (SQL editor). The new admin adds the authenticator app straight after: until then, whoever holds the email address could add theirs.
- No function returns anybody's things, bills, family or list of accounts. Feedback is what people chose to send.
- Users and Sales (`20261226120000_admin_growth.sql`; `admin_users`, `admin_sales`) give totals for today, 7, 30 or 90 days, or all: who joined, used the app, came back and pays, shares of plans, versions and languages, purchases, and what the AI cost. Never a row for a person: the privacy policy promises that nobody is profiled. The team's own accounts are left out. Installs and ratings are in Play Console, buyers' names in Razorpay.
- Log-in: the account's own code by email, then the six digits. The first time, the page shows the QR code to set the authenticator app up. Nothing is kept in the browser: a reload asks again.
- A feedback picture is opened through `GET /feedback-screenshot` (03_API_DESIGN.md section 5.5), only when somebody presses the button.
- Changes go to `admin_activity`, which has no way to change or delete a row. It holds no words of a message and no address taken off the waitlist.
- A service number that changes is not shown in the app until it is checked again. The oldest version that works can't be newer than the newest one, or nobody could use the app.

## 8. Environments

| Environment | Supabase | Cloudflare | App |
| --- | --- | --- | --- |
| Local | Supabase CLI in Docker | Wrangler dev | Expo dev build |
| Staging | Second free Supabase project | Staging Worker and bucket | EAS internal builds, `staging` update channel |
| Production | Main project (Mumbai) | Production Worker and bucket | Play closed test, then production; `production` update channel |

The Supabase free plan allows 2 active projects, which covers staging and production.

## 9. Compliance (DPDP Act readiness)

- Notice before sign-up in English and Hindi; consent records with notice version.
- Purpose-limited processing: AI and email ingestion only with their own consents.
- Data principal rights: export in the app; delete in the app and on the web.
- Proof of the notice at sign-up: a `consents` row with purpose `account` and the notice version (19 Dec 2026).
- Breach plan (`docs/Breach plan.md`): who decides, how to tell users and the Data Protection Board, within the legal time limit.
- Grievance contact published on the website.
- Most DPDP Rules duties apply from 13 May 2027; Sambhal is built to them from the first release.

## 10. Decisions log

| Decision | Choice | Why |
| --- | --- | --- |
| Backend | Supabase | Managed Postgres with auth and RLS; free start; can self-host later |
| File storage | Cloudflare R2 | Supabase Free has 1 GB of files; R2 charges no egress |
| Web hosting | Cloudflare Workers | Vercel's free plan forbids commercial use |
| Email bills | Forwarding address | Gmail API access needs a yearly third-party security assessment |
| WhatsApp bills | Users message Sambhal's own WhatsApp Business number (Cloud API) | WhatsApp is where most Indian bills and order messages already arrive; user-started chats cost little or nothing; no access to the user's chats is needed |
| Sync | Custom (`server_seq` cursor + outbox) | Simple, free, fits the data model; PowerSync can replace it later |
| Purchases | Website only, through Razorpay (23 Dec 2026) | UPI AutoPay in rupees, and one payment path to build and test |
| Publisher | Individual account | No company for now; adds Google Play's 12-tester, 14-day test |
