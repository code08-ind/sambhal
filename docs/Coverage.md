# What the docs promise, and where it is

Checked on 22 December 2026 by reading the code, not the ticked boxes, against every document in this folder. Where documents disagree, the later decision counts (mostly `Project Notes.md` and `Progress.md`). Update the row when something changes.

**Done**: the code does it, with tests. **Partial**: some of it. **Missing**: no code. **Waits**: the code is there or can't be written yet, and an account, the domain, a real phone or a person is needed. **Changed**: built differently or dropped on purpose. "New" marks what was built in this check.

"Done" means in code. Test builds for Android exist since 23 December 2026 and are being tried on a phone; what only a phone can show is still marked.

## Accounts and onboarding

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-AUTH-1 Email code | Done | `apps/mobile/src/auth/emailCode.ts`, `features/auth` | |
| FR-AUTH-1 Google | Waits (account); new (23 Dec) | `auth/google.ts`, `EmailEntryScreen.tsx`, `SignInMethodsScreen.tsx`; website `src/google.ts` | The Google Cloud client in Supabase; then a try on a phone |
| FR-AUTH-1 Apple | Dropped | The user decided on 23 Dec 2026: phone number, Google and email only (`Project Notes.md`) | |
| FR-AUTH-2 Language | Done | `features/welcome`, `features/settings/SettingsScreen.tsx` | |
| FR-AUTH-3 Mode | Done | `features/onboarding/ChooseModeScreen.tsx`, Settings | |
| FR-AUTH-4 Owned things | Done | `features/onboarding/OwnedTypesScreen.tsx`, `packages/shared/src/ownedTypes.ts` | |
| FR-AUTH-5 Permissions | Done | `AllowNotificationsScreen.tsx`; the camera is asked for on the first scan | See it on a phone |
| FR-AUTH-6 App lock | Done | `features/settings/AppLockGate.tsx`, `prefs/store.ts` (5 minutes) | "Phone PIN only" dropped: the phone decides (`Progress.md`) |
| FR-AUTH-7 Phone code | Waits (account) | `auth/phoneCode.ts`; `auth-send-code`; hidden until the auth server has Phone on | Meta's WhatsApp account and an approved code template |
| First-run screens in the design document (6.0) | Done | `features/launch`, `welcome`, `onboarding` | |

## Adding bills

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-CAP-1 Scanner | Done | `features/capture/native.ts` (`scanPages`, `pagesToPdf`) | See it on a phone |
| FR-CAP-2 Import | Done | `features/capture/native.ts` (`pickBillFile`) | |
| FR-CAP-3 Share to Sambhal, Android | Done | `features/capture/ShareScreen.tsx`, `expo-sharing` in `app.config.ts` | See it on a phone |
| FR-CAP-3 Share to Sambhal, iOS | Waits (account) | None | With the iOS build |
| FR-CAP-4 Reading on the phone | Done, extended (new) | `packages/shared/src/billText.ts`, `billThings.ts` (model, serial, warranty, several things; 23 Dec); new: `features/capture/pdfText.ts` reads shop PDFs, and every scanned page is read, not only the first | Hindi-only bills aren't read by the phone's reader |
| FR-CAP-5 Typing | Done | `features/items/ItemFormScreen.tsx` | |
| FR-CAP-6 Email forwarding | Waits (account) | `workers/email-inbound`, `functions/webhook-inbound`, `features/forwarding` | The six steps in the Worker's README |
| FR-CAP-7 AI reading | Waits (account) | `functions/ai-extract`, `features/capture/AiCard.tsx` | An AI key |
| "Improve with AI" on a bill saved offline (System Design 3.1) | Waits (account); new | `AiCard.tsx` (`saved`), on Edit item. Asks first, fills only what is empty | An AI key |
| FR-CAP-8 Voice | Done | `features/voice`, `packages/shared/src/spokenText.ts` | See it on a phone |
| FR-CAP-9 Duplicates | Done | `capture/DuplicateSheet.tsx`, `SimilarSheet.tsx` | |
| FR-CAP-10 WhatsApp forwarding | Waits (account) | `functions/webhook-whatsapp`, `whatsapp-link`, `forwarded-file` | The Meta account and number |
| WhatsApp files kept on arrival (API 10.5) | Waits (account); new | `webhook-whatsapp` (`keep`), `_shared/storage.ts` | R2, and `R2_INBOUND_BUCKET` |
| Preview with pinch to zoom (Design 6.4) | Changed | `capture/BillPreview.tsx` opens the file in the phone's viewer, which zooms | |
| R2 thumbnails and stored OCR text, raw emails kept | Changed | The phone makes both itself (API section 5) | |

## Items and coverage

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-ITEM-1 Create, edit, archive, delete | Done | `features/items/model.ts`, `ItemActionsSheet.tsx` | |
| FR-ITEM-1 Photo of the thing | Done; new | `features/items/photo.ts`, `ItemPhoto.tsx`; before, only the icon | See the camera on a phone |
| FR-ITEM-2 Several coverages, and parts | Done | `CoverageFormScreen.tsx` | AMC and insurance are added as renewals, not as coverages |
| FR-ITEM-3 Return window | Done | `CoverageFormScreen.tsx` | |
| FR-ITEM-4 Usual warranty | Partial | `packages/shared/src/warranty.ts`, `supabase/seed.sql` | Only one-year category values. Brand values need checking against real warranty cards (a person) |
| FR-ITEM-5 Status every day | Done | `packages/shared/src/coverage.ts` | |
| FR-ITEM-6 Service history | Done | `features/service` | |
| FR-ITEM-7 Sold, given away, disposed of | Done | `ItemActionsSheet.tsx`, `reminders/plan.ts` | |
| Naming, renaming and deleting a file | Done; new | `capture/DocumentSheet.tsx`; before, only from the list of largest files | |
| Tags and a timeline view (Product Spec) | Changed | Not in the PRD or the designs; categories, rooms and the calendar do this | |

## Renewals and reminders

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-REN-1 Kinds | Done | `features/renewals`, `packages/shared/src/renewals.ts` | |
| FR-REN-2 Repeats | Done | `packages/shared/src/renewals.ts` | |
| FR-REN-3 Mark as done | Done | `features/renewals/model.ts`, with undo | |
| FR-REN-4 Documents | Done | `capture/DocumentsSection.tsx` | |
| FR-REM-1 Default days | Done | `packages/shared/src/reminders.ts` | |
| FR-REM-2 Change the days | Done | `reminders/ReminderTimingSheet.tsx` | |
| FR-REM-3 Without internet | Done | `reminders/ReminderHost.tsx` | See it on a phone |
| FR-REM-4 Sent by the server | Waits (account) | `functions/cron-reminders` | Expo, FCM, `CRON_SECRET` |
| FR-REM-5 Quiet hours | Done | `reminders/plan.ts` | |
| FR-REM-6 Monthly email | Waits (account) | `functions/cron-digest`, `features/messages` | An email sender |
| FR-REM-7 WhatsApp reminders | Waits (account) | `_shared/whatsapp.ts` (`sendReminder`) | Meta, and an approved template |
| Nightly reminder plan (System Design 3.3) | Changed | Worked out every 15 minutes instead (Database 12.10) | |

## Claims

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-CLM-1 Days left or a warning | Done | `features/claims/ClaimScreen.tsx` | |
| FR-CLM-2 Fault photo and words | Done | `ClaimScreen.tsx` | The photo goes in the kit but isn't kept as a document of the item, as System Design 3.5 says |
| FR-CLM-3 Claim kit | Done, fixed (new) | `claims/kit.ts`, `native.ts`. The fault photo is now part of the page: by file address it would have been blank on Android | WebP and locked PDFs are left out of the kit. See it on a phone |
| FR-CLM-4 Call, WhatsApp, email, share | Done | `ClaimScreen.tsx` | "Call" shows only for checked numbers |
| FR-CLM-5 Tracking | Done | `ClaimStatusScreen.tsx`, `claims/model.ts` | |
| FR-CLM-6 "Is this covered?" | Waits (account) | `functions/ai-ask`, `features/ask` | An AI key |
| FR-CLM-7 Complaint | Done without AI | `features/complaint`, `functions/ai-complaint-draft` | An AI key for the AI's version; the lawyer's reading |
| Service centre numbers | Done | `features/serviceCentres`, `supabase/service_numbers.csv` | All 18 are shown as "from the brand's website, not checked": the owner's decision for launch (24 Dec 2026). Calling them is optional |
| "Near you" | Waits (account) | `functions/service-centres-near` | A Maps key |
| `POST /claim-kit` on the server | Changed | The phone and the website make the kit | |

## Family

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-FAM-1 Vault and invites | Done | `features/family`, `migrations/20261218100000_family.sql` | Links on the web need the website published; the QR scan needs a phone |
| FR-FAM-2 Roles | Done | The same migration, `tests/family.test.sql` | |
| FR-FAM-3 Moving things | Done | `MoveSheet.tsx`. A stored file keeps its key (Project Notes) | |
| FR-FAM-4 Who gets reminders | Done | `Recipients.tsx` | On other phones, needs FR-REM-4 |
| FR-FAM-5 Helping a Simple Mode member | Done | `MemberScreen.tsx`, `features/simple`; "Call Amit" (23 Dec): `family/HelperPhoneSheet.tsx`, `migrations/20261223120000_helper_phones.sql` | Try the call on a phone |
| FR-FAM-6 Leaving | Done | `FamilyScreen.tsx` | |
| Family functions on the server (API 8) | Changed | Database functions instead (API 8.1) | |
| Telling other devices after a change (System Design 3.4) | Done; new (24 Dec) | Realtime messages instead of a silent push: `migrations/20261224180000_live_changes.sql`, `sync/live.ts`, website `dash/live.ts`; tested in `e2e/tests/live.spec.ts` | A closed app hears of it when it is opened |

## Finding things

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-ORG-1 Search | Done | `features/search/model.ts`, with the words in bills | Plain matching on the phone, not FTS5 |
| FR-ORG-2 Filters | Done | The Filters sheet on Items | |
| FR-ORG-3 Calendar | Done | `features/calendar/CalendarScreen.tsx` | |
| FR-ORG-4 Insights | Done | `features/insights`, `packages/shared/src/insights.ts` | The free plan's shorter version comes with paid plans |

## Sharing

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-SHR-1 PDF and CSV | Done | `features/settings/exportData.ts` | |
| Full backup (ZIP) with every file | Done; new | `settings/exportBackup.ts`, `lib/zip.ts`; made on the phone | Files only on another phone are listed as missing |
| FR-SHR-2 Handover | Done | `features/handover`: summary, See the PDF, Download, Share | See and download the PDF on a phone |
| FR-SHR-3 Share link | Waits (account) | `features/shareLink`, `apps/web/app/(en)/s` | `EXPO_PUBLIC_SITE_URL` |

## Website

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-WEB-1 Public pages | Waits (account, person) | `apps/web/app` | A contact mailbox, the legal review, store links |
| FR-WEB-2 Log in and view | Done | `apps/web/src/dash` | |
| FR-WEB-3 Typing | Done | `dash/ItemForm.tsx` | |
| FR-WEB-3 Uploading a bill | Waits (account); new | `dash/files.ts`, `BillPicker.tsx` | R2, its CORS rule for the site, `NEXT_PUBLIC_FILES_URL`. It doesn't fill the fields from the bill |
| FR-WEB-4 Bills | Waits (account); new | `dash/Documents.tsx`, the photo in `ItemPanel.tsx` | The same |
| FR-WEB-4 Claim kits | Done, extended (new) | `dash/ClaimKit.tsx`; photos of papers print with it once there is R2 | Bills that are PDFs are opened and sent separately: a browser can't put them in the printed page |
| FR-WEB-5 Nothing else on the web | Done | "Get the app" | |
| FR-WEB-6 Calendar, Family, Settings | Done, new (23 Dec) | `dash/CalendarView.tsx`, `FamilyView.tsx`, `SettingsView.tsx` | Joining with an invite is in the app |
| FR-WEB-7 Docs and search | Done, new (25 Dec) | `apps/web/src/docs`, `components/DocsPage.tsx`, `DocsSearch.tsx` | Sending bills by WhatsApp or email, and WhatsApp reminders, are left out until they are switched on: add them then |
| FR-WEB-8 Calendar file | Done, new (25 Dec) | `dash/exportIcs.ts` | A copy of the dates as they are: it doesn't follow later changes |
| Calendar, Family and Settings on the web (Design 6.11) | Done | `apps/web/src/dash/{CalendarView,FamilyView,SettingsView}.tsx`; joining a family by invite stays in the app | |

## Settings, privacy, money

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| FR-SET-1 Consents | Done | `features/settings/PrivacyScreen.tsx` | Analytics itself is being built separately |
| FR-SET-2 Delete the account | Done | `functions/account-delete`, `migrations/20261218160000_purge.sql` | |
| FR-SET-3 Themes | Done | `theme/ThemeProvider.tsx` | |
| FR-SET-4 Simple Mode | Done | `features/simple` | |
| FR-SET-5 Manage plan | Waits (account) | The plans and Your plan screens are built (`features/plans`); nothing can be bought yet | A payment account, and the server part that records a purchase |
| FR-SET-6 Feedback | Done | `features/feedback`; website: `components/Feedback.tsx` | |
| FR-SET-6 Feedback by email | Waits (account); new (23 Dec) | `functions/cron-feedback` | `FEEDBACK_EMAIL` on the hosted project |
| AI only on paid plans | Done, new (23 Dec) | `migrations/20261223170000_ai_paid_only.sql`, `features/plans/PaidOnly.tsx` | |
| FR-SET-6 Screenshot | Waits (account); new | `functions/feedback-screenshot`, `migrations/20261222210000_feedback_screenshots.sql`; website: `components/feedbackPicture.ts`, `migrations/20261223180000_feedback_web_picture.sql` | R2 |
| FR-SET-7 New store version | Done | `features/update` | |
| FR-SET-7 Over-the-air update | Waits (account) | None: joins with the Expo account (`Progress.md`) | `expo-updates` |
| Telling people in the app (Breach plan, privacy policy) | Done; new | `migrations/20261222200000_notices.sql`, `features/notices` | |
| Extra-private things | Done | `features/private` | Reviewed separately, with a new recovery code. The list of private things: `private/ListScreen.tsx` (23 Dec) |
| File backup | Waits (account) | `features/backup`, `functions/files-*` | R2 |
| Free limit of 5 things | Done | `migrations/20261226100000_free_plan_tries.sql`, `features/limits` | |
| Free limit of 5 renewals, and free tries | Done | `features/plans/tries.ts` | Kept by the app, not by the server |
| Proof of consent kept (Database section 9) | Partial | It is erased with the account | See "Needs the owner" |
| `ai_jobs` deleted after 12 months (Database section 9) | Done | `purge()` in `20261222121000_erasure.sql` | |
| `/me`, `/account-export`, usage reset job | Changed | Read from the tables, made on the phone, and counted by month | |
| Notifications inbox (bell on Home) | Done | `features/inbox` | |

## Quality (NFR)

| Requirement | Status | Evidence | What is left |
| --- | --- | --- | --- |
| NFR-1 Speed | Waits (phone) | New: Items draws only the rows near the screen (`shell/TabScreen.tsx`), tested with 500 | Measure on a 3 GB phone |
| NFR-2 Offline | Done | `src/sync`, SQLite | |
| NFR-3 Other phones within 60 s | Done | `sync/runner.ts`: within seconds while the app is open (24 Dec) | |
| NFR-4 Crash-free 99.5%, no reminder lost | Waits (account) | Reminders are made again after sign-in | Error reporting is being built separately |
| NFR-5 Security | Done | Row-level security with tests, `_shared/http.ts` | Limits per minute (API 2.4) and the audit are being done separately |
| NFR-6 DPDP | Waits (person) | `docs/Breach plan.md`, `apps/web/src/legal.ts` | The lawyer; a named grievance officer |
| NFR-7 Accessibility | Partial | Labels on every screen (`src/test/__tests__/everyScreen.test.tsx`), 56 dp in Simple Mode, contrast tests in `packages/tokens` | TalkBack and 200% text on a phone |
| NFR-8 Two languages | Waits (person) | `pnpm i18n:check` | The native speaker's review |
| NFR-9 Under 40 MB | Waits (account) | | Measure the first store build |
| NFR-10 Cost | Done | Everything paid is off until its key is set | |
| Light tap on save and claims (Tech Stack) | Done; new | `lib/haptics.ts` | A new development build; feel it on a phone |
| Maestro flows: scan to save, reminder opens item, claim kit, offline add | Missing | Two of six are written (`apps/mobile/.maestro`) | Write the rest against a test build |
| Workflows (Tech Stack section 9) | Waits (account) | `.github/workflows` | Turn each on when its account exists |
| App icon, 8 category illustrations, store pictures | Waits (person) | | A designer |

## Needs the owner

Decided on 23 December 2026:

1. **Renewals on the free plan.** 5 since 25 December 2026 (it was 10, and not kept).
2. **"Call Amit" in Simple Mode Help.** Yes: the app asks the helper for a number. It is optional, only the person they help sees it, and the helper can remove it. Built on 23 December.
3. **Proof of consent.** It is still erased with the account. Ask the lawyer before launch.
4. **A list of all private things in Settings.** Wanted, designed by the owner (Batch 9) and built on 23 December.
5. **Other limits at launch** (insights, voice, "Is this covered?", the summary email, WhatsApp reminders). They start on the same day as number 1.
