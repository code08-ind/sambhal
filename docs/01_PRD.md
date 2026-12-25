# Sambhal: Product Requirements Document (PRD)

| | |
| --- | --- |
| Product | Sambhal: Bills, Warranty & Reminders |
| Version | 1.0 (draft) |
| Date | 5 December 2026 |
| Owner | Product owner (individual publisher) |
| Platforms | Android (first), iOS, web dashboard |
| Languages | English and Hindi |
| Related docs | 02_DB_DESIGN.md, 03_API_DESIGN.md, 04_SYSTEM_DESIGN.md, 05_TECH_STACK.md, 06_DESIGN_DOC.md |

---

## 1. Summary

Sambhal keeps every bill, warranty and household renewal in one place for Indian families. It reminds people before anything expires, and turns a warranty claim into a one-tap job.

The market already has many warranty trackers, so Sambhal competes on five things:

1. **Weekly use, not yearly.** Return windows, servicing, insurance, PUC and subscriptions, not only warranties.
2. **Almost no effort to add a bill.** Scan, share from any app, forward an email or a WhatsApp message, or type it in.
3. **The best claim experience.** Claim Mode builds the full claim kit when something breaks.
4. **Built for Indian families.** A shared family vault, English and Hindi, and Simple Mode for older users.
5. **Privacy as a feature.** Encrypted storage, no ads, no data selling, and AI only with consent.

## 2. Problem

- Paper bills fade, tear or get lost. Online bills are scattered across email and shopping apps.
- People forget warranty end dates, return windows and renewals until it is too late.
- When something breaks, finding the bill, serial number and service centre number takes time, and claims fail for lack of proof.
- Families share appliances and vehicles, but the paperwork usually sits with one person.

## 3. Goals and non-goals

### Goals (first 12 months)

| Goal | Measure | Target |
| --- | --- | --- |
| Fast first value | New users who add a bill in the first session | 60% |
| Habit | Day-30 retention | 25% |
| Depth | Items per active user | 8 or more |
| Revenue | Free-to-paid conversion | 2 to 4% |
| Quality | Play Store rating | 4.5 or higher |
| Reliability | Crash-free sessions | 99.5% or higher |

These targets are estimates for a utility app and should be revised after the beta.

### Non-goals

- Business invoicing, GST filing or bookkeeping.
- Paying bills or holding money.
- Reading users' Gmail directly (email comes in by forwarding).
- Ads of any kind.
- Languages other than English and Hindi before v1 is out.

## 4. Users and personas

| Persona | Age | Main jobs | Must work for them |
| --- | --- | --- | --- |
| Riya, young professional | 24 | Return windows on online orders, gadget warranties, subscriptions | Share-in from shopping apps and email in two taps; fast, modern UI |
| Amit, family manager | 38 | Appliance warranties, AMCs, car insurance, PUC, servicing for the home | Family vault, claim kit, renewal calendar |
| Sunita, parent | 62 | Find the fridge bill, call the service centre | Simple Mode: large text, Hindi, big buttons; family can help remotely |
| Kabir, student | 17 | Phone and laptop warranty | Free tier, quick scan |

Design rule: if Sunita can add a bill and find it again without help, the app is simple enough.

## 5. Glossary

| Term | Meaning |
| --- | --- |
| Item | A physical product or tracked thing (a fridge, a car, a phone) |
| Document | A file attached to an item: invoice, warranty card, manual, photo, policy |
| Coverage | A period of protection on an item: warranty, extended warranty, part warranty, return window, AMC, insurance |
| Renewal | A recurring duty not tied to one bill: PUC, insurance, servicing, subscription, ID document |
| Vault | A container of items. Every user has a personal vault; family vaults are shared |
| Claim kit | A PDF and message bundle ready to send to a brand or service centre |
| Simple Mode | A larger, calmer layout for every screen, for older or less confident users |

## 6. Tiers and pricing

| Plan | Monthly | Yearly |
| --- | --- | --- |
| Free | ₹0 | ₹0 |
| Plus | ₹149 | ₹1,199 |
| Family (up to 6 people) | ₹299 | ₹2,499 |

- No lifetime plan.
- Plans are bought and cancelled on the website, through Razorpay (UPI, cards); the app turns the plan on after log-in (decided 23 December 2026; it was RevenueCat with the app stores). The app sells nothing and doesn't point to the website, because Google Play wants its own payment for digital plans sold inside an app.
- No launch offer (decided 24 December 2026; it was Plus free for 6 months for the first 1,000 users).
- From the day plans are sold, making a family vault needs the Family plan, and the summary email needs Plus or Family; so do WhatsApp reminders after the 5 free ones. Families made before stay (`20261224220000_paid_rules.sql`).
- Razorpay's fee, and the GST on that fee, reduce net revenue. The seller isn't registered for GST, so none is charged (December 2026).

### Entitlements

| Entitlement key | Free | Plus | Family |
| --- | --- | --- | --- |
| `items.cloud_limit` | 5 items | Unlimited | Unlimited |
| `storage.bytes` | Within 5 items | 5 GB | 20 GB shared |
| `renewals.limit` | 5 | Unlimited | Unlimited |
| `inbound.monthly` (forwarded bills, email and WhatsApp together) | 3 | Unlimited | Unlimited |
| `ai.extract.monthly` | 5 tries | Unlimited, fair use (300) | Unlimited, fair use (300, shared by the family) |
| `ai.qa` ("Is this covered?") | No | Yes | Yes |
| `ai.complaint_draft` | 5 tries | Yes | Yes |
| `voice.add` | 5 tries | Yes | Yes |
| `whatsapp.reminders` | 5 tries | Yes | Yes |
| `claim.kits` | 2, once | Unlimited | Unlimited |
| `private.items` | 1 | Unlimited | Unlimited |
| `insights.full` | Basic | Full | Full |
| `email.digest` | No | Yes | Yes |
| `family.owner` | Join 1 vault | Join 1 vault | Own 1 vault, up to 6 members |

The Free plan was made smaller on 25 December 2026, with tries of what is paid for. A try is given once, not every month. "Is this covered?" stays with the paid plans. When the tries are used up, the Free plan keeps what the phone reads by itself, and a simple letter. Things already over a limit stay. The server counts AI and WhatsApp (`20261226100000_free_plan_tries.sql`); the app counts voice, claim kits, renewals and extra-private things from the person's own synced data (`features/plans/tries.ts`). Until payment opens nobody has a paid plan, so AI is off for everyone.

Fair-use numbers are starting values, set in server configuration so they can change without an app release.

## 7. Release plan

| Release | Timing (estimate) | Scope |
| --- | --- | --- |
| MVP | Weeks 1 to 8 | Capture, items, coverages, return windows, renewals, local reminders, Claim Mode, search, export, app lock, offline sync, Simple Mode, English and Hindi, free tier only |
| Closed beta | Weeks 9 to 12 | Android testers (at least 12 opted in for 14 days in a row, as Google Play requires for new personal accounts), email forwarding, WhatsApp forwarding, family vault, AI extraction behind a feature flag, Next.js home page |
| v1 public launch | Months 4 to 6 | Play Store then App Store, Plus and Family plans, voice add, web dashboard (view, add, download) |
| v2 | Months 7 to 12 | AI coverage questions and complaint drafting, monthly email digest, WhatsApp reminders (paid), service centre directory, optional end-to-end encrypted items |

## 8. Functional requirements

Priority: **P0** = MVP, **P1** = beta or v1, **P2** = v2.

### 8.1 Accounts and onboarding

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-AUTH-1 | Sign in with a phone number, Google or an email one-time code (no Apple sign-in: decided 23 Dec 2026) | P0 |
| FR-AUTH-2 | Choose language (English or Hindi) on the first screen; change it later in Settings | P0 |
| FR-AUTH-3 | Choose Standard or Simple Mode during onboarding; change it later | P0 |
| FR-AUTH-4 | Pick owned item types (fridge, AC, phone, car, bike) to pre-create reminder templates | P0 |
| FR-AUTH-5 | Ask for notification permission with an explanation; ask for camera only on first scan | P0 |
| FR-AUTH-6 | App lock with fingerprint or face, with auto-lock after inactivity (default 5 minutes) | P0 |
| FR-AUTH-7 | Phone number OTP sign-in | P2 (when SMS cost is covered) |

Acceptance: a new user goes from install to their first saved item in under 60 seconds without typing more than the item name.

### 8.2 Capture

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-CAP-1 | Document scanner with auto edge detection, multi-page, saved as one PDF | P0 |
| FR-CAP-2 | Import images and PDFs from the gallery and files | P0 |
| FR-CAP-3 | Share-in from any app (Android share target, iOS share extension) | P0 |
| FR-CAP-4 | On-device text reading fills the store, date, price, GSTIN, name, brand, model, serial number or IMEI and warranty where found; other things on the same bill can be saved too. Anything not sure says "Please check" | P0 |
| FR-CAP-5 | Manual entry with only the item name required | P0 |
| FR-CAP-6 | Personal forwarding address; forwarded bills become drafts to review | P1 |
| FR-CAP-7 | AI extraction: product, brand, model, serial, purchase date, price, GST, line items, printed warranty terms | P1 |
| FR-CAP-8 | Add by voice in English and Hindi | P1 |
| FR-CAP-9 | Duplicate detection by file hash, and by store, date and amount | P1 |
| FR-CAP-10 | Forward bills on WhatsApp: the user links their WhatsApp number once, then sends or forwards a bill photo, PDF or order message to Sambhal's WhatsApp number; each waits under Forwarded bills to review. Sambhal replies in the chat ("Got it: Croma bill. Review it in Sambhal") | P1 |

Acceptance:
- Scanned documents are stored as PDFs of about 200 to 400 KB per page.
- Fields the reader is unsure of are highlighted for review.
- No bill is saved without the user confirming it, except a manual entry.
- WhatsApp forwarding (FR-CAP-10, added 14 Dec 2026 at the user's request): linking is one tap ("Connect WhatsApp" opens a chat with Sambhal's number with a one-time code filled in; sending it links that number). Messages from numbers not linked to an account get a reply explaining how to link, and nothing is stored. Only photos, PDFs and text are read; voice notes, videos and stickers get a polite "Send a photo or PDF of the bill". Bills count towards `inbound.monthly`. Turning off the forwarding consent, or Unlink, stops it at once. Sending UNLINK in the chat also unlinks. Each photo or PDF is one bill to review. Short chat ("hi", "thanks") gets a short how-to and doesn't count. People are recognised by WhatsApp's own user id, not their phone number, because WhatsApp hides the number of people who use a username. Sambhal never messages first; it only replies within WhatsApp's 24-hour window (no template cost).
- Duplicates (FR-CAP-9): the exact same file is never stored twice in a vault; a bill whose store, date and amount match a saved one shows a warning but can be saved anyway.

### 8.3 Items and coverages

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-ITEM-1 | Create, edit, archive and delete items, with category, room, brand, model, serial, price, store, purchase date and photo | P0 |
| FR-ITEM-2 | Multiple coverages per item, including part coverage (for example 10 years on a compressor) | P0 |
| FR-ITEM-3 | Return window coverage with days from the purchase or delivery date | P0 |
| FR-ITEM-4 | Suggest a default warranty period by category and brand when the bill does not state one | P1 |
| FR-ITEM-5 | Status for each coverage: covered, expiring (within 30 days), expired, computed every day | P0 |
| FR-ITEM-6 | Service history log (date, what was done, cost, note, attachment) | P1 |
| FR-ITEM-7 | Mark item as sold, given away or disposed of; its reminders stop | P0 |

### 8.4 Renewals (home admin)

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-REN-1 | Renewals for PUC, vehicle insurance, health insurance, servicing, AMC, subscriptions and ID documents | P0 |
| FR-REN-2 | Repeat rules: every N days, months or years, or one time | P0 |
| FR-REN-3 | Marking a renewal as done records the date and schedules the next one | P0 |
| FR-REN-4 | Attach documents to a renewal (a policy PDF, a PUC certificate) | P0 |

### 8.5 Reminders

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-REM-1 | Default timing: warranty 30, 7 and 1 days before; return window 2 days before and on the last day; insurance and PUC 15, 3 and 0 days before | P0 |
| FR-REM-2 | Change timing per item or renewal, and globally in Settings | P0 |
| FR-REM-3 | Reminders scheduled on the device fire without internet | P0 |
| FR-REM-4 | A daily server job sends push reminders as a backup and to other family members | P1 |
| FR-REM-5 | Quiet hours (default 21:00 to 08:00 local time) | P0 |
| FR-REM-6 | Monthly email digest | P2 |
| FR-REM-7 | WhatsApp reminders (paid) | P2 |

Acceptance: every reminder opens the exact item or renewal it refers to.

### 8.6 Claim Mode

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-CLM-1 | "Claim warranty" on any item shows days left, or a clear expired warning | P0 |
| FR-CLM-2 | Optional fault photo and short description | P0 |
| FR-CLM-3 | Build a claim kit: one PDF with the invoice, warranty card, serial and fault photo, plus a drafted message | P0 |
| FR-CLM-4 | Actions: call, WhatsApp, email, share PDF | P0 |
| FR-CLM-5 | Track claim status: open, technician visited, resolved, rejected | P0 |
| FR-CLM-6 | AI "Is this covered?" answers from the user's own warranty terms, with a disclaimer | P2 |
| FR-CLM-7 | AI drafts a consumer complaint if a claim is refused | P2 |

### 8.7 Family vault

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-FAM-1 | Create a family vault and invite members by link or QR code; invites expire in 7 days | P1 |
| FR-FAM-2 | Roles: owner, admin, member, viewer | P1 |
| FR-FAM-3 | Each item belongs to one vault; move an item between personal and family vaults | P1 |
| FR-FAM-4 | Choose which members get reminders for an item | P1 |
| FR-FAM-5 | An admin can manage a Simple Mode member's items and settings | P1 |
| FR-FAM-6 | Leaving a vault keeps the member's personal vault; family items stay with the family | P1 |

### 8.8 Search, organise and insights

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-ORG-1 | Search across items, stores, brands, serials and document text, offline | P0 |
| FR-ORG-2 | Filters: status, category, room, vault | P0 |
| FR-ORG-3 | Calendar month view with status dots on dates that have expiries or renewals | P0 |
| FR-ORG-4 | Insights: spend by category, store and year; coverage summary | P1 |

### 8.9 Sharing, export and handover

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-SHR-1 | Export all data as PDF and CSV | P0 |
| FR-SHR-2 | Resale handover: a PDF of the bill and remaining warranty with personal details hidden | P1 |
| FR-SHR-3 | Time-limited share link for one item (expires in 7 days by default) | P2 |

### 8.10 Web dashboard

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-WEB-1 | Home page with download buttons, waitlist, privacy policy, terms, support and account deletion pages | P1 (beta) |
| FR-WEB-2 | Log in with the same account; view items, bills and expiry dates | P1 |
| FR-WEB-3 | Add and edit items by typing or uploading a bill | P1 |
| FR-WEB-4 | Download bills and claim kits | P1 |
| FR-WEB-5 | No purchases, scanning, reminders or Simple Mode on the web; link to the app instead | P1 |
| FR-WEB-6 | Calendar (month and list), Family (members, who gets reminders, invites) and Settings (name, plan, consents, spreadsheet, delete account) on the web dashboard (added 23 December 2026) | P1 |
| FR-WEB-7 | Docs page (`/docs`) that says what each feature does and how, and a search box for it on every page and in the dashboard, in English and Hindi (added 25 December 2026) | P1 |
| FR-WEB-8 | Save the dashboard's calendar as a file for Google Calendar, Outlook or Apple Calendar (added 25 December 2026) | P2 |

### 8.11 Settings, privacy and account

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-SET-1 | Separate opt-in consents for AI processing, bill forwarding (email and WhatsApp) and analytics, each revocable | P0 |
| FR-SET-2 | Delete account in the app and on the web; data erased within 30 days, backups within 35 days | P0 |
| FR-SET-3 | Light, dark and high-contrast themes; follow the system by default | P0 |
| FR-SET-4 | Simple Mode switch | P0 |
| FR-SET-5 | Manage plan (opens the store subscription page) | P1 |
| FR-SET-6 | Send feedback from Settings: report a bug, an issue or an idea with a message (and optionally a screenshot and a reply email); app version, phone model, OS and language are attached automatically. Works offline: kept on the phone and sent when online. The user sees "Sent, thank you" and a list of what they sent. The same form is on the website for anybody, without an account (`/feedback`), and every message, from either, is emailed to the team (added 23 December 2026) | P0 |
| FR-SET-7 | Updates: the app checks for a newer version (an over-the-air update or a new store release). When one is found it shows a notification ("Sambhal 1.2 is ready"), once per version and outside quiet hours, and an "Update available" row at the top of Settings with what's new; tapping it restarts into the update or opens the store page. A version below the minimum supported one shows a full-screen "Please update" | P0 |

## 9. Non-functional requirements

| ID | Area | Requirement |
| --- | --- | --- |
| NFR-1 | Performance | Cold start under 2.5 s on a 3 GB RAM Android phone; lists scroll at 60 fps with 500 items |
| NFR-2 | Offline | Every P0 feature except sign-in, AI and email works offline; changes sync when back online |
| NFR-3 | Sync | Changes reach other devices within 60 s when online |
| NFR-4 | Reliability | Crash-free sessions 99.5%; no reminder lost after reinstall once the user signs in |
| NFR-5 | Security | TLS in transit; encryption at rest; row-level security on every table; secrets only on the server |
| NFR-6 | Privacy | DPDP Act readiness: notice, consent, erasure, breach plan, grievance contact |
| NFR-7 | Accessibility | WCAG 2.2 AA contrast; touch targets 48 dp (56 dp in Simple Mode); TalkBack and VoiceOver labels; font scaling to 200% |
| NFR-8 | Localisation | Every string in English and Hindi; dates in DD MMM YYYY; Indian number grouping (₹1,23,456) |
| NFR-9 | App size | Android download under 40 MB |
| NFR-10 | Cost | Free-tier infrastructure until the upgrade triggers in 04_SYSTEM_DESIGN.md |

## 10. Analytics events

Analytics are opt-in. No bill content, amounts or names are sent.

| Event | Properties |
| --- | --- |
| `onboarding_completed` | language, mode, item_types_count |
| `item_created` | source (scan, upload, share, email, manual, voice), has_document, category |
| `extraction_reviewed` | engine (device, ai), fields_corrected_count |
| `reminder_opened` | kind, days_before |
| `claim_started` / `claim_kit_shared` | channel (call, whatsapp, email, pdf) |
| `family_invite_sent` / `family_joined` | role |
| `paywall_viewed` / `purchase_completed` | plan, period (`trigger` comes with payment) |
| `simple_mode_toggled` | on |

## 11. Release criteria

### Beta exit (gate to v1)

- [ ] At least 12 testers opted in to the Play closed test for 14 days in a row
- [ ] Crash-free sessions above 99%
- [ ] Testers add 5 or more items each on average
- [ ] All P0 flows pass end-to-end tests on a 3 GB RAM Android phone, in English and Hindi, in Standard and Simple Mode
- [ ] Privacy policy, terms and account deletion pages live
- [ ] Nightly database backup job running and restore tested once

### v1 exit (gate to v2)

- [ ] Day-30 retention near 25%
- [ ] Paid users cover running costs

## 12. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Users forget the app between purchases | High | Return windows and renewals bring weekly use; monthly digest |
| Low willingness to pay | High | Useful free tier; low yearly price; Family plan as the main offer |
| AI misreads a bill | Medium | User always confirms; unsure fields highlighted; device fallback |
| Free-tier limits hit early | Medium | R2 for files; compression; upgrade triggers |
| Data breach | High | RLS, encryption, private buckets, security review, breach plan |
| Store rejection | Medium | Ask for permissions in context; follow store billing rules |

## 13. Open questions

- [ ] Trademark check for "Sambhal" before public launch
- [x] The domain's DNS on Cloudflare (needed for bill forwarding): `roznio.com`, bought there on 23 December 2026
- [ ] WhatsApp forwarding (FR-CAP-10): a Meta Business account, a WhatsApp Business Platform app (Cloud API, no reseller fees) and a phone number not used in the WhatsApp app; display name "Sambhal" needs Meta's approval. Check Meta's current India pricing before beta (user-started chats and replies within 24 hours were free in 2025)
- [ ] Chartered accountant advice on income tax and GST before charging users
