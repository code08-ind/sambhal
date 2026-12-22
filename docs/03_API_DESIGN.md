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
| **Webhooks in** | RevenueCat, Cloudflare Email Worker, WhatsApp Cloud API | Subscription changes, forwarded bills |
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
| Google | Native Google sign-in on device, then `supabase.auth.signInWithIdToken({ provider: 'google' })` |
| Apple (iOS) | Native Apple sign-in, then `signInWithIdToken({ provider: 'apple' })` |
| Email code | `signInWithOtp({ email })`, then `verifyOtp({ email, token, type: 'email' })` |
| Phone code (FR-AUTH-7) | `signInWithOtp({ phone: '+91…' })`, then `verifyOtp({ phone, token, type: 'sms' })` |
| Add a way in | `updateUser({ email })` or `updateUser({ phone })`, then `verifyOtp` with `type: 'email_change'` or `'phone_change'` |

- Email code, as built: **Create account** calls `signInWithOtp` with `shouldCreateUser: true`; **Log in** uses `false`, so a mistyped email shows "no account with this email" instead of quietly making a new account. Codes are 6 digits and last 10 minutes; one email template (`supabase/templates/code.html`, English and Hindi) serves new and returning users. The app's language goes into the new user's metadata (`language`).
- Phone code, as built (21 Dec 2026): beside email, never instead of it. Only Indian mobile numbers (10 digits starting 6 to 9, shown with a fixed +91), which also keeps SMS fraud to other countries out. **Log in** uses `shouldCreateUser: false` as for email. The app and the website show Phone only when the auth server's `GET /auth/v1/settings` says `external.phone` is true, so it stays hidden until a hosted project has an SMS sender. Locally it is on, with made-up numbers in `supabase/config.jsonc` (`auth.sms.test_otp`) that get a fixed code and send nothing. Code in `apps/mobile/src/auth/phoneCode.ts` and `phoneSignIn.ts`.
- An account made with a phone has no email. Settings > Ways to sign in adds one (or adds a phone to an email account): the auth server sends a code to the new address or number and changes the account only when it is typed. The email template is `supabase/templates/email-change.html`. A database trigger then copies the confirmed email to `profiles.email`, which the monthly summary and email forwarding use; both ask for an email first when there is none. A number or email already on another account is refused (`phone_exists`, `email_exists`). The same page changes either: a new email needs the codes sent to the new and the current address (`double_confirm_changes`, which must stay on in the hosted projects too). The number can be taken off with `rpc('remove_sign_in_phone')` (`20261221110000_remove_phone.sql`), only while the account has a confirmed email, as the auth API can't remove one.
- To turn phone sign-in on in a hosted project: an SMS sender (Twilio Verify, or the Send SMS hook with an Indian provider such as MSG91), the sender and the SMS text registered on India's DLT platform (needed for any SMS to Indian numbers), `max_frequency` 60 seconds, a sensible "SMS sent per hour" limit, SMS fraud protection (CAPTCHA on the sign-in, or the provider's own), and India only at the provider.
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
- The device pulls on app open, on resume, every 60 seconds while in the foreground, and on a silent push "sync" hint.

### 4.3 As built (13 December 2026)

`supabase/functions/sync-push` and `sync-pull` check the token, the request and the schema version, then call the database functions `sync_push` and `sync_pull` (`supabase/migrations/20261213100200_sync.sql`) once per request. All merging happens there, under row-level security. Differences from 4.1 and 4.2:

- **Joining a vault.** Pull returns `joined_vaults`: vaults the caller joined (or rejoined) after `since`. For each, the device calls `GET /sync-pull?since=0&vault_id=<id>` until `has_more` is false, then carries on with its normal cursor. (Treating `since` as 0 inside one cursor can't be paged correctly.) The vault pull includes its members' profiles.
- **Rejection codes** in `rejected`: `invalid_request` (with `details.sqlstate`), `forbidden` (viewer, or not a member), `not_found` (deleting a row the server never had), `plan_required` (the free plan's 100 backed-up items, `details.limit`), `duplicate` (same file already in the vault, `details.document_id`), `conflict` (the row kept changing; try again).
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

`POST { "feedback_id", "mime_type", "bytes", "sha256" }` (a JPEG, PNG or WebP up to 5 MB) after the message is saved. Returns `{ "upload_url", "headers" }` for a `PUT`, as in 5.1. Only the writer of the message, and one picture for each. The key is on the `feedback` row; a trigger lists it for deletion when the message goes with its account.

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
| `vault_create` | `name` | Anyone in no family vault (beta; the Family plan at launch). Returns the vault id |
| `vault_rename` | `v`, `name` | Owner, admin |
| `vault_invite` | `v`, `as_role` | Owner, admin; 20 a day. Returns `{ id, code, role, expires_at }`; the code (`ABCDE-FGHJK`) is kept only as a hash |
| `vault_invite_role`, `vault_invite_cancel` | `invite` (and `as_role`) | Owner, admin, until it is used |
| `vault_invite_preview` | `code` | Anyone signed in. Who invited them, the vault, its members and item count |
| `vault_join` | `code` | Anyone signed in who is in no other family vault |
| `vault_member_update` | `v`, `member`, `new_role`, `reminders`, `helped` (each optional) | Owner, admin; everyone for their own `reminders` and to end being helped. `new_role = 'owner'` hands the vault over (owner only) |
| `helped_settings` | `v`, `member`, `new_language`, `new_mode` | The admin who helps that member |
| `vault_member_remove` | `v`, `member` | Owner, admin; never the owner |
| `vault_leave` | `v` | Everyone; an owner hands over first, unless alone |
| `item_move`, `renewal_move` | `item` or `renewal`, `to_vault` | Who can write to both vaults. A renewal linked to an item moves with it |

Reasons: `already_in_family`, `bad_name`, `bad_role`, `duplicate_file`, `forbidden`, `has_item`, `invite_expired`, `invite_not_found`, `invite_used`, `not_found`, `not_simple`, `owner_must_transfer`, `plan_required`, `too_many_invites`, `vault_full`.

`GET /sync-pull` also returns `removed_rows` (`[{ "table": "items", "id": "..." }]`): moved to a vault the caller isn't in; the device deletes its copy.

## 9. Account and privacy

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
  "inbound_address": "amit.k7x2@sambhal.yourdomain.com",
  "whatsapp": { "linked_number": "+91 98•••••210", "sambhal_number": "+91 80 0000 0000" },
  "min_app_version": "1.0.0"
}
```

## 10. Webhooks in

### 10.1 `POST /webhook-revenuecat`

- Auth: shared secret in the `Authorization` header, compared in constant time.
- Handles `INITIAL_PURCHASE`, `RENEWAL`, `PRODUCT_CHANGE`, `CANCELLATION`, `EXPIRATION`, `BILLING_ISSUE`.
- Updates `entitlements` and stores the event ID to ignore duplicates.
- A Family purchase creates the family vault if the user has none.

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

- `GET /message-settings`: `{ "email": { "available", "address" }, "whatsapp": { "available" }, "digest_on", "digest_language", "wa_on", "wa_kinds", "linked", "phone" }`. `available` is false until the server can send.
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
| `cron-health` | Hourly | Check database size, MAU and egress against upgrade triggers; alert by email |

## 12. Web dashboard routes (Next.js)

| Route | Data source |
| --- | --- |
| `/` | Static home page |
| `/privacy`, `/terms`, `/support`, `/delete-account` | Static pages, English and Hindi |
| `/app` (`/hi/app`) | One static page reading via supabase-js under RLS. What is open is in the address: `?item=<id>`, `?view=new`, `edit`, `claim` or `app` |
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

## 14. Extra-private things (built 21 December 2026)

A thing in someone's own vault can be locked on their phones, so that not even Sambhal can read it (Stitch Batch 8). Code: `apps/mobile/src/features/private`; server: `20261221120000_extra_private.sql` (02_DB_DESIGN.md 12.16).

**Keys.** Each account that turns it on has one random 256-bit key, made on a phone and kept in its Keychain or Keystore. The server keeps a copy locked with the recovery code (`private_key_save`, `private_key_get`): 24 Crockford base32 characters, 120 random bits, shown as six groups of four, made on the phone and never sent. HKDF-SHA-256 makes the locking key from the code and the account id; there is no slow key-stretching, because a 120-bit random code can't be guessed. Libraries: `@noble/ciphers`, `@noble/hashes`, `@noble/curves` (audited, pure JavaScript).

**Rows.** The private columns of a private thing and of everything that belongs to it (coverages, bills, service records, claims and their events, renewals) travel as JSON in `sealed`, encrypted with XChaCha20-Poly1305 and a random nonce, with the table and row id bound in, so the server can't move one to another row. The readable columns hold placeholders ("Extra private", or nothing); the server's guard puts them there whatever arrives, and refuses an unsealed row that belongs to a private thing, or words in the readable columns of a sealed row without a new sealed copy (`must_be_sealed`), so an older app or a phone that hasn't heard yet can't put words back. Kept readable, so reminders still come: what kind of thing it is, coverage kinds and dates, renewal kinds and due dates (not past renewals, which hold amounts), and the bills' kind, type and page count. The phone seals as it syncs (`rows.ts`, the engine's `codec`), and rewrites the change's base so the server's field-by-field merge takes `sealed`; a change to readable columns only (sold, a date) sends the sealed copy back untouched and leaves it out of the base, so it can't undo another phone's private edit. Items go first in every push.

**A phone that hadn't heard.** Its change is refused with `must_be_sealed` and, when the server has the row, `server_row` in the answer (sync_push). The phone keeps the change in the outbox, takes the server's copy in under its own changes (`keepToSeal` in the sync engine), and sends it again sealed once it has the key (a locked row's private change waits; `openLockedWith` keeps it on top when opening). Rows that reached the server readable before a phone with the key heard the thing was private are sealed after its next pull (`queueUnsealed`).

**Bills.** Encrypted on the phone before upload: each file with its own key from the account key and the file's fingerprint, so the same file always gives the same bytes and the phone can always work out what the server expects. The server's size and fingerprint are the encrypted file's (`e2e_encrypted`); they may change only when a bill becomes private or stops being so. Then the file is sent again under a new key. The old file stays (`files_retiring`) until the new one is uploaded, so the backup never lacks the bill, and is deleted as soon as it is (`file_upload_done`; cron-files within the hour), so a readable copy never outlives the locked one; its thumbnail and OCR text go at once (`retire_files`). The phone that does it has every bill: making private needs them on the phone, and turning it off first brings any that are only in the backup, or refuses.

**A new phone.** Either the recovery code, or another of the person's phones, by commit, then reveal (as in Bluetooth's numeric comparison; `key_request_new`, `key_requests_open`, `key_request_offer`, `key_request_reveal`, `key_request_answer`, `key_request_decline`, `key_request_get`). 1. The new phone sends only a commitment: a hash of its X25519 public key and a random value. 2. A phone with the key sends its own public key and random value (the offer; the first phone to offer is the only one that can answer). 3. The new phone reveals its key and value, and the other phone checks them against the commitment (a mismatch is turned down without asking). 4. Both phones show a six-digit number from all four; after the person says they match, the other phone sends the account key encrypted with a key from both phones' X25519 secret and all four values. Somebody in between, the server too, must commit to keys of its own before it sees the other side's random value, so it can't steer the two numbers to match: one chance in a million per try, with ten tries an hour. The new phone keeps the key only if it is the account's (`key_id`) and opens what it already has locked. Requests last 10 minutes. Signing out removes the key from the phone. Until a phone has the key, private things show as locked there. A server that answered the new phone itself with a key of its own, for an account with nothing private yet, is the case these checks can't catch: the person's other phone would then show that phone's things as locked.

**What it gives up.** Not in search (the phone's index skips them), AI reading and questions (both refuse), the web dashboard (left out), share links (refused, and stopped when a thing becomes private), and family vaults (refused). Server messages name it "Extra private thing" in the reader's language.

**Limits.** Two phones editing different fields of a private thing at once: the later sealed copy wins whole, as the server can't merge inside it. There is no way yet to make a new recovery code (one could be added: lock the same key with a new code).
