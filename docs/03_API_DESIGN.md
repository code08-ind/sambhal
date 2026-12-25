# Sambhal: API Design

| | |
| --- | --- |
| Version | 1.0 (draft) |
| Date | 5 December 2026 |
| Base URL (functions) | `https://<project>.supabase.co/functions/v1` |
| Base URL (data) | `https://<project>.supabase.co/rest/v1` (PostgREST, via supabase-js) |
| Auth | Supabase Auth JWT in `Authorization: Bearer <token>` |
| Related docs | 02_DB_DESIGN.md, 04_SYSTEM_DESIGN.md |

---

## 1. API surfaces

| Surface | Used by | Purpose |
| --- | --- | --- |
| **PostgREST** (supabase-js) | Web dashboard; app for simple reads | Direct table reads and writes, always under row-level security |
| **Edge Functions** (`/functions/v1/*`) | App, web, workers | Anything that needs server logic: sync, signed URLs, AI, invites, billing, export, deletion |
| **Webhooks in** | Razorpay, Cloudflare Email Worker, WhatsApp Cloud API | Subscription changes, forwarded bills |
| **Scheduled functions** | Supabase cron (`pg_cron` + `pg_net`) | Daily reminders, purge, usage resets |

The phone app writes through **sync** (section 4), never row by row, so offline edits and online edits follow one path.

## 2. Conventions

### 2.1 Requests

- JSON bodies, UTF-8. Field names in `snake_case`, matching the database.
- Dates as `YYYY-MM-DD`; timestamps as ISO 8601 UTC (`2026-12-05T09:30:00Z`).
- Money in paise as integers (`price_paise: 4599900`).
- Every request sends `X-App-Version` (for example `android/1.2.0+45`) and `Accept-Language` (`en` or `hi`).
- Writes that could be retried send `Idempotency-Key: <uuid>`. The server stores keys for 24 hours and returns the first response for repeats.

### 2.2 Versioning

- Edge Functions are versioned in the path: `/functions/v1/sync-push`. Breaking changes ship as a new function (`sync-push-v2`); the old one stays for at least 90 days.
- The server returns `426 Upgrade Required` with `min_version` when an app is too old to sync safely.

### 2.3 Errors

All errors use one shape:

```json
{
  "error": {
    "code": "quota_exceeded",
    "message": "You have used all 5 AI scans this month.",
    "message_hi": "इस महीने के सभी 5 AI स्कैन इस्तेमाल हो चुके हैं।",
    "details": { "metric": "ai_extract", "limit": 5, "resets_on": "2027-01-01" },
    "request_id": "req_01JF3..."
  }
}
```

| HTTP | `code` | Meaning |
| --- | --- | --- |
| 400 | `invalid_request` | Body failed validation; `details.fields` lists problems |
| 401 | `unauthenticated` | Missing or expired token |
| 403 | `forbidden` | Signed in but not allowed (not a vault member, viewer trying to write) |
| 403 | `consent_required` | Feature needs a consent the user has not given (`details.purpose`) |
| 402 | `plan_required` | Feature needs Plus or Family (`details.entitlement`) |
| 404 | `not_found` | Row does not exist or is not visible |
| 409 | `conflict` | Sync conflict or duplicate (see section 4) |
| 413 | `too_large` | File over 20 MB |
| 422 | `unprocessable` | Valid shape, impossible request (for example `ends_on` before `starts_on`) |
| 426 | `upgrade_required` | App version below the minimum |
| 429 | `rate_limited` / `quota_exceeded` | Too many requests (`details.retry_after`, in seconds), or a monthly plan limit reached |
| 500 | `internal` | Unexpected server error; safe to retry with the same idempotency key |
| 503 | `unavailable` | Upstream (AI, R2) down; retry with backoff |

Validation uses shared Zod schemas from `packages/shared`, so the app, web and functions reject the same inputs.

### 2.4 Rate limits

| Scope | Limit |
| --- | --- |
| Per user, the calls below together | 300 per minute |
| `sync-push` | 60 per minute (one sync sends up to 10 batches) |
| `sync-pull`, `files-download-url` | 300 per minute |
| `files-upload-url` (`POST`) | 120 per minute |
| `forwarded-file` | 60 per minute |
| `ai-extract` | 10 per minute, plus monthly quota |
| `ai-ask`, `ai-complaint-draft`, `service-centres-near` (`POST`) | 20 per minute, plus monthly quota |
| `whatsapp-link`, `message-settings` (`POST`) | 10 per minute |
| `vault-invite` | 20 per day |
| Feedback; consent choices | 50; 100 per day (a trigger on each table) |
| Rows in a vault | 10,000 of each kind; 3,000 bills |
| Auth (email code) | 5 codes per hour per email (Supabase setting) |

Built 22 December 2026 (`20261222122000_limits.sql`, `_shared/rate.ts`): `rate_take` counts a call in `rate_counts`, one row for each person and kind of call, and the function answers 429 `rate_limited` with `Retry-After` (seconds) before it does anything else. `files-upload-url` answers 200 `{ "outcome": "wait" }` instead, which the app takes as "next time", not as a failed backup. If the count itself fails, the call goes on. `files-complete` and `account-delete` are never refused. Calls made straight to the database (the web dashboard's reads, `rpc`) are not counted; the hosted project's own limits stand in front of those.

## 3. Authentication

| Method | Flow |
| --- | --- |
| Google, through our own address | Google's page with PKCE and a nonce, back to `https://sambhal.roznio.com/google` with a one-time code, on to `sambhal://google` or `/app`; `google-sign-in` changes the code for an ID token; then `signInWithIdToken({ provider: 'google', token, nonce })` |
| Google, when that isn't set up | `signInWithOAuth({ provider: 'google' })` with PKCE: Google's page in the phone's browser, back to `sambhal://google` (the website: `/app`) with a one-time code, then `exchangeCodeForSession` |
| Email code | `signInWithOtp({ email })`, then `verifyOtp({ email, token, type: 'email' })` |
| Phone code (FR-AUTH-7) | `signInWithOtp({ phone: '+91…' })`, then `verifyOtp({ phone, token, type: 'sms' })` |
| Google Play's reviewers | `review-sign-in` checks their fixed code, then `verifyOtp({ token_hash, type: 'email' })` |
| Add a way in | `updateUser({ email })` or `updateUser({ phone })`, then `verifyOtp` with `type: 'email_change'` or `'phone_change'` |

- Email code, as built: **Create account** calls `signInWithOtp` with `shouldCreateUser: true`; **Log in** uses `false`, so a mistyped email shows "no account with this email" instead of quietly making a new account. Codes are 6 digits and last 10 minutes; one email template (`supabase/templates/code.html`, English and Hindi) serves new and returning users. The app's language goes into the new user's metadata (`language`).
- Phone code, as built (21 Dec 2026): beside email, never instead of it. Only Indian mobile numbers (10 digits starting 6 to 9, shown with a fixed +91), which also keeps SMS fraud to other countries out. **Log in** uses `shouldCreateUser: false` as for email. The app and the website show Phone only when the auth server's `GET /auth/v1/settings` says `external.phone` is true, so it stays hidden until a hosted project has an SMS sender. Locally it is on, with made-up numbers in `supabase/config.jsonc` (`auth.sms.test_otp`) that get a fixed code and send nothing. Code in `apps/mobile/src/auth/phoneCode.ts` and `phoneSignIn.ts`.
- Google, as built (23 Dec 2026), app `src/auth/google.ts`, website `src/google.ts`: through the browser, not Google's Android library. That library's free version uses a Google service that is being retired, and needs a client for each signing key (ours and, later, Google Play's); this way needs one web client, the same for the app and the website, and no Google settings in the app. Shown only when `GET /auth/v1/settings` says `external.google` is true. A separate client makes the trip and keeps the PKCE secret; its session then goes to the app's own client. The auth server makes an account for an address it doesn't know, also from **Log in**, so the age and terms line shows there too, and a new account goes through the set-up screens. The same confirmed email joins the account that has it. Settings > Ways to sign in links a Google account of any address (`linkIdentity`) and removes it (`unlinkIdentity`) while there is an email and another way in.
- Google through our own address (24 Dec 2026): Google's page names the site it goes back to, which was `<project>.supabase.co`. When the function `google-sign-in` has `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `SITE_URL`, its GET says so and both clients take the new way; without them they take the old one. `/google` on the website (`apps/web/worker.ts`) is a redirect to one of three fixed places, chosen by the first word of `state`, and keeps nothing. The code is of use only with the PKCE secret, which never leaves the app or the tab; the clients check `state`; the auth server checks the token's nonce. The client in Google Cloud must be the one in Supabase's Google provider, with `https://sambhal.roznio.com/google` among its redirect addresses. Linking uses `linkIdentity` with the token. Google advises against having the browser receive the token itself, so the code is changed on the server.
- To turn Google sign-in on in a hosted project: a Google Cloud OAuth client of type "Web application" with the redirect address `https://<project>.supabase.co/auth/v1/callback`; its ID and secret in Supabase, Authentication, Sign In / Providers, Google; "Allow manual linking" on; and in URL Configuration the redirect addresses `sambhal://google`, `https://sambhal.roznio.com/app` and `https://sambhal.roznio.com/hi/app`.
- An account made with a phone has no email. Settings > Ways to sign in adds one (or adds a phone to an email account): the auth server sends a code to the new address or number and changes the account only when it is typed. The email template is `supabase/templates/email-change.html`. A database trigger then copies the confirmed email to `profiles.email`, which the monthly summary and email forwarding use; both ask for an email first when there is none. A number or email already on another account is refused (`phone_exists`, `email_exists`). The same page changes either: a new email needs the codes sent to the new and the current address (`double_confirm_changes`, which must stay on in the hosted projects too). The number can be taken off with `rpc('remove_sign_in_phone')` (`20261221110000_remove_phone.sql`), only while the account has a confirmed email, as the auth API can't remove one.
- **Create account sends no code to an address that has an account.** The app first asks `account_taken(address)` (`20261224200000_account_taken.sql`): `no` sends the code, `yes` shows the error with Log in beside it, `wait` means 30 questions in 10 minutes from one internet address. Without an answer nothing is sent. An address whose first code was never typed counts as new. Log in doesn't ask.
- **Google Play's reviewers** (26 Dec 2026) can't read an emailed code. For one address, `play-review@roznio.com` (`packages/shared/src/review.ts`), the app sends no email and shows no bot check, and gives the six digits to `review-sign-in`. That compares them with the setting `REVIEW_CODE` (empty: off) and answers with a one-time token for the auth server. 20 tries an hour, right or wrong (`review_take`). The account gets the Family plan (`entitlements.source = 'review'`), is left out of the admin panel's totals, and is made afresh when a reviewer has deleted it: the deleted one moves to another address and is erased after 30 days as usual. Everybody who uses the code shares the account, so keep nothing real in it. Only the app does this, not the website.
- Phone codes go out on **WhatsApp**, not SMS (decided 23 Dec 2026: cheaper, and no DLT registration). The auth server's "Send SMS" hook calls `auth-send-code`, which checks the signature (standardwebhooks.com), takes only Indian numbers, counts the code with `code_take` (one a minute and 5 a day for a number, 200 a day for everybody; `20261223210000_code_limits.sql`) and sends Meta's Authentication template. The number is `sms.phone`: while a number is being changed, `user.phone` is still the old one. Refusals are a 200 answer with `error.http_code`, 429 (limit) or 422 (not sent). WhatsApp may accept a code for a number that isn't on WhatsApp; the person then just doesn't get it.
- To turn it on in a hosted project: the migration and the function; an approved Authentication template with a "Copy code" button in `en` and `hi`; the settings `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_CODE_TEMPLATE`, `SEND_SMS_HOOK_SECRET`; the hook and the Phone provider on in Supabase (Authentication), and `max_frequency` 60 seconds.
- Access tokens last 1 hour; refresh tokens rotate and are stored in Keychain or Keystore through `expo-secure-store`.
- The web dashboard, as built (19 Dec 2026), signs in and reads in the browser, with no server of its own. The session is in `sessionStorage`: a reload keeps it, closing the tab ends it. Logging out there doesn't sign out the phone (`scope: 'local'`). The site's Content-Security-Policy allows connections only to itself and the Supabase project, and to the bill storage once `NEXT_PUBLIC_FILES_URL` is set (22 Dec 2026): bills can then be opened, added and put in a claim kit there, with the same signed addresses as the phone (section 5).
- Every Edge Function creates a Supabase client **with the caller's JWT**, so RLS applies. The service role is used only for server-only tables, after the function has checked access itself.

## 4. Sync API

### 4.1 `POST /sync-push`

Sends local changes. Up to 200 changes per call.

Request:

```json
{
  "device_id": "5b1c...",
  "schema_version": 3,
  "changes": [
    {
      "table": "items",
      "op": "upsert",
      "base_seq": 0,
      "row": {
        "id": "01939a2e-...",
        "vault_id": "a7f2...",
        "name": "LG washing machine",
        "brand": "LG",
        "purchase_date": "2026-11-28",
        "price_paise": 3299000,
        "source": "scan",
        "updated_at": "2026-12-05T09:30:00Z"
      }
    },
    { "table": "coverages", "op": "delete", "base_seq": 81233, "row": { "id": "...", "updated_at": "2026-12-05T09:31:00Z" } }
  ]
}
```

- `table` must be one of: `profiles`, `items`, `documents`, `coverages`, `renewals`, `service_events`, `claims`, `claim_events`.
- `op: "delete"` sets `deleted_at`; it never removes the row.
- `base_seq` is the `server_seq` the device last saw for this row (`0` for a new row).
- `base` (optional): the fields the device changed, with their values before the change, e.g. `{ "room": null }`. `row` still holds the whole row. Only these fields are saved; other people's changes to the rest stay.

Response `200`:

```json
{
  "applied": [ { "table": "items", "id": "01939a2e-...", "server_seq": 81240 } ],
  "conflicts": [
    { "table": "coverages", "id": "...", "resolution": "server_won", "server_row": { "...": "..." } }
  ],
  "rejected": [
    { "table": "items", "id": "...", "code": "forbidden", "message": "Viewer cannot edit this vault" }
  ]
}
```

Rules:

- Each change is applied on its own; one rejected change does not block the batch.
- Conflict when the stored `server_seq` is greater than `base_seq`. The later `updated_at` wins, per field when `base` is sent; a delete always wins over an edit.
- With `base`, an `applied` entry also has `server_row` (the merged row, which replaces the device's copy) and, if a later edit by someone else was kept, `lost` (the field names). If every change lost, it is a conflict as before.
- The device removes applied and rejected items from its outbox, applies `server_row` for conflicts it lost, and logs them locally for 7 days.
- Quotas are checked here (for example `items.cloud_limit` on the free plan). Over-limit inserts are rejected with `plan_required`; the item stays on the device and the app explains why it isn't backed up.

### 4.2 `GET /sync-pull?since=<seq>&limit=500`

Returns rows in all the caller's vaults with `server_seq > since`, ordered by `server_seq`.

```json
{
  "rows": {
    "items": [ { "id": "...", "server_seq": 81240, "...": "..." } ],
    "coverages": [],
    "vault_members": [],
    "vaults": []
  },
  "removed_vaults": ["c19e..."],
  "next_since": 81240,
  "has_more": false,
  "server_time": "2026-12-05T09:31:02Z"
}
```

- `removed_vaults` lists vaults the user has left or been removed from; the device deletes their local data.
- When a user joins a vault, the next pull includes that vault's full contents (the server treats `since` as 0 for that vault).
- The device pushes right after every local change, and pulls on app open, on resume, and as soon as the server says something changed (24 Dec 2026). The message goes over Supabase Realtime on a private channel for each person, `user:<id>`, event `changed`, sent by triggers on every synced table (`supabase/migrations/20261224180000_live_changes.sql`) to everyone who can see the change. It carries no data: the device then syncs as always. One message for each person and transaction.
- Behind that is a timer while in the foreground: every 60 seconds, or every 15 while the channel isn't joined. The website's dashboard listens and falls back in the same way (`apps/web/src/dash/live.ts`).
- Display choices (mode, language, theme, owned things) are taken over from the profile whenever this device has nothing of its own waiting. App lock and text size stay on each device; app lock is off for every account until it is turned on there, and signing out turns it off.

### 4.3 As built (13 December 2026)

`supabase/functions/sync-push` and `sync-pull` check the token, the request and the schema version, then call the database functions `sync_push` and `sync_pull` (`supabase/migrations/20261213100200_sync.sql`) once per request. All merging happens there, under row-level security. Differences from 4.1 and 4.2:

- **Joining a vault.** Pull returns `joined_vaults`: vaults the caller joined (or rejoined) after `since`. For each, the device calls `GET /sync-pull?since=0&vault_id=<id>` until `has_more` is false, then carries on with its normal cursor. (Treating `since` as 0 inside one cursor can't be paged correctly.) The vault pull includes its members' profiles.
- **Rejection codes** in `rejected`: `invalid_request` (with `details.sqlstate`), `forbidden` (viewer, or not a member), `not_found` (deleting a row the server never had), `plan_required` (the free plan's 5 backed-up items, `details.limit`), `duplicate` (same file already in the vault, `details.document_id`), `conflict` (the row kept changing; try again).
- **Commit order.** `touch_row` takes a transaction lock before giving out `server_seq`, so sequence numbers follow commit order and a pulling device can't skip a row that commits late. It serialises synced writes; revisit if write volume grows.
- **Not yet:** `Idempotency-Key` (a repeated push is safe anyway: it re-applies or reports a conflict), `X-App-Version` checks (only `schema_version` is checked), and updating `devices.last_pull_seq`.

Tests: `supabase/tests/sync.test.sql` (merge rules) and `supabase/functions/tests/sync_test.ts` (HTTP). Run with `pnpm db:start`, `pnpm functions:serve`, then `pnpm db:test` and `pnpm functions:test`.

## 5. Files

Built 20 December 2026 (`supabase/functions/files-*`, `_shared/storage.ts`, `20261220120000_file_backup.sql`). Off until the four `R2_*` secrets exist: `GET /files-upload-url` then answers `{ "available": false }` and the app doesn't mention file backup.

### 5.1 `GET` and `POST /files-upload-url`

`GET` returns `{ "available": true, "used": 222298112, "limit": 1073741824 }`: the storage of the vaults the caller owns.

`POST { "document_id": "d41f..." }`. The document's row must have synced first; type, size and SHA-256 come from it, never from the request. Response:

```json
{
  "outcome": "ok",
  "upload_url": "https://<account>.r2.cloudflarestorage.com/sambhal-docs/v/a7f2.../d/d41f....pdf?X-Amz-...",
  "method": "PUT",
  "headers": { "Content-Type": "application/pdf", "x-amz-checksum-sha256": "..." },
  "expires_at": "2026-12-05T09:41:00Z",
  "file_key": "v/a7f2.../d/d41f....pdf"
}
```

Type, length and fingerprint are part of the signature, so the address takes that one file only. Other outcomes (also `200`): `uploaded` (nothing to do), `storage_full` (with `used`, `limit` and `mine`: is it the caller's own storage), `wait` (the old file under this key is still being deleted). `404` when the caller can't write to the vault.

Storage: Free 1 GB, Plus 5 GB, Family 20 GB, counted for the vault's owner. Deleted bills don't count, but files still in their 30 days may take at most as much again.

### 5.2 `POST /files-complete`

`POST { "document_id": "d41f..." }`. The server asks the storage whether the object is there with the right size and checksum, and only then sets `upload_state = 'uploaded'`, which other phones hear in their next pull. Returns `{ "uploaded": true | false }`.

### 5.3 `POST /files-download-url`

`POST { "document_ids": ["d41f...", "..."] }` (1 to 50). Returns `{ "files": [{ "document_id", "url", "bytes", "sha256" }], "expires_at" }`: addresses that work for 10 minutes, for the bills the caller may see. The phone checks the fingerprint of what it gets.

### 5.4 `POST /cron-files`

Every hour, with the cron secret (section 11): deletes the files in `files_to_delete` (purged bills, deleted accounts, uploads given up for a day). A key a living document uses is never deleted.

### 5.5 `POST /feedback-screenshot` (22 December 2026)

`POST { "feedback_id", "mime_type", "bytes", "sha256" }` (a JPEG, PNG or WebP up to 5 MB) after the message is saved. Returns `{ "upload_url", "headers" }` for a `PUT`, as in 5.1. Only the writer of the message, one picture for each, and five a day (429). The key is on the `feedback` row; a trigger lists it for deletion when the message goes with its account.

`GET ?id=<feedback_id>`, for the admin panel (04_SYSTEM_DESIGN.md section 7a): `{ "url" }`, an address that shows the picture for 10 minutes. 403 for anybody who isn't on the team with a fresh code, the writer included.

Without a sign-in (23 Dec 2026, the website's form): `rpc('send_feedback')` answers with the message's id, which nobody else knows, and that is the right to add its one picture, within 15 minutes. At most 20 such pictures a day from everybody together. `verify_jwt` is off for this function; for signed-in callers the database checks the token.

Not built: thumbnails and stored OCR text (the phone makes both itself).

## 6. AI

All AI endpoints require the `ai_processing` consent and check the monthly quota.

### 6.1 `GET` and `POST /ai-extract` (built 19 December 2026)

`GET` returns `{ "available": true, "used": 2, "limit": 5 }`; `available` is false until the server has `AI_API_KEY`, and the app then hides AI reading.

`POST` with the bill's file as the body (`Content-Type` its type, up to 10 MB) reads it. The file comes from the phone because nothing is in R2 yet; it goes straight to the AI and is not kept (`store: false`).

```json
{
  "outcome": "ok",
  "fields": {
    "store_name":    { "value": "Croma", "confidence": 0.97 },
    "store_gstin":   { "value": "27AAACI1234F1Z5", "confidence": 0.91 },
    "purchase_date": { "value": "2026-11-28", "confidence": 0.95 },
    "total_paise":   { "value": 3299000, "confidence": 0.93 },
    "items": [ { "name": "LG Washing Machine", "brand": "LG", "model": "FHM1408BDL",
                 "serial_no": null, "price_paise": 3299000, "confidence": 0.88 } ],
    "warranty": [ { "months": 24, "part_name": null, "confidence": 0.74 },
                  { "months": 120, "part_name": "Motor", "confidence": 0.69 } ]
  },
  "usage": { "used": 3, "limit": 5 }
}
```

Other outcomes, also `200`: `consent_off`, `quota`, `too_fast`, `failed` (not counted; the app offers "Try AI again"). What the AI says is checked field by field before it is returned (`_shared/ai.ts`). The app shows fields below 0.8 as "Please check", never overwrites what the user typed meanwhile, and saves nothing by itself.

### 6.2 `GET` and `POST /ai-ask` (built 20 December 2026)

`GET` returns `{ "available": true, "used": 2, "limit": 20 }`; `{ "available": false }` without an AI key.

```json
{ "item_id": "...", "question": "Is the motor covered if it stops working?", "document_ids": ["..."] }
```

Reads up to 5 of the item's backed-up documents (12 MB together; the likeliest to hold the terms first) and the `terms_text` of its coverages, under the caller's row-level security. The AI also gets the item's name, brand, model, purchase date and coverage dates, and nothing else.

```json
{
  "outcome": "ok",
  "job": "...",
  "answer": {
    "verdict": "covered",
    "text": "Yes. The motor has its own 10-year warranty, until 27 Nov 2036.",
    "quotes": [{ "text": "The motor is warranted for ...", "document_id": "...", "page": 1 }]
  },
  "usage": { "used": 3, "limit": 20 }
}
```

`verdict` is `covered`, `not_covered`, `unclear` or `info` (a question that isn't about cover). An answer without a quote becomes `unclear` with `text: null`; a quote from typed terms (`document_id: null`) must be in them word for word. Other outcomes: `no_papers` (costs nothing), `consent_off`, `too_fast`, `quota`, `failed` (not counted). Neither question nor answer is stored. `rpc('ai_rate', { job, good })` keeps the thumbs.

### 6.3 `POST /ai-complaint-draft` (built 20 December 2026)

`GET` answers `{ available, used, limit, once }`. `once: true` means tries of the free plan, which don't come back next month; `GET /ai-extract` says the same.

```json
{ "claim_id": "...", "problem": "It stopped cooling on 28 Nov.", "wants": "repair", "tone": "firm", "language": "hi" }
```

`wants`: `repair`, `replacement` or `refund`. Only for a claim that was rejected. Returns `{ "outcome": "ok", "letter": { "subject", "paragraphs": [] }, "usage" }`: the middle of the letter. The phone adds the greeting, model, serial and complaint number, and the sender's name, none of which are sent to the AI. A letter with a blank to fill in, or with a number the claim doesn't have, is refused (`failed`, not counted). Counted together with the questions (`GET /ai-ask`). When this is off or fails, the app writes a plain letter itself.

## 7. Claims and sharing

### 7.1 `POST /claim-kit`

```json
{ "claim_id": "c71a...", "include": ["invoice", "warranty_card", "fault_photo"], "language": "en" }
```

Builds one PDF (cover page with item, serial, purchase date, coverage left, claim text; then the documents). Stores it at `v/{vault}/k/{claim}.pdf` and returns a signed URL plus a drafted message:

```json
{
  "kit_url": "https://...",
  "message": "Hello, I bought an LG washing machine (model FHM1408BDL, serial ...) from Croma on 28 Nov 2026. It is under warranty until 27 Nov 2028. ...",
  "service_centre": { "phone": "1800-...", "whatsapp": "+91...", "url": "https://..." }
}
```

The app can also build the kit offline with the same layout code (`packages/shared/pdf`) when the documents are on the device.

### 7.2 Share links (built 20 December 2026)

Postgres functions, like the family's (section 8.1); `supabase/migrations/20261220140000_share_links.sql`.

| Function | Arguments | Who |
| --- | --- | --- |
| `share_link_create` | `item`, `days` (1, 7 or 30), `price`, `service`, `serial` | Owner, admin, member; 20 a day. Returns `{ id, token, expires_at }`; the token is never shown again |
| `share_links_list` | | Links to the things the caller may change, with how often each was opened; ended ones for 30 days |
| `share_link_stop` | `link` | Its maker, or anyone who may change the thing |
| `shared_item` | `token` | Anyone, signed in or not. `null` when the link doesn't work, whatever the reason |

`shared_item` returns the name, category, model, shop, purchase date, warranties and (if chosen) price, serial number and service history. Never people, ids, notes, insurance, policy numbers, what a repair cost, or the bill.

The page is `/s/TOKEN` on the website (`apps/web/src/components/SharedItem.tsx`): one static page that asks `shared_item`. Not for search engines.

## 8. Family vaults

| Endpoint | Body | Effect |
| --- | --- | --- |
| `POST /vault-create` | `{ "name": "Sharma family" }` | Needs Family plan; creates a family vault with the caller as owner |
| `POST /vault-invite` | `{ "vault_id", "role": "member" }` | Returns `{ "invite_url", "qr_payload", "expires_at" }`; token stored only as a hash |
| `POST /vault-join` | `{ "token" }` | Adds the caller; fails if expired, used, or the vault has 6 members |
| `POST /vault-member-update` | `{ "vault_id", "user_id", "role"?, "gets_reminders"?, "managed_by"? }` | Owner or admin only; owner role can't be removed |
| `POST /vault-leave` | `{ "vault_id" }` | Removes the caller; owners must transfer ownership first |
| `POST /item-move` | `{ "item_id", "to_vault_id" }` | Moves an item and all its documents, coverages, claims and file keys between vaults the caller can write to |

Every membership change writes to `audit_log` and bumps `server_seq` so other members' devices pick it up.

### 8.1 As built (18 December 2026)

These are Postgres functions the app calls directly (`POST /rest/v1/rpc/<name>`), not Edge Functions: each is one transaction with its own checks, and nothing needs the service role. A refusal is error code `P0001` with a short reason as the message; the app has words for each (`family.error.*`).

| Function | Arguments | Who |
| --- | --- | --- |
| `vault_create` | `name` | Anyone in no family vault with the Family plan (else `family_plan`). Returns the vault id |
| `vault_rename` | `v`, `name` | Owner, admin |
| `vault_invite` | `v`, `as_role` | Owner, admin; 20 a day. Returns `{ id, code, role, expires_at }`; the code (`ABCDE-FGHJK`) is kept only as a hash |
| `vault_invite_role`, `vault_invite_cancel` | `invite` (and `as_role`) | Owner, admin, until it is used |
| `vault_invite_preview` | `code` | Anyone signed in. Who invited them, the vault, its members and item count |
| `vault_join` | `code` | Anyone signed in who is in no other family vault |
| `vault_member_update` | `v`, `member`, `new_role`, `reminders`, `helped` (each optional) | Owner, admin; everyone for their own `reminders` and to end being helped. `new_role = 'owner'` hands the vault over (owner only) |
| `helped_settings` | `v`, `member`, `new_language`, `new_mode` | The admin who helps that member |
| `helper_phone_set` | `v`, `member`, `number` (`+91` and 10 digits; null removes it) | The admin who helps that member. Only the two of them can read it, from the table `helper_phones` (02_DB_DESIGN.md 12.18) |
| `vault_member_remove` | `v`, `member` | Owner, admin; never the owner |
| `vault_leave` | `v` | Everyone; an owner hands over first, unless alone |
| `item_move`, `renewal_move` | `item` or `renewal`, `to_vault` | Who can write to both vaults. A renewal linked to an item moves with it |

Reasons: `already_in_family`, `bad_name`, `bad_role`, `duplicate_file`, `forbidden`, `has_item`, `invite_expired`, `invite_not_found`, `invite_used`, `not_found`, `not_simple`, `owner_must_transfer`, `plan_required`, `too_many_invites`, `vault_full`.

`GET /sync-pull` also returns `removed_rows` (`[{ "table": "items", "id": "..." }]`): moved to a vault the caller isn't in; the device deletes its copy.

## 9. Account and privacy

> As built, three of these are not server functions. Consents are rows the app and website add to `consents`; the export is made on the phone or in the browser; and what `GET /me` was for comes with sync and `message-settings`.

| Endpoint | Purpose |
| --- | --- |
| `POST /consent` `{ "purpose", "granted", "notice_version" }` | Records a consent change (append-only) |
| `POST /account-export` | Builds a ZIP of all the user's data as CSV and JSON plus every file; emails a download link valid for 7 days |
| `POST /account-delete` `{ "confirm": "DELETE" }` | Schedules deletion: signs out all devices, removes the user from family vaults, erases personal data within 30 days |
| `register_device`, `forget_device` (database functions) | Saves this phone's push token and how far it has synced; removes it on sign-out |
| `GET /me` | Profile, plan, entitlements, usage counters and consents in one call, for app start-up |

`GET /me` response:

```json
{
  "profile": { "id": "...", "display_name": "Amit", "language": "hi", "ui_mode": "standard" },
  "plan": { "code": "family", "period": "year", "expires_at": "2027-12-05T00:00:00Z" },
  "entitlements": { "items.cloud_limit": null, "ai.extract.monthly": 300, "voice.add": true },
  "usage": { "ai_extract": 12, "inbound": 4, "storage_bytes": 183500800 },
  "consents": { "ai_processing": true, "email_ingest": true, "analytics": false },
  "inbound_address": "amit.k7x2@roznio.com",
  "whatsapp": { "linked_number": "+91 98•••••210", "sambhal_number": "+91 80 0000 0000" },
  "min_app_version": "1.0.0"
}
```

## 10. Webhooks in

### 10.1 Paid plans: `GET`/`POST /subscription` and `POST /webhook-razorpay`

Built 23 December 2026 (`_shared/razorpay.ts`). Off until `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set; the webhook also needs `RAZORPAY_WEBHOOK_SECRET`.

- `GET /subscription` (signed in): `{ "plan", "from_family", "period", "paid_until", "amount_paise", "renews", "payment_failed", "next", "available", "test", "has_receipts", "offers" }`. `next` is what was bought ahead (`plan`, `period`, `starts`, `until`, `renews`). Each offer: `plan`, `period`, `starts` (null: at once), `auto`, `credit_paise`, `pay_paise`. The app and the website both use it.
- `POST { "action": "start", "plan": "plus"|"family", "period": "month"|"year", "once": true|false }`: `{ "outcome": "ok", "id", "key_id" }` for Razorpay's window, or `already` when it isn't one of the offers. `id` is a subscription (`sub_`, renews by itself: cards and UPI) or, with `once`, an order (`order_`, paid once: also net banking and wallets). The price is the server's; the caller can't send one.
- `POST { "action": "confirm", "id", "payment_id", "signature" }`: checks the signature, that the purchase is the caller's, and asks Razorpay.
- `POST { "action": "cancel" }`: no more charges; the plan stays until the end of the time paid for.
- `POST { "action": "receipts" }`: `{ "receipts": [...] }`, the caller's payments, newest first, read from Razorpay each time (`payment_id`, `paid_at`, `plan`, `period`, `amount_paise`, `credit_paise`, `refunded_paise`, `from`, `until`). The last 10 purchases, and 24 payments of each. The website makes the PDF from them (`receiptPaper` in `packages/shared`).
- `POST /webhook-razorpay`: `X-Razorpay-Signature` is HMAC-SHA256 of the body. Events: every `subscription.*`, `order.paid`, `payment.captured` and `refund.processed`. What the notice says is not used: Razorpay is asked for the subscription, so notices that are late, repeated or out of order do no harm. A problem answers 500 and Razorpay sends it again.
- While `RAZORPAY_TEST_EMAILS` has anybody in it, only they can buy, with live keys too. With live keys, emptying it sells to everybody; with test keys nobody else ever can, because anybody can pay with a test card.
- Only a charge that went through (`paid_count` went up) moves the end date. A failed renewal leaves the plan on for four days, while Razorpay tries again.
- Moving between plans (25 December 2026, `offers` in `_shared/razorpay.ts`). Plus to Family starts at once and is paid once: whole days left on Plus are taken off (`credit_paise`), and Plus ends when Family is paid. Razorpay can't change a UPI subscription or make its first charge smaller, so renewing by itself is turned on afterwards. Every other move (a smaller plan, another period, extending) starts when the time already paid for ends (`starts_at`). Nothing bought before may charge again (`settle`). `plans_due` (every 5 minutes) starts what was bought ahead.
- An order that is refunded in full ends its plan at once; a partial refund changes nothing.
- Everyone in a family vault has Plus while its owner pays for Family (`current_plan`).
- Deleting an account stops its renewals first; if Razorpay can't be reached, nothing is deleted and the person is asked to try again.

### 10.2 `POST /webhook-inbound` (from the Cloudflare Email Worker; FR-CAP-6)

Built 18 December 2026: `workers/email-inbound` and `supabase/functions/webhook-inbound`. Off (404) until `INBOUND_DOMAIN`, `INBOUND_SECRET` and `INBOUND_FILES_URL` are set; the app hides email forwarding until then.

The Worker first checks that the sender is real: the first `Authentication-Results` header must be Cloudflare's, with DMARC passed (or, for a domain without DMARC, SPF passed for the From domain). It keeps PDFs and photos (at most 5, logos left out) in R2, then calls the webhook, signed with HMAC-SHA256 over `<timestamp>.<body>` (`X-Sambhal-Signature` in hex, `X-Sambhal-Timestamp` in seconds; older than 5 minutes is refused).

```json
{
  "to": "amitk.7x2q9b@bills.example.com",
  "from": "amit@gmail.com",
  "message_id": "<CA+...@mail.gmail.com>",
  "title": "Your Croma order is delivered",
  "body": "...",
  "received_at": "2026-12-05T09:10:00Z",
  "files": [ { "file_key": "inbound/<uuid>/0.pdf", "file_name": "invoice.pdf", "mime_type": "application/pdf" } ]
}
```

Answer: `{ "outcome": "saved" }`, or `repeat`, `refused`, `consent_off`, `quota`, `empty` (02_DB_DESIGN.md 12.6). Unless it is `saved`, the Worker deletes the files; except for `repeat`, it also refuses the email with the reason, so the user gets a "not delivered" mail. If the webhook fails, the Worker fails too and the sender's mail server tries again. A push "New bill from Croma. Review?" waits for server push.

`GET <worker>/files/<file_key>`, signed the same way over `GET <path>`, gives a kept file to `forwarded-file`.

The app makes or replaces the address with the database function `forwarding_address(fresh)`; `GET /whatsapp-link` also returns `"email": { "available": true, "address": "..." }`.

### 10.3 `GET` and `POST /webhook-whatsapp` (from Meta's WhatsApp Cloud API; FR-CAP-10)

- `GET`: Meta's subscription check (`hub.mode`, `hub.verify_token`, `hub.challenge`); answers the challenge when the token matches.
- `POST`: checked with `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with the Meta app secret, compared in constant time). No Supabase token (`verify_jwt` is off for this function). Records the messages, answers 200, and replies in the background. Answers 500 only if the database failed, so Meta sends them again; message IDs (`wamid`) make repeats harmless.
- People are recognised by `from_user_id` (always sent). `from`, the phone number, is missing for people with a WhatsApp username; the reply then uses `recipient` instead of `to`.
- `LINK <code>` links the sender to the account that made the code and replies with the account's masked email, so a link to the wrong account is noticed. `UNLINK` unlinks.
- From a linked sender with consent and quota left: each photo, PDF or order message becomes one row in `forwarded_bills`, to review in the app. The file isn't downloaded yet (see 10.5). Reply: "Got it: invoice_4471.pdf. Open Sambhal to review and save it."
- Not linked, consent off, quota used, or an unsupported type (voice, video, sticker): a short reply saying why and what to do; nothing is stored. Replies are in the account's language; unknown senders get English and Hindi. Reactions, system notes and group messages are ignored.
- The push "New bill from WhatsApp. Review?" comes with server push (needs the Expo account); until then the chat reply and the card on Home tell the user.
- Settings: `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_NUMBER` (`supabase/functions/.env.example`). With any missing, the webhook answers 404 and the app hides WhatsApp.

### 10.4 `GET` and `POST /whatsapp-link` (app, signed in)

- `GET` returns `{ "available": true, "number": "918000000000", "linked": true, "phone": "919876543210", "linked_at": "...", "used": 4, "limit": 10 }` (`phone` can be null; `limit` null means no limit).
- `POST` returns `{ "code": "K7X2Q9", "expires_at": "...", "open_url": "https://wa.me/918000000000?text=LINK%20K7X2Q9" }`; the code lasts 15 minutes. The app opens `open_url`; the user taps Send.
- Unlinking is a delete on `whatsapp_links` (RLS: own row). One WhatsApp per account and one account per WhatsApp; linking one already used elsewhere asks to send UNLINK first.

### 10.5 `GET /forwarded-file?id=` (app, signed in)

Streams the file of one of the caller's forwarded bills (RLS decides). Once the `R2_*` settings exist, `webhook-whatsapp` keeps the file on arrival in the `sambhal-inbound` bucket, beside the emailed ones (`file_key`; 22 December 2026), and it comes from there. Without a key it comes straight from WhatsApp, which keeps received files for 7 days; then 404, and the app asks to send the bill again. Files over 20 MB: 413.

### 10.6 Messages outside the app (built 20 December 2026)

- `GET /message-settings`: `{ "email": { "available", "address" }, "whatsapp": { "available", "paid_only", "left" }, "digest_on", "digest_language", "wa_on", "wa_kinds", "linked", "phone" }`. `available` is false until the server can send.
- `rpc('message_prefs_set', { change })`: any of `digest_on`, `digest_language` (`en`, `hi`), `wa_on` (needs a linked number), `wa_kinds` (`warranty`, `return_window`, `renewal`; at least one).
- `POST /message-settings` `{ "sample": true }`: the caller's own summary, now, to their own address. Once in 10 minutes (`outcome`: `sent`, `wait`, `failed`).
- `POST /email-stop?t=TOKEN`: the Unsubscribe button of mail apps, no log-in. The link in the email goes to the website's `/stop-emails#TOKEN`, which asks first and calls `rpc('digest_stop')`.
- `webhook-whatsapp`: the "Stop reminders" button, or the word STOP, turns WhatsApp reminders off and leaves bill forwarding on.

### 10.7 `GET` and `POST /service-centres-near` (built 20 December 2026)

`GET` returns `{ "available": false }` without `GOOGLE_MAPS_KEY`. `POST { "brand", "language", "lat", "lng" }` (rounded by the phone) or `{ "brand", "language", "place" }` returns `{ "outcome": "ok", "centres": [{ "id", "name", "address", "phone", "lat", "lng", "open_now", "closes_at", "opens_at", "maps_url", "credits" }] }`, or `quota` or `failed`. Nothing is stored but the count (`usage_counters`, metric `places`).

## 11. Scheduled jobs

| Job | Schedule (IST) | Work |
| --- | --- | --- |
| `cron-reminders` | Every 15 minutes | Built 19 Dec 2026: pushes reminders to phones that haven't synced them, and "new bill to review" (02_DB_DESIGN.md 12.10). In batches, each written down before the next, for 40 seconds at most; the rest goes with a later run. There is no separate planning job |
| `cron-purge` | Daily 03:30 | Built 18 Dec 2026 as the database function `purge()`, run by `pg_cron` (02_DB_DESIGN.md 12.8): erases deleted accounts, blanks rows deleted over 30 days ago, deletes old reminders, forwarded bills and messages |
| `cron-usage-reset` | 1st of month 00:05 | Start new monthly usage counters |
| `cron-feedback` | Every 5 minutes | Built 23 Dec 2026: emails the team new feedback from the app and the website, all that waits in one email. Off (404) until `FEEDBACK_EMAIL`, `EMAIL_API_KEY`, `EMAIL_FROM` and `SITE_URL` are set; messages wait until then. The team's address is only in that setting and must never be shown to users: no Reply-To is set, and the email says not to answer from that mailbox |
| `cron-feedback`, copies | The same run | Built 25 Dec 2026: emails the writer their ticket number. Their own words go only to a signed-in writer's confirmed address; any other address gets the number alone, so nobody can use the form to send text to strangers |
| `cron-health` | Hourly | Check database size, MAU and egress against upgrade triggers; alert by email |

## 12. Web dashboard routes (Next.js)

| Route | Data source |
| --- | --- |
| `/` | Static home page |
| `/privacy`, `/terms`, `/support`, `/delete-account` | Static pages, English and Hindi |
| `/app` (`/hi/app`) | One static page reading via supabase-js under RLS. What is open is in the address: `?item=<id>`, `?view=new`, `edit`, `claim`, `calendar`, `family`, `settings` or `app` |
| Family on the web | The app's functions: `vault_member_update`, `vault_invite`, `vault_invite_cancel` |
| `/feedback` (`/hi/feedback`) | `rpc('send_feedback')`, no account needed |
| Saving an item | `rpc('sync_push')`, the function the phones' sync uses, so roles, the free limit and edits from two devices follow the same rules. An edit sends only the fields that changed, without `updated_at` (the server's clock decides) |
| Bill files | `/files-download-url` and `/files-upload-url`, once `NEXT_PUBLIC_FILES_URL` and R2 are set |
| `/s/TOKEN` (`/hi/s/TOKEN`) | One static page reading `rpc('shared_item')` without an account (section 7.2) |

## 13. Security checklist for every function

Checked for all ten on 19 December 2026 (Project Notes, "Security and DPDP check"). Go through it again for every new one.

- [x] Verify the JWT; reject anonymous calls except webhooks and `/s/[token]`. A function that then works with full access asks the auth server about the token (`auth.getUser()`), not only the gateway
- [x] Validate input with the shared Zod schema
- [x] Check vault access with `can_read` / `can_write` before using the service role
- [x] Check consent and plan entitlements
- [x] Apply rate limits (section 2.4): `tooMany` for a function a person calls, with its number in `rate_take`. Repeats are ignored for webhooks; there are no idempotency keys
- [x] Give every call to another service a time limit (`AbortSignal.timeout`)
- [x] Never log document content, OCR text, names, phone numbers or emails
- [x] Return the standard error shape with a `request_id`

## 14. Extra-private things (built 21 December 2026, reviewed 22 December)

A thing in someone's own vault can be locked on their phones, so that not even Sambhal can read it (Stitch Batch 8). Code: `apps/mobile/src/features/private`; server: `20261221120000_extra_private.sql` and `20261222150000_extra_private_review.sql` (02_DB_DESIGN.md 12.16). The aim is that Sambhal's own server, even a dishonest one, can't read these things; it can always withhold or delete them.

**Keys.** Each account that turns it on has one random 256-bit key, made on a phone and kept in its Keychain or Keystore. The server keeps a copy locked with the recovery code (`private_key_save`, `private_key_get`): 24 Crockford base32 characters, 120 random bits, shown as six groups of four, made on the phone and never sent. HKDF-SHA-256 makes the locking key from the code and the account id; there is no slow key-stretching, because a 120-bit random code can't be guessed. Libraries: `@noble/ciphers`, `@noble/hashes`, `@noble/curves` (audited, pure JavaScript).

**Rows.** The private columns of a private thing and of everything that belongs to it (coverages, bills, service records, claims and their events, renewals) travel as JSON in `sealed`, encrypted with XChaCha20-Poly1305 and a random nonce, with the table and row id bound in, so the server can't move one to another row. Beside the words, the JSON holds under `$` the ids the row belongs to (item, renewal or claim), checked on opening, and a count `n` that only grows: a copy older than one this phone has seen isn't taken (`seal_n`). Copies sealed before this have no `$`; they still open, until the phone has seen a counted one of that row. The readable columns hold placeholders ("Extra private", or nothing); the server's guard puts them there whatever arrives, and refuses an unsealed row that belongs to a private thing, or words in the readable columns of a sealed row without a new sealed copy (`must_be_sealed`), so an older app or a phone that hasn't heard yet can't put words back. Kept readable, partly so reminders still come: what kind of thing it is, whether it is sold, given away or archived and when, coverage kinds and dates, renewal kinds, due dates and repeats (not past renewals, which hold amounts), how many bills, repairs and claims there are, service dates, claim states and dates, and the bills' kind, type, page count and encrypted size. The phone seals as it syncs (`rows.ts`, the engine's `codec`), and rewrites the change's base so the server's field-by-field merge takes `sealed`; a change to readable columns only (sold, a date) sends the sealed copy back untouched and leaves it out of the base, so it can't undo another phone's private edit. Items go first in every push.

**A phone that hadn't heard.** Its change is refused with `must_be_sealed` and, when the server has the row, `server_row` in the answer (sync_push). The phone keeps the change in the outbox, takes the server's copy in under its own changes (`keepToSeal` in the sync engine), and sends it again sealed once it has the key (a locked row's private change waits; `openLockedWith` keeps it on top when opening). Rows that reached the server readable before a phone with the key heard the thing was private are sealed after its next pull (`queueUnsealed`).

**Two phones at once.** A change of `sealed` made from an older sealed copy is refused with `stale_sealed` and the server's row. The phone opens that row, merges it with its own change field by field against the base, as the server does for other rows, and sends the result again.

**The server isn't believed when it says a thing is no longer private.** Each phone marks what was private (`kept_private`, never sent). If the server's row comes without `sealed` and nobody turned it off on this phone, the phone keeps its own words, holds back the thing's rows and files (`off_seq`), and asks "Did you turn off extra private for X on your other phone?" (`OffHost`). Yes takes the server's rows; No seals it again, which needs the key. So each of the person's other phones asks once after a real turning off. The same mark stops a bill from being uploaded readable, on a phone without the key too. Rows sealed late on another phone are sent readable after turning off only when their sealed copy itself names the thing (`queueReadable`).

**Locked here.** A phone without the key can't change locked rows: `saveRow` refuses, the screens show "Locked on this phone" with a way to open it (`LockGate`), and "Mark renewed" on a notification leads there too. Taking a renewal off a private thing makes it and its papers readable, so the form asks first.

**Bills.** Encrypted on the phone before upload: each file with its own key from the account key and the file's fingerprint, so the same file always gives the same bytes and the phone can always work out what the server expects. The server's size and fingerprint are the encrypted file's (`e2e_encrypted`); they may change only when a bill becomes private or stops being so. Then the file is sent again under a new key. The old file stays (`files_retiring`) until the new one is uploaded, so the backup never lacks the bill, and is deleted as soon as it is (`file_upload_done`; cron-files within the hour), so a readable copy never outlives the locked one; its thumbnail and OCR text go at once (`retire_files`). These files, and fetching bills that still have to be locked, don't wait for Wi-Fi; until it is done the thing says "1 bill isn't locked yet". A bill from the backup that won't open is said once and not fetched again until the app restarts. The phone that does it has every bill: making private needs them on the phone, and turning it off first brings any that are only in the backup, or refuses.

**A new phone.** Either the recovery code, or another of the person's phones, by commit, then reveal (as in Bluetooth's numeric comparison; `key_request_new`, `key_requests_open`, `key_request_offer`, `key_request_reveal`, `key_request_answer`, `key_request_decline`, `key_request_get`).

1. The new phone sends only a commitment: a hash of its X25519 public key and a random value.
2. A phone with the key asks "Are you setting up a new phone right now?". Only after a yes does it send its own public key and random value (the offer; the first phone to offer is the only one that can answer).
3. The new phone reveals its key and value, and the other phone checks them against the commitment (a mismatch is turned down).
4. Both phones show a six-digit number from all four values. After the person says on the old phone that it matches, that phone sends the account key, encrypted with a key from both phones' X25519 secret and all four values.
5. The new phone keeps the key only after the person says there too that both phones show the number. "No" keeps nothing. The key must also be the account's (`key_id`) and open every row locked on that phone.

Somebody in between, the server too, must commit to keys of its own before it sees the other side's random value, so it can't steer the two numbers to match: each offer is one chance in a million. The phone, not the server, limits the tries: one live offer per tap, dropped after 10 minutes on the phone's own clock, and 5 an hour, kept across restarts. The yes on the new phone is what catches a server that answers with a key of its own on an account with nothing locked yet. Until a phone has the key, private things show as locked there. Signing out removes the key from the phone.

**A new recovery code.** Settings, Privacy and consents, "Make a new recovery code", on a phone with the key: a fresh sign-in code (the server wants a sign-in from the last 10 minutes), then the same two code screens as the first time. `private_key_renew` replaces the copy with the same account key locked with the new code; the old copy works 7 more days, in case the new code gets lost at once. At most 5 a week. The account key itself is not replaced: whoever already opened the things with the old code still has the key, and the screen says so. Replacing it would mean sealing every row and file again, and is not built.

**What it gives up.** Not in search (the phone's index skips them), AI reading and questions (both refuse), the web dashboard (left out), share links (refused, and stopped when a thing becomes private), and family vaults (refused). A bill that came by email or WhatsApp also loses its forwarded original, sender and subject when its thing becomes private. Server messages name it "Extra private thing" in the reader's language.

**Limits.**

- A brand-new phone has seen no counts, so the server could show it an older sealed copy of a row; a phone that has seen a newer one refuses it.
- The server can leave rows out, or a whole thing, and no phone can tell that from a delete.
- After a thing is turned off and made private again elsewhere, a server that hides the second step from a phone keeps that phone treating it as readable.
- A forged locked row, which nothing opens, blocks getting the key from the other phone (step 5 says "wrong"). The recovery code still works.
- Copies in the database backups from before a thing was made private last until those backups expire (35 days).
- On the phone itself the words are in the app's database, protected by the phone's own encryption. Android backups are off (`allowBackup: false`). On an iPhone the database and bills are part of iCloud and computer backups: neither expo-sqlite nor expo-file-system has a setting to leave them out, so it would take native code. iCloud backups are readable to Apple unless Advanced Data Protection is on.
- The recovery code screen blocks screenshots and is blank in the list of open apps. The PDF of the code goes where the person shares it, unencrypted.
