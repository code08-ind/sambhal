# Sambhal: Project Notes

Working notes from the design phase (December 2026): decisions made, conventions to keep, known issues and tips. Read with 06_DESIGN_DOC.md and Progress.md.

## Where things are

- **Designs:** Google Stitch project https://stitch.google.com/projects/15366964742358407206 (sign in with the project owner's Google account).
- **Design rules:** 06_DESIGN_DOC.md (v1.1) is the source of truth; Stitch screens follow it.
- **Status:** Progress.md.
- **Design images:** `../Designs/` (one folder per screen: English, Hindi, Dark PNGs; read `Designs/README.md` first). Use these as visual reference; build colours, type and spacing from the Design Doc tokens.
- **Prototype (local copy):** `../prototype/` (clickable flows, no Claude account needed; see its README).

## Decisions

| Date | Decision | Why |
| --- | --- | --- |
| 5 Dec 2026 | Brand gradient is all green `#23854A → #0F6B3A`, with **solid white** text and icons on it | The owner preferred white text. White on the old teal gradient (`#1FA88A → #2FB45A`) measured only 2.7–3.0:1 and failed contrast; the new gradient gives 4.64–6.59:1 |
| 5 Dec 2026 | No reduced-opacity white on the gradient | White at 85% measures 3.82:1 on the lighter stop and fails AA; use size and weight for hierarchy |
| 5 Dec 2026 | Every screen gets English, Hindi and dark versions | Both languages and both themes are first-class |
| 5 Dec 2026 | Theme and language are independent settings | Any theme with any language; see Design Doc section 3.5 |
| 5 Dec 2026 | Hindi + dark is built in development, not mocked up separately | Colours come from tokens and text from i18n keys, so the combination needs no extra designs |
| 5 Dec 2026 | Launch screen is rich: 3D objects fly in from the corners, logo, tagline, "Get started" | The owner found a plain splash too simple |
| 5 Dec 2026 | Sign-in is passwordless: Google, Apple (iOS only) or email code; phone OTP stays P2 | Matches PRD FR-AUTH-1 and FR-AUTH-7 |
| 5 Dec 2026 | Item thumbnails and category tiles use Lucide icons in tinted tiles | Remote product images in Stitch broke repeatedly; final art is the commissioned category illustrations |
| 13 Dec 2026 | An identical file is never stored twice in a vault: "Duplicate warning - Same file" offers only Open saved item or Discard. "Save anyway" stays for a softer match (same store, date and amount) | The database has a unique index on (vault, SHA-256), and a second copy adds nothing |
| 13 Dec 2026 | Migrations, seed data and pgTAP tests live in `supabase/` (`migrations/`, `seed.sql`, `tests/`), not `packages/db` | These are the Supabase CLI's default folders, so no extra configuration |
| 13 Dec 2026 | Days left = `ends_on − today` everywhere; LG washing machine shows 723 days | Same rule as the fridge (20 days); 722 had missed the leap day |
| 13 Dec 2026 | The delivery plan has no fixed dates: phases run in order and each ends when its exit criteria are met | The owner chose to follow phases, not a calendar |
| 13 Dec 2026 | Family tab stays in the MVP and shows "Family - No vault" with a "Coming soon" note until family features ship; Simple Mode Help offers "Ask family to help" until someone manages the account | Free and MVP users would otherwise hit an empty tab or a "Call Amit" with no Amit |
| 23 Dec 2026 | Sign-in is phone number, Google and email only. No Apple sign-in, on any phone | The user's choice. Before an iPhone release, check Apple's rule on apps that offer Google sign-in |

## Example data convention (use in designs, demos and test fixtures)

Today is **5 Dec 2026**.

| Thing | Data |
| --- | --- |
| User | Amit Garg, owner of "Garg family vault"; members Sunita (Simple Mode, helped by Amit), Rohan; Priya invited |
| LG Washing Machine | Model FHM1408BDL, serial 405KWXY01234, bought 28 Nov 2026 at Croma, ₹32,990, covered until 27 Nov 2028 → **723 days** (`ends_on − today`, 2028 is a leap year), all 20 bars filled; motor part warranty 10 years |
| Samsung 253L fridge | Bought 26 Dec 2024 at Croma, warranty ends 25 Dec 2026 → **20 days left** (amber) |
| boAt Airdopes 141 | Amazon, return window closes **today** |
| Honda City MH 12 AB 3456 | Car insurance (ACKO, ₹14,850) and PUC due **16 Dec 2026** → **11 days** |
| Voltas 1.5T AC | Bought 2 Apr 2023 at Vijay Sales, warranty expired 2 Apr 2024 |
| Prestige Mixer Grinder | Amazon, 3 Jan 2025, warranty until 15 Jan 2027 (2 years from delivery) → 41 days left |
| Sony Bravia 55" TV | Reliance Digital, 9 Aug 2025, ₹57,990, warranty until 8 Aug 2027 |
| Manual entry example | Havells Room Heater, Croma, 4 Dec 2026, ₹3,499, 2-year warranty, Bedroom (a new item, not in the 38) |
| Claim | Kit sent 1 Dec 2026 on WhatsApp, technician visited 4 Dec, complaint LG-SR-88231 |
| Totals | 38 things, ₹4,82,300; 29 covered, 3 expiring, 6 expired |
| Plans | Free ₹0 (5 items, with free tries), Plus ₹129/month or ₹1,199/year, Family ₹249/month or ₹2,499/year (up to 6 people); yearly prices raised 25 December 2026 |
| Quiet hours | 9 pm – 8 am |

## Issues found and fixed during design review

- Paywall prices and the free limit were wrong (₹799 / ₹1,299 / 25 items); fixed to the PRD values.
- Settings showed quiet hours 10 pm – 8 am; fixed to 9 pm – 8 am.
- Warranty example said "412 days" for an item bought a week earlier; fixed to 722 days on 5 Dec, then to 723 on 13 Dec (722 had missed 29 Feb 2028).
- Calendar and Home disagreed on the fridge date; serial numbers and claim dates were inconsistent; fixed.
- Broken product images on Items, Search, What do you own; replaced with icon tiles.
- Claim Success subtitle was clipped; now wraps.
- Dark-mode prompts had overwritten the design system's light tokens; both palettes restored.

## Open items for development

- **Copy and data mismatches:** the 14 found during export were fixed in Stitch on 6 Dec 2026, and in `Design Code/` on 13 Dec 2026 (the code had been exported before the fixes). What is left is under "Still to handle in code" in `Designs/README.md`. The example data table above wins.
- **Stitch and repo in step (13 Dec 2026):** all 249 Stitch screens match `Design Code/`. To add screens: generate them in the Stitch website (the MCP cannot), then check and fix them through the MCP.
- **Stitch MCP:** configured for this project (key in `~/.claude.json`, local scope). It can read screens and replace a screen's HTML exactly (`update_screen`); generation returned "Precondition check failed" on 13 Dec 2026.

- **Hindi + dark:** combine "- Hindi" strings with "- Dark" tokens; test all four combinations.
- **Native Hindi review:** the first 13 screens used exact Hindi strings written for this project; later screens used Stitch's own Hindi from style rules and a word list. Review every string with a native speaker before release.
- **Faded white:** never use `text-white/NN` or `text-on-brand/NN` on the gradient; 7 screens had it and were fixed on 13 Dec 2026.
- **High contrast:** only Home has a high-contrast mockup; apply Design Doc section 2.3 rules to all screens in code.
- **Category illustrations and app icon:** still to be commissioned (Design Doc section 10).
- **Android variant:** mockups use iPhone frames; on Android hide "Continue with Apple".

## Tips for working in Stitch

- The project is large (~235 screens). Zooming the canvas fully out can stop it from drawing screens; reload the page, or use the chat's "Screens updated → View" list to jump to a screen.
- After each generation the chat box can lose focus; click it and type one test character to check before pasting a prompt. When the box is empty, the send button turns into a microphone.
- Refer to screens with @Name in prompts; say "keep all existing screens unchanged" when adding new ones.
- Stitch's remote images often break; ask for icons or vector illustrations instead.
- Consider splitting into separate mobile and web projects if the canvas stays slow.
- Stitch has no prototype player. Asking its agent to "wire navigation" adds plain HTML links between screen files, which give "Not Found" in Stitch's own preview. To click through flows, export (.zip, then serve the folder, or Figma) instead.
- A screen's "⋮" menu has New Tab (live preview), View Code, Copy as Code, Copy to Figma, Export and Download. The toolbar's first button, Interact (shortcut I), lets you click inside a screen on the canvas.
- To export images: open `https://stitch.google.com/preview/<project id>?node-id=node_<screen id>&raw=1`, set the browser viewport to the screen size (390 wide for mobile), close the "generated by a Stitch user" banner, then screenshot. Screen ids can be asked from the Stitch chat ("what is the node id of screen X? do not change anything").

## 13 Dec 2026: Phase 1 notes

- Hindi review: the designs call Simple Mode both "सिंपल मोड" (Choose mode, Family) and "सरल मोड" (Simple Mode Home, Family member). The app uses "सिंपल" for now. The Hindi empty-state lines for Items, Calendar and Family, and the months मई, जून, जुला, सित and अक्टू (not in any design), were written in development; check them in the native-speaker review.
- Local development: Sambhal's local Supabase uses ports 563xx so it can run beside other local Supabase projects. With three stacks running, Docker Desktop (8 GB) stopped once; give Docker more memory or stop stacks you aren't using.
- Sign-in, 13 Dec: the Enter the code screen uses the phone's own number keyboard under six digit boxes instead of the drawn keypad in the design, so iOS can fill the code from Mail and screen readers work normally. Google and Apple buttons are hidden until those sign-ins are set up. The error messages on the sign-in screens and the sign-out warning about changes not yet backed up were written in development (not in the designs): include them in the Hindi review.

## 14 Dec 2026: Phase 2, MVP step 1 (onboarding)

- Hindi written in development (not in the designs), for the native-speaker review: "{{total}} में से चरण {{step}}" (spoken step count), "{{count}} चुना गया" (one selected; the design only has "5 चुने गए"), the spoken descriptions of the two illustrations ("फ़्रिज, वॉशिंग मशीन और फ़ोन। वारंटी: 723 दिन बाकी।", "घंटी और हरे सही के निशान वाला कैलेंडर"), and the Android notification channel name "रिमाइंडर".
- Welcome: the three page dots under the benefits are left out. The design has no second or third page, and dots that don't page would mislead screen readers.
- The Welcome and Allow notifications illustrations are the Stitch images, shrunk to 1032 px JPEGs (66 KB and 52 KB) in `apps/mobile/assets/onboarding`. Replace them when the commissioned illustrations arrive.
- Skip on each onboarding step skips that step only (keeps the current mode, saves no picks); Skip and Not now on the last step both finish without the system prompt.
- Launch, 14 Dec: shown only on a new install (until the user leaves Welcome or taps Log in); after that, signed-out starts go to Welcome. The Latin "Sambhal" wordmark shows in both languages, with "संभाल" under it in Hindi, as in the designs. The objects' drop shadows draw on Android only (React Native's `filter: drop-shadow` is Android-only); on iOS they are flat until the commissioned illustrations, which can carry their own shadows. On phones shorter than the 884 dp design the objects shrink (down to 70%) so they don't cover the text.
- Tests: Jest uses a small stand-in for Reanimated (`apps/mobile/src/test/reanimatedStub.ts`), because Reanimated 4's own mock starts its native runtime and fails under Jest. Add to the stand-in when a screen uses more of Reanimated.

## 14 Dec 2026: Phase 2, MVP step 2 (items and coverages)

- Design copy error: Add coverage says "Covered until 27 Nov 2036 · 3,644 days". From 5 Dec 2026 it is 3,645 days (leap days in 2028, 2032 and 2036). The app computes it; fix the mockup in Stitch when next editing it.
- Categories: the app uses the database's six (appliance, electronics, vehicle, furniture, gadget, other) on Add item, Edit item and Filters; the designs' other lists are not used (02_DB_DESIGN.md section 12.2).
- Return windows: "7 days from 30 Nov" closes on 7 Dec (start + N days), as the Return window design counts it. Warranties end the day before the anniversary (2 years from 28 Nov 2026 = 27 Nov 2028).
- Status label on item cards: "N days left" when expiring, or covered with 60 days or fewer left (the design shows "41 days left" on a covered item); otherwise "Covered"; "Last day today" on the last day (not in the designs).
- Hindi: the designs use both खत्म (Items) and समाप्त (Filters) for Expired, and both कैटेगरी and श्रेणी for Category; the app uses खत्म and श्रेणी. Hindi written in development for step 2 (not in any design), in `packages/shared/i18n/hi.json`: `items.noMatch`, `clearFilters`, `noRoom`, `noCoverage`, `inactiveSection`, `showInactive`, `hideInactive`, `items.state.*`; `itemForm.nameError`, `namePlaceholder`, `priceError`, `customMonths`, `monthsError`, `roomPlaceholder`, `pickDate`; `itemDetail.endedOn`, `monthsLeft_*`, `noCoverageTitle`, `noCoverageBody`, `inactive`, `archivedNote`, `undoState`, `notFound`; `itemActions.unarchive`, `deleteTitle`, `deleteBody`; `coverageForm.editTitle`, `partPlaceholder`, `partError`, `provider`, `fromOther`, `alreadyEnded`, `delete`, `startError`, `endsOn`, `returnEndsOn`, `returnClosesToday`, `coveredUntilToday`; `status.lastDay`; `common.done`, `common.delete`. include all of these in the native-speaker review.
- Add item: the "Add photo" row and Add coverage's "Attach terms" and "Reminders" rows are left out until files (step 3) and reminders (step 4) exist. Item Detail shows the item's icon where the photo will go, and leaves out Documents, Service history and Claim warranty until their steps.
- Step 3, 14 Dec: Check details says "We read this from your bill" instead of the design's "AI filled this", because reading is on-device rules, not AI. The drawn Scanner screen isn't used: the phone's own scanner (ML Kit / VisionKit) brings its own camera screen. Dev-written Hindi for step 3 is in `capture.*`, `review.readOk/readSkipped/pickAgain/fromBill/open/preview`, `share.pickItem/add/nothing`, `toast.savedCovered/added`, `docs.add/elsewhere/kind.*` (except invoice, warranty card).
- Fixed via the web preview: navigation background showed light grey in dark mode; bottom sheets lost theme colours on web; Launch layout on animated views; the tab bar + icon hidden on web; detail meter overflow on narrow phones.


## 14 Dec 2026: Phase 2, MVP step 4 (renewals and reminders)

- Decided: everything on the Renewals list counts in Home's "Renewals due" number, services included (the RO purifier service counts). `dueThisMonth` in `apps/mobile/src/features/renewals/model.ts`; Home itself is step 5.
- Reminder groups: the PRD sets warranty (30, 7, 1), return window (2, 0) and insurance and PUC (15, 3, 0). Servicing, AMC renewals, subscriptions, ID documents and other renewals had no timing, so they get an "Other renewals" group (7 and 1 days), shown as a fourth card on Settings - Reminders (not in the design).
- Time of day is one setting for all reminders (saved on the profile), changed from any Reminder timing sheet; the database has no per-item time. Quiet hours move a reminder without changing its day: 06:30 moves to the end of quiet hours, 22:30 to an hour before they start.
- Renewal history: new `renewals.history` column (02_DB_DESIGN.md section 12.2), because Renewal Detail shows past renewals and the schema only kept `last_done_on`. Mark as renewed asks for the date and amount paid (prefilled), moves a repeating renewal on by one period (more if renewed very late) and offers Undo.
- Add renewal: documents can be attached once the renewal is saved (a document needs the renewal's id), so the design's "Attach document" row appears on Edit renewal and Renewal Detail; Add renewal shows a line saying so. The design's search button on Renewals waits for Search (step 5).
- Notifications: at most 60 scheduled at a time (iOS allows 64), soonest first; refreshed after every change, sync, language change and return to the app. "Mark renewed" and "Remind tomorrow" buttons on renewal reminders; warranty reminders have "Remind tomorrow". Nothing is scheduled on the web preview.
- Renewal chips: insurance, PUC, AMC, ID documents and other show a chip ("in 11 days", "42 days", "expires 3 Feb 2031"); servicing and subscriptions only when late, as in the design.
- Hindi written in development for step 4 (no Hindi design text for these strings), all in `packages/shared/i18n/hi.json`: `renewals.*`, `renewalKind.*`, `renewalTitle.*`, `repeat.*`, `renewalForm.*`, `renewal.*`, `reminders.*`, `remind.*`, `settings.reminders/remindersHint`, `home.renewals`, `capture.alreadyKept`, `itemDetail.reminders/renewalsTitle/addRenewal`. Check against the Hindi designs of Renewals, Add renewal, Renewal Detail, Reminder timing and Settings - Reminders in the native-speaker review.
- Fixed via the web preview: the reminder host crashed the web page (notification responses don't exist on the web), now phone-only; the web time field was cut off.

## 14 Dec 2026: Phase 2, MVP step 5 (Claim Mode, Home, Calendar, Search)

- Brand phone numbers: the design shows "Call LG 1800-315-9999". No checked list of service numbers exists yet (`service_centres` is empty), and a wrong number is worse than none, so "Call {brand}" opens a web search for the brand's customer care number. Fill `service_centres` before beta (Pending items).
- WhatsApp and email open with the message filled in; the PDF can't be attached through a link, so Share PDF is the way to send the kit with its bills. Every way of sending is recorded on the claim, and the first one is "Claim kit sent" on Claim status.
- The kit PDF is a cover page (HTML, so Hindi text renders) followed by the bills: PDFs are copied page by page and JPEG / PNG photos are fitted to A4 with `pdf-lib`. WebP photos are left out (pdf-lib can't read them).
- "Add follow-up reminder" makes a one-time renewal "Follow up {brand} claim" due in 7 days, reminded on the day, so it shows on Renewals, Home and Calendar.
- Home header: the design has a bell; there is no notifications inbox in the MVP, so the header has Search and Settings (Settings had no other way in once Home was built). "Things protected" counts items with a live warranty, AMC or insurance (a return window alone doesn't count). The greeting uses the first word of the profile name only when it looks like a name (not an email prefix with digits); otherwise "Namaste".
- Search keeps the words read from a bill on its document (`documents.extracted.text`, up to 4,000 characters) so "found SAMSUNG in bill text" works offline. PDFs aren't read on the phone, so their words aren't searchable until server reading (AI, P1).
- Calendar: "This month" in the design is a dropdown; the app has previous / next buttons and "This month" to come back.
- Hindi written in development for step 5: `claim.*`, `home.*` (new keys), `calendar.*` (new keys), `search.*`, `itemDetail.claim`. Fault chip names per category are dev-written in both languages.

## 14 Dec 2026: Phase 2, MVP step 6 (first half: Settings)

- Stitch: the MCP can't generate screens inside the Sambhal project ("Precondition check failed"; a test project made through the MCP worked, then was deleted). The user generated the six Feedback and Update screens on the Stitch website from the prompts in `Designs/README.md`; Claude exported them and matched the app's Hindi to them (feedback is "प्रतिक्रिया" in the designs).
- Settings: Language, Mode and Theme open sheets instead of separate screens; the design's "Forwarding" row waits for email forwarding (beta), and the plan badge waits for paid plans.
- Hindi written in development for step 6 (no Hindi design text): `settings.*` (new keys), `appLock.*`, `privacy.*`, `deleteAccount.*`, `exportData.*`, `help.*`, `simple.*`, `feedback.*`, `update.*`, `offline.*`, `freeLimit.*`, `family.noVault*`.

## 15 Dec 2026: WhatsApp bill forwarding (FR-CAP-10)

- Built before its Stitch screens exist, from the prompts in `Designs/README.md` and the Email drafts design. Compare when the screens are made.
- A forwarded bill is not a draft item: it waits in `forwarded_bills` until saved. One photo or PDF is one bill (the earlier plan joined files sent within 2 minutes, which would have merged different bills sent together).
- An order message with no file becomes the item's note, shown on Item Detail as "Notes" (new card, only when there is a note).
- "Bill forwarding" is one consent for email and WhatsApp (`email_ingest` in the database). Connect WhatsApp turns it on and says so.
- To see it in the web preview, copy `supabase/functions/.env.example` to `.env` with made-up values and restart `pnpm functions:serve`.
- Hindi written in development: `forwarding.*` (except discard and review, from the Email drafts design), `itemDetail.notes`, `privacy.email_ingest` and its hint, and the chat replies in `supabase/functions/_shared/whatsapp.ts`.

## 15 Dec 2026: Phase 2, MVP step 6 (second half: Simple Mode, empty and limit states)

- Simple Mode's Help tab has a "More" list (Renewals, Calendar, Search, Settings), not in the design: without it there is no way back to Settings or Standard Mode. Home's fourth button says "Help", not "Help / Call Amit", until family helpers exist (FR-FAM-5).
- Cover in years is rounded down, with two weeks' grace: 723 days reads "Covered for 2 years", 600 days "for 1 year".
- "Make text bigger" adds 15% a step, twice, then goes back to normal. It also works in Standard Mode (Settings, Help). Tab labels keep their size so three fit side by side.
- Family - No vault: no "tell me when it's ready" button, because nothing would send that message yet.
- Offline: the design's "Couldn't upload the bill · Retry" toast waits for file upload (R2). The banner needs the new `expo-network` state; reading aloud uses the new `expo-speech`. Check both on a real phone.
- Free limit: the phone counts all its items; the server counts items in vaults the user owns. They are the same until family vaults exist; revisit `apps/mobile/src/sync/requeue.ts` then, and call it after an upgrade.
- Hindi written in development: `help.familySoon/normalSize/cannotRead/moreTitle/aAdd/aWarranty/readIntro*/stop/bigger*`, `simple.nothingComing/noWarranty/empty`, `family.soon*`, `home.startForward*`, `freeLimit.plansSoon`. The rest now matches the Hindi designs.

## 15 Dec 2026: Phase 2 review

Three agents checked everything so far. Fixed, each with a test unless noted:

- Data: the phone's database now belongs to one account. It is kept when a login merely expires, and cleared on sign-out or when someone else signs in (`apps/mobile/src/auth/account.ts`); a sync in flight for the old account is thrown away. Clearing it for someone else also drops changes the first person hadn't backed up.
- Data: changes the server refuses are kept on record, shown in Settings ("couldn't be backed up", Try again), and no longer lost silently. Files over 20 MB are refused with a message. Deleting a thing while its first backup is on the way no longer leaves it on the server.
- Bill files: signing out kept them on the phone but lost track of them. They are now found by name, so they show again after signing back in (and after an iOS update moves the app's folder). Sign-out says they stay on this phone; deleting the account removes them. Phone-only, so not tested on a device.
- Access: a signed-in user could pass the 100-item limit, or change their profile's email and deletion mark, by calling the database directly. Closed in `20261215120000_review_fixes.sql`.
- App lock: locked from the first frame (before it waited for the saved session), and the phone's own unlock prompt no longer counts as leaving the app.
- Add coverage started on 12 years instead of 1. Monthly renewals on the 31st drifted to the 28th for good after February. Undo after Mark as renewed left the new amount. Phone numbers on the Total line were read as the price.
- Deleting an item now deletes its renewals, service history and claims too. Renewals of sold or archived items stop reminding, like their warranties.
- Dates from timestamps use the phone's day (they showed the day before until 5:30 am). Hindi times read "रात 9:00", as in the designs.
- Layout: item cards on narrow phones and with big text, the tab bar at 320 px, the chip on Simple Home. The on-screen Back goes Home when there is nothing behind it; unknown links go to the start. The calendar's day list follows the month.

Left as they are:

- A purchase date in the future can be typed in the web preview only; the phone's date picker stops at today.
- The Filters sheet lists statuses in a different order from the tabs, as in the designs.
- A forwarded bill's item name starts empty: a message's title is rarely the thing's name.
- A deleted account's login works until it expires (up to an hour), but it can no longer reach the things and bills saved in its vaults.
- `whatsapp_messages` is cleared by `cron-purge`, with the hosted accounts.
- Not checkable without a phone: on-device reading covers Latin letters only, so Hindi-only bills won't be read.

Hindi written in development: `notBackedUp.*`, `auth.filesStay`, `capture.tooLarge`, `coverageForm.endError/endBeforeStart`, `renewalForm.dueError`, `itemActions.deleteBody`, and the दोपहर / शाम times.

## 18 Dec 2026: Family vaults (FR-FAM-1 to 6)

- Free to create during the beta, because there is no Family plan to buy yet. The plan badge and price in the designs come with paid plans.
- Invite links: the domain isn't confirmed, and a link to a domain we don't own would hand invite codes to whoever does. So until `EXPO_PUBLIC_SITE_URL` is set, sharing sends a code to type, and the QR code holds the app's own link (`sambhal://j/CODE`). The domain was confirmed on 23 December (`sambhal.roznio.com`); the setting waits until the website is published.
- The invite code has 10 characters, not the 4 in the design (`GARG-7Q4K`), which could be guessed.
- A waiting invite shows as "Invited", not with a name as in the design ("Priya Garg"): a link doesn't say who it is for.
- **Bill files don't reach other members yet.** Items, warranties, renewals and reminders are shared; the photo or PDF stays on the phone that added it until file storage (R2) exists, and the app says the file is on another phone.
- "Manage her items and settings" (Design) is language and Simple Mode, for someone who uses Simple Mode. Items in the family vault are already shared; their own vault stays private. The helped person can end it.
- Simple Mode Help says "Ask Amit for help" and opens a message, until Amit adds a phone number (23 Dec): then it says "Call Amit".
- Wording in English avoids "her" and "she": the app doesn't know.
- A renewal on its own (a PUC, a policy) can be shared too, though FR-FAM-3 names only items.
- Viewers see no edit buttons. A family member's change appears on other phones within a minute (no server push yet).
- Reminders for other members are made by their own phones after a sync; FR-REM-4 (server push) is the backup.
- Not checkable without a phone: scanning the QR code with the camera (`expo-camera`, new), and opening `sambhal://j/CODE`.
- Hindi written in development: most of `family.*` beyond the design's words, `deleteAccount.familyNote`, `exportData.family`.
- Your name is changed by tapping the account card in Settings (no design for it). Hindi written in development: `settings.yourName`, `changeName`, `nameHint`, `nameError`, `nameSaved`.

## 18 Dec 2026: Email forwarding (FR-CAP-6)

- Emails and WhatsApp share the "Forwarded bills" list, so the design's "From your email" title isn't used.
- Only email from the account's own address is taken, and only if it is really from there (DMARC). So forward by hand: automatic forwarding rules in Gmail keep the shop as the sender and are refused.
- Photos smaller than 15 KB, and design pictures inside an email, are left out. A photo placed inside the text counts when there is no PDF and it is over 50 KB, because phone mail apps attach photos that way.
- Not checkable yet: real mail through Cloudflare. The Worker is tested with made-up emails, and bundles with Wrangler.
- Hindi written in development: `forwarding.copy`, `copied`, `turnOn`, `email*`, `newAddress*`, `replace`, `goneEmail`. The "not delivered" reasons are in English only, because mail servers may garble Hindi.

## 18 Dec 2026: Website (FR-WEB-1)

- Left out until they exist: "Log in" (the dashboard, v1) and "Compare plans". The store buttons say "Coming soon" until their links are set.
- The design's privacy policy shows on/off switches. A policy can't switch anything, so the page lists the choices and where they are in the app.
- Delete account has no "Export my data" button yet: it points to the app's export.
- The policy and terms were written from what the app does today (files stay on the phone during the beta, who processes data, 30 and 35 days). They are a draft, not legal advice. Change them when the app changes.
- All Hindi beyond the designs' words was written in development: `apps/web/src/text.ts` and `apps/web/src/legal.ts`.
- `account-delete` now sends CORS headers, because Supabase's hosted gateway doesn't add them.

## 19 Dec 2026: Finishing Phase 3

- Duplicate warning: checked on Save, with the details as the user corrected them, and for typed items too. The comparison shows a dash beside a name that differs.
- AI reading starts by itself only once the user has said yes; before that a card explains and asks. Serial number now shows on Check details, as in the design.
- AI model: `gemini-3.5-flash-lite` unless `AI_MODEL` says otherwise. The provider is in one file, `supabase/functions/_shared/ai.ts`.
- The words of a pushed reminder are a copy of the app's (functions are deployed alone); `tests/reminders_test.ts` fails if they drift apart.
- Hindi written in development: `duplicate.similar*` follows the design; `review.ai*`, `review.months*` and `remind.newBill*` are new.
- The duplicate warning is only for new items, not when editing one into a match.

## 18 Dec 2026: Phase 3 review

Three agents checked Phase 3: code, by hand, and end-to-end (38 tests, from 25). Fixed, each with a test:

- Server reminders: one person's unknown time zone, or a list of days with repeats, stopped everyone's. Both are put right when saved or read.
- Signing out offline left the account's reminders coming to that phone; it is now finished the next time the app has a connection.
- An emailed bill could lose its file when the webhook's answer got lost.
- A family viewer who opened a form by a link saw one whose Save did nothing; now it says they can only view.
- An invite shown but not shared was forgotten on a restart, leaving another "Pending" behind.
- The claim screen listed "Other" twice for things in the Other category.
- Website: switching language on an invite link lost the code.

Left as they are: anyone who can edit family things can also move them out (they could delete them; `audit_log` has it); the waitlist's hourly cap is shared by everyone; the delete-account page says when an email has no account, as Log in does.

## 19 Dec 2026: Web dashboard (FR-WEB-2 to 5)

- The sidebar has Items and Get the app. The design's Calendar, Family and Settings would only have said "use the app".
- Left out until they exist: Google and Apple buttons, the QR code on Get the app (store links). Bill upload and download and the photo of the thing were added on 22 Dec (below), off until R2 exists. "38 things protected" on Log in is left out: nobody is logged in yet.
- Closing the tab logs out, because people may use a shared computer. Change `storage` in `apps/web/src/dash/data.ts` to keep people logged in.
- The claim kit is the browser's "Save as PDF", which draws Hindi correctly without a PDF library. Making one on the web doesn't record a claim; the app does.
- Warranties can be added to an item that has none; changing existing ones is in the app.
- What the app and the dashboard both work out (which warranty counts, filters, icons from names, the message to the brand) moved to `packages/shared` (`items.ts`, `claimKit.ts`).
- Hindi written in development: `dash` and `logIn` in `apps/web/src/text.ts`.

## 19 Dec 2026: Service history and warranty suggestions (FR-ITEM-6, FR-ITEM-4)

- `service_events` got the design's technician, note and "under warranty" columns. The nightly purge blanks them too.
- A receipt is saved with the record, as one of the item's documents (kind "Document"). Deleting the record keeps it there.
- "Under warranty" starts off, and says which warranty was running on that date. The design shows it on.
- The suggested warranty is never filled in by itself: the app would be promising cover that may not exist. The periods come from the server's `warranty_defaults` (read once a day), so they can be corrected without an app release.
- Rows for a part (a 10-year compressor) aren't suggested: the table has only category and brand, so an LG washing machine would be offered a compressor warranty. It needs the kind of appliance first.
- Hindi: `service.*` follows the design; `service.empty*`, `service.coveredBy`, `service.notCovered`, `service.delete*` and `itemForm.suggest*` were written in development.

## 19 Dec 2026: Resale handover PDF (FR-SHR-2)

- A photo or PDF of a bill can't be blanked out reliably, and a miss would give a stranger someone's address. So while "Hide my name and address" or "Hide price paid" is on, no file is attached: the PDF has only what the app writes out. With both off, the user ticks the files to attach; none start ticked.
- The design's "Include warranty card" switch became that list of files: the app doesn't know which file is a warranty card.
- The design's Download button is left out: the share sheet saves the file too, as with the export and the claim kit.
- Added to the design: service history (with a switch), other running cover, the serial number, a line to check with the brand that the warranty passes on, and "Mark as sold" after sharing. Item notes, service notes, insurance and return windows never go in.
- Hindi: the design's words, except `handover.filesOut`, `files*`, `check`, `service`, `price`, `alsoCovered`, `sold` and `failed`, written in development.

## 19 Dec 2026: Insights (FR-ORG-4)

- Opened from Settings, where the designs group it. Everyone gets "All time" for now: the design's Plus badge and Free-plan line wait for paid plans.
- "Total spent" (the design says "Total tracked value") includes things since sold or archived, because the money was spent. So it can be more than the total on Home, which counts only what is still owned; the card says so.
- Things without a price, a date or a store are named on the page instead of being left out silently.
- One colour for amounts: the design coloured categories by rank, which would change when the order does. Year bars are drawn to scale from zero (the design's weren't), for the last 4 years; earlier ones are added up below.
- Coverage has a named bar per status instead of one joined bar: side by side, amber and red look the same to many colour-blind people. "Covered today" includes items that are expiring soon, as on Home.
- Only item prices are counted, not service costs or renewals.
- Hindi: the design's headings; the sentences under each chart and the notes were written in development.

## 19 Dec 2026: Add by voice (FR-CAP-8)

- Speech to text is the phone's own (`expo-speech-recognition`, as the tech stack says). When the phone has the language installed, the sound never leaves it; otherwise its service (Google or Apple) does the work. The screen and the privacy policy say so.
- Understanding the sentence is rules, not AI: `packages/shared/src/spokenText.ts` and `spokenNumbers.ts` (prices in words too, "डेढ़ लाख", "साढ़े पाँच हज़ार"). To teach it something new, add the sentence to `spokenText.test.ts` first.
- "Looks right" opens Check details, not a save: speech gets names and numbers wrong. The sentence itself isn't kept.
- "Last week", "3 months ago" and shops it doesn't know are marked "Please check". A month or year without a day sets no date.
- The microphone is asked for on the first tap, after an explanation. Once allowed, listening starts when the screen opens.
- `app.config.ts`: every plugin that mentions the microphone must allow it. `expo-image-picker` with `microphonePermission: false` blocks it for the whole Android app.
- The Plus badge waits for paid plans. The tile is hidden on phones without a speech service.
- Hindi: the design's words, except `voice.tapToSpeak`, `privacy`, `nothingFound`, `check`, `error.*` and the button labels, written in development.

## 19 Dec 2026: Phase 4 review

Three agents checked Phase 4: code, by hand, and end-to-end (65 tests, from 49). Fixed, each with a test where one could show it:

- An edit on the web dashboard could be lost: it is sent without a time, and the server didn't move the row's `updated_at`, so an older offline edit from a phone looked newer (`20261219180000_sync_push_time.sql`).
- Voice: a misheard "3000 years ago" stopped the screen or gave a nonsense date. Shops it doesn't know no longer end up in the name of a sofa.
- Claim messages: "Old mixer" was addressed to "Old Support"; now to the shop, when the name has no brand.
- Insights: an empty chart when everything was bought long ago; ₹0 and undated things are no longer left out silently; very large totals fit.
- Service records can't be dated in the future. The resale page reminds you to read your service records before sharing them.
- Web: changing the language keeps the open form and what was typed (in this tab only); a long account name stays in the sidebar; a badly written email is called that; a refused save says why after the form has gone; "no internet" shows at once; the purchase date that a warranty fills in is announced.

Left as they are: "Under warranty" can be on for a day without a warranty (the hint says so); a sold item still shows its warranty, which the buyer may ask about; log-in says when an email has no account.

The limit found here (the later edit won as a whole row) is gone since 20 December: see "Merging by field".

## 19 Dec 2026: Screen tests

- `everyScreen.test.tsx` opens every main screen in both languages and both modes and fails on a crash, a raw translation key, English left in Hindi, or a button without a name. Add new screens to its list.
- App lock: turning it off now asks to unlock. If the phone's own screen lock was removed, Sambhal opens instead of shutting people out; if the phone doesn't answer, it stays locked.

## 19 Dec 2026: Security and DPDP check

Every table, rule, database function, server function, setting, the app's Android and iOS permissions, the website's headers, the packages and the git history were gone through, and attacks were tried against the local server. Found and fixed (`20261219200000_security.sql`; tests in `security.test.sql` and `auth_test.ts`):

- **Account takeover.** Sign-up didn't need the address to be proven, so somebody could make an account with your address and a password, and still get in after you started using it. Addresses are now proven first ("Confirm email", which must also be on in the hosted projects) and passwords never work, even one set with a stolen session.
- **File records.** A client could write any `file_key`, so a record could point at another person's file. The server now makes the key and the upload state itself. Nothing was exposed: no files are on the server yet.
- **Sizes.** A "brand" could be 3 MB. Every text now has an end (200 letters for a one-line detail), and a vault 10,000 rows of each kind.
- **Android backup** would have copied the app's database and bills to Google Drive: off. The unused "draw over other apps" permission is taken out.
- **Website.** Only the scripts a page was built with may run (before: any inline script). It matters because the dashboard's log-in is in the browser.
- **account-delete** asks the auth server about the token itself.
- **DPDP:** sign-up says 18 or over, links to the terms and the policy (once the website has an address), and keeps proof of the notice. There is a breach plan.

Looked at and sound: row-level security on every table with nothing open to signed-out visitors; invites (31^10 codes, 20 a day), WhatsApp linking, forwarded email (forged senders refused), webhooks and cron (signed); no secrets in the repository or its history; nothing personal in the logs; 10-minute codes.

Left, knowingly:

- Family members see each other's email (the policy says so).
- A 6-digit code can be guessed 30 times in 5 minutes from one address. Good enough with a 10-minute life; look again if there are attacks.
- 8 "moderate" notes on packages used only to build or test, or for drawing icons: none can be reached with anybody's data.
- Bill files stay on the phone after signing out, as they are the only copy. Ends with file backup.
- Export is in the app only.

## Merging by field (20 December 2026)

- Two people can change different fields of one thing while one is offline; both changes stay. The phone remembers what each changed field was before (`outbox.base`, `apps/mobile/src/sync/base.ts`) and `sync_push` does a three-way merge (`supabase/migrations/20261220100000_sync_merge.sql`).
- The same field changed twice: the later edit wins, by the time of the whole row's last change. So an edit can lose to a slightly earlier one if another field was changed after it. A time per field would fix that rare case and isn't worth its cost.
- Add a field to `sync_field_group` if it only makes sense with another one.
- Fixed on the way: an edit typed while a sync was running could be overwritten by the row that came back.
- The two-phone test signs in with a code link now. It had failed in CI since the security check, because passwords no longer work; run `pnpm --filter @sambhal/mobile test:integration` locally too, not only the function tests.

## File backup (20 December 2026)

- Bills go straight between the phone and Cloudflare R2 with signed addresses (03_API_DESIGN.md section 5). The phone's side is `apps/mobile/src/features/backup`: it runs after each sync, one bill at a time. Everything is hidden until the server has the `R2_*` settings.
- A file keeps its key when its item moves to another vault; who may open it follows from the document's row. Nothing is copied.
- By itself a phone downloads bills of the last year; older ones when opened, or all with "Keep all bills on this phone". Opening one, a claim kit and the resale PDF fetch over any connection.
- "Wi-Fi only" is on at first. "Back up now" uses whatever connection there is.
- Signing out deletes backed-up bills from the phone and keeps the ones that are nowhere else.
- Different from the design: "Photos are made smaller before they are backed up" reads "Scanned pages are made smaller", because an uploaded photo is kept as it is (its fingerprint finds duplicates). "See the largest files" had no design; deleting a single bill is only possible there for now.
- Bills go up only while the app is open. Uploading in the background needs a real phone to try.
- `e2e/storage.ts` stands in for R2 and checks signatures with its own code, so it also tests the signing.
- A file the storage doesn't have is skipped until the app restarts, so it can't hold up the others.

## Share links (20 December 2026)

- On the phone: Item actions > Share by link, and Settings > Shared links (`features/shareLink`). Both show only when the app knows the website's address (`EXPO_PUBLIC_SITE_URL`).
- The page shows the thing as it is now, not as it was when the link was made.
- "Opened" counts page loads, also the owner's own. Link previews in WhatsApp don't count: they don't run the page.
- The link ends when its maker leaves the family or becomes a viewer, so nobody who left can keep showing its things.
- Security check of the two new ways in (03_API_DESIGN.md section 13): every function checks the caller; a token has about 70 bits and wrong ones get the same answer as ended ones; addresses for files last 10 minutes and take or give one file; strangers get no ids, names or notes (tested by searching the whole answer for them). Still to set when hosted: a limit on calls per minute, also for `shared_item`.
- The service history is the owner's own words. The app asks them to check for an address or phone number; nothing removes it by itself.

## "Is this covered?" (20 December 2026)

- Item Detail shows the button when the server has an AI key and the item has a warranty. Screens in `apps/mobile/src/features/ask`, server in `supabase/functions/ai-ask` and `_shared/ask.ts`.
- The AI may only answer from the item's papers and must quote them. An answer with no quote is shown as "Your papers don't say". Quotes from pasted terms are checked word for word; from a scan they can't be, so the quote opens the paper.
- Added to the designs: a fourth answer, "From your papers", for questions like "What do I need to make a claim?"; the consent card; waiting and error states. Left out: the yellow Plus badge, until there are plans to buy.
- "Find a service centre" searches the web until the directory exists.
- The consent now covers questions as well as bills, so its wording and `NOTICE_VERSION` changed ('2026-12-v2').

## Complaint letter (20 December 2026)

- Marking a claim Rejected opens "What you can do"; Claim status keeps a button to it. Screens in `apps/mobile/src/features/complaint`.
- It works without AI: the app writes a plain letter from the claim. With an AI key and the consent, "Let AI write it" makes a fuller one. The name, phone number, serial and complaint number are added on the phone and never sent.
- Sambhal doesn't send it. Opening email, WhatsApp or the PDF adds an event to the claim (status `rejected`, with the channel); whether it was really sent can't be known, so the app says "Noted on the claim".
- The bill and the claim's timeline go only with the PDF: email and WhatsApp links can't carry files.
- The phone number is typed each time and isn't saved.
- Helpline 1915 and the commission's site e-jagriti.gov.in (which replaced e-Daakhil) were checked on 20 December 2026.

## Service centres (20 December 2026)

- A wrong number is worse than none. The brands' own sites contradict themselves (Godrej, LG, Whirlpool and Blue Star each list several), so a number counts as checked only after somebody has called it. The rule is in the database, not only in the app.
- Decided by Aryan, 24 December 2026: numbers printed on the brand's own website are shown before anybody has called them, marked "From LG's website, not checked by us". All pages were read again that day: all 18 lines are confirmed (5 had changed). Sony's and Panasonic's sites refuse automated reading, so theirs come from a web search limited to their own sites.
- `supabase/service_numbers.csv` holds 18 candidates with their official page and what to find out. The numbers are kept on the phone and read again once a day.
- "Near you" (distances, opening hours) comes from Google Maps when the server has a key; see below. "Find one on the map" always works. Checked centres in a city can be added to the table (`city`, `name`, `address`) and then show, with a choice of city.
- "This number is wrong" and "Ask us to add it" arrive as feedback (`Service number wrong: ...`, `Add service number: ...`).

## Monthly summary and WhatsApp reminders (20 December 2026)

- Settings > Reminders leads to both once the server can send them. Screens in `apps/mobile/src/features/messages`.
- The summary goes only to the account's own address. The design had a way to pick another; that would need checking that the address is theirs.
- Nobody with nothing saved gets an email. A failed one is tried three times; a bad address isn't tried again.
- Opening the stop link does nothing by itself, because mail scanners open every link. The code is after the `#`, so it isn't in any server's log.
- "See a sample" in the design is "Email me a sample": it sends the real thing.
- A WhatsApp reminder comes as well as the phone's, at the same time, outside quiet hours. "Open item" opens the web dashboard, since WhatsApp buttons can't open an app directly.
- Left out: the Plus badges, until there are plans to buy.

## Service centres near you (20 December 2026)

- Asked for by Aryan after the first version left it out. `features/serviceCentres/near.ts` and `NearYou.tsx`, server `service-centres-near` and `_shared/places.ts`.
- The exact position never leaves the phone: the server gets it rounded to two decimals (about a kilometre), and the phone works out the distances. The permission is asked on the first tap, never before; a typed place works without it.
- Google's rules (Places API policies, read 20 December 2026): results may not be kept, so they are gone when the screen closes; they are shown with the words "Google Maps", never translated, and with anyone else Google names.
- Only places with the brand in their name and open for business. Anyone can add a place to Google Maps, and fake service centres are a known trick, so the list says it isn't checked by us and to ask the brand first.
- Changed 24 December 2026: Google is always asked in English (in Hindi the names come as "एलजी", so no centre matched the brand), "Blue Star" also matches "Bluestar", and company words are dropped ("LG Electronics India Pvt Ltd" is LG). For a brand without a checked number, the search comes first on the screen. There is no AI in it: a made-up address or number would be worse than none.
- Each search costs money: 30 a month for one person, and a limit for everybody together.

## Phone sign-in (21 December 2026)

- Stitch Batch 7. Beside email, never instead of it: the same Create account and Log in screens with an Email / Phone switch, shown only when the auth server has SMS on. Screens in `apps/mobile/src/features/auth`.
- Only Indian mobile numbers. People may type or paste +91, 91, a leading 0, spaces or dashes; all are taken.
- An account made with a phone number has no email until one is added in Settings > Ways to sign in. Until then the monthly summary and email forwarding ask for one first, and the website's delete page says to write in with the account's number.
- The website's log-in (dashboard and delete account) takes the number too, as a "Use your mobile number instead" link (no web design for it).
- Different from the design: the "Continue with Google" button and the Google row on Ways to sign in wait for Google sign-in (needs the Google Cloud account). Added to the design (asked for by Aryan, 21 Dec): Change for the email and the number, and Remove for the number while the account has a confirmed email, for a lost or recycled SIM. Changing the email needs the codes from both the new and the current address (the auth server's "secure email change"), so a stolen session can't move the account to another inbox. The email can't be removed: the account would then hang on one SIM.
- Hindi: the design's words, except `auth.methodLabel`, `auth.errorPhone`, `auth.errorNoAccountPhone`, `auth.errorPhoneTaken`, `auth.errorEmailTaken`, `auth.errorSms`, `auth.errorPhoneOff`, `auth.sendAgain`, `signIn.added`, `signIn.addPhoneTitle`, `signIn.addPhoneBody`, `signIn.addEmailTitle`, `signIn.addEmailBody`, `signIn.phoneAdded`, `signIn.emailAdded`, `messages.needEmail`, `forwarding.needEmail`, every `signIn.change*`, `signIn.remove*`, `signIn.confirmOld`, `signIn.emailChanged`, `signIn.phoneChanged`, `signIn.phoneRemoved`, the website's new log-in words, and the email-change email, written in development.

## Extra-private things (21 December 2026)

- Stitch Batch 8. How it works and what stays readable: 03_API_DESIGN.md section 14. Screens in `apps/mobile/src/features/private`.
- Made private from Item actions ("Make extra private"), only for a thing in the person's own vault. The first time it shows the recovery code and checks two groups; after that it is one tap.
- Added to the designs: a line on What it means saying what stays readable (the kind of thing and its dates, so reminders still come); the waiting screen on the new phone with the number to compare, and the question on the other phone ("A new phone wants your private things"), which had no design; a locked state for a thing on a phone without the key; a line in the sign-out dialog. The design's "Use my other phone instead" needs the person to compare a six-digit number on both phones: without it, the server could put in its own key.
- Making a thing private needs each of its bills on this phone (to encrypt it); a bill only on the backup must be opened once first.
- Signing out removes the key from the phone, as it does the rest of the account's data.
- The list of all private things was built on 23 December (Batch 9). Not built: replacing the account key itself (a new recovery code locks the same key; 03_API_DESIGN.md section 14).
- Hindi: the design's words, except `private.keepsDates`, `makeIt`, `codeLabel`, `checkWrong`, `setUpElsewhere`, `offline`, `madePrivate`, `filesMissing`, `pdf*`, `turnOff*`, `turnedOff`, `action*`, `locked*`, `openBody_one`, `openBodySetUp`, `groupLabel`, `wrongCode`, `opened`, `waiting*`, `declined`, `expired`, `tryAgain`, `useCode`, `tooMany`, `approve*`, `approved`, `turnedDown`, `auth.privateWarning`, and the server's "अतिरिक्त निजी चीज़", written in development.


## 22 Dec 2026: Phase 5 review

Three agents checked Phase 5 (version 2): code, by hand, and end to end (83 tests, then 12 more in `e2e/tests/review5-*.spec.ts`). Fixed from the hand check:

- The brand is no longer guessed from the first word of a name ("Study table" gave "Hello Study Support", and "Passport Amit" a complaint letter to "Passport"). It is the brand field, a brand in the name from a longer list (`BRANDS`) or one we hold a service number for, else the shop; with none, the words name no one ("Hello,", "To: Customer Care") through `_none` forms of the strings (i18next context; the web dashboard's translator learnt it too).
- "Claim open · Open" is just "Claim open". A refused claim can take an update (a brand can change its mind), and a note on it keeps the refusal day.
- The complaint letter isn't signed with the start of the email (a new account's name until one is set).
- Adding a phone in Settings no longer says "or use email" when the SMS fails.
- No "Claim updated" toast over the header of "What you can do".
- Hindi says शेयर for share everywhere (it was both साझा and शेयर, both from the designs).
- The share screen of an extra-private thing, reached by its address, says it can't be shared.
- Local test numbers 919876500004 to 6 were added for the e2e phone tests.
- Hindi written in development, for the native-speaker review: `claim.*_none`, `complaint.*_none`, `claim.openClaimNew`, `auth.errorSms_add`, `auth.errorPhoneOff_add`, `shareLink.notPrivate`, and the change from साझा to शेयर.

Fixed from the code review (extra-private things), each with a test:

- A phone that hadn't heard a thing was private lost its change silently: the server blanked the words and said "applied". Now it refuses (`must_be_sealed`, with its row), and the phone keeps the change and sends it sealed once it has the key. Rows that reached the server readable before the thing was made private are sealed after the next pull on a phone with the key.
- Any push of a private row re-sealed it, so a phone marking a thing sold could undo another phone's private edit. A change to readable columns only now leaves the sealed copy alone.
- A private renewal's past amounts (`history`) are sealed too.
- When a bill becomes private (or stops), the new file goes under a new key. The old one stays until the new one is uploaded and is deleted straight after (the user chose this on 22 Dec: the backup is never without the bill, and a readable copy never outlives the locked one); its thumbnail and OCR text go at once.
- Turning extra private off first brings any bill that is only in the backup, or refuses: the backup holds only the encrypted file, and afterwards no phone could fetch it.
- Hindi written in development: `private.turnOffMissing`.
- The six-digit number for approving a new phone came from the new phone's key alone, so a dishonest server could make fake keys until the number matched (about a minute) and be sent the account key. Now it is commit, then reveal (03_API_DESIGN.md section 14): the number comes from both phones' keys and random values, and the new phone keeps a key only if it opens what it already has locked. Hindi written in development: `private.waitingOpen`, `private.notYours`.



## 22 Dec 2026: production check (monitoring, gaps, encryption, looks)

Four agents and the main session checked everything before the accounts exist: monitoring, workflows and loopholes, the encryption of extra-private things, how every screen looks, and the docs against the code. From the main session:

- **Monitoring** (04_SYSTEM_DESIGN.md section 7): there was none. Error reports and usage counts in the app need the "Usage analytics" consent, because the privacy policy ties both to it; so crashes before signing in, or of people who said no, are not seen (Play Console's own crash list has them). The website, functions and email Worker report errors with nothing about a person in them. The privacy policy names Sentry and PostHog.
- Calls to the server have time limits (`lib/limits.ts`): React Native has none, so one lost request stopped sync until a restart.
- A row the server can't take no longer holds up the others: the batch is halved until the row is alone, and that one is refused. Half emoji and NUL are cleaned on saving.
- Home says when changes have waited over a day although the phone is online, and Settings says when the last backup was. A change that lost to a newer one on another phone is said in a toast.
- After an app update with a device migration everything is pulled again, so new columns are filled. `SCHEMA_VERSION` must equal the number of device migrations (a test checks).
- The app's version is written only in `apps/mobile/package.json`.
- "Family reminders" in Settings did nothing: it now leads to the Family screen, where each person's reminders are set.
- The phone's time zone is saved to the profile when the phone moves.
- Logging in to an account that is being erased says so.
- The claim kit, complaint letter and handover PDF take WebP photos, and say when a file couldn't go in (damaged, or a PDF with a password).
- Hindi written in development, for the native-speaker review: `crash.*`, `offline.stale_*`, `offline.lastOn`, `offline.never`, `offline.otherKept_*`, `auth.errorErased`, `claim.kitSkipped_*`, `reminders.familyWhere`; on the website `crash.*`, `logIn.errors.erased` and the new lines of the privacy policy.

## 22 Dec 2026: gaps on the server

From a check of the whole server before launch. Fixed, each with a test:

- Reminders: a busy morning lost everything after the API's 1,000 rows, and a run that was stopped sent its pushes and WhatsApp messages again. Now in batches, each written down before the next (02_DB_DESIGN.md 12.10). While Expo is down, "new bill" pushes wait instead of being lost.
- WhatsApp's ten a day counted what had already gone twice, so somebody could get fewer.
- An erased account's log-ins stayed in Supabase's own log, with the email or phone number.
- One failing step of the nightly purge undid that night's erasures.
- No time limit on files fetched from storage or WhatsApp.
- No limits on calls per minute, feedback or consents (03_API_DESIGN.md section 2.4).
- Workflows: actions pinned, a deploy for the email worker, builds that stop without their settings, no `eas update` until the app can take one, and a list of what to do by hand after a release.
- Hindi written in development, for the native-speaker review: the `rate_limited` message in `_shared/http.ts`.

## 22 Dec 2026: gaps between the docs and the code

Every promise was checked against the code; `Coverage.md` has the list and what is left. Built in this step:

- **A photo for each thing** (Add and Edit item, Item Detail, cards), kept as a document of kind photo with `items.cover_document_id`. Any file can be renamed by kind and deleted from its row under Documents.
- **News from the team** on Home (`notices`), for outages, changed terms and a breach. Written by the team in the database, in both languages; each phone remembers what it has closed.
- **Shop invoices in PDF** are read on the phone (`capture/pdfText.ts`), and every page of a scan, not only the first.
- **Full backup (ZIP)**, made on the phone: the CSV files and every bill on it. It says which files are only on another phone.
- **Bills on the web dashboard.** A bill that fails to upload is taken away again: a row nobody has the file of would be a dead end on every phone. The browser can't put a PDF inside the printed kit, so PDF bills are opened and sent along.
- **Screenshots with feedback**, sent after the message, straight to the storage (up to 5 MB, one each), deleted with the account.
- **WhatsApp files kept on arrival**, in the inbound bucket beside the emailed ones, so the same rules delete them.
- **"Improve with AI"** sits on Edit item, where the person checks before saving. It never starts by itself there, or every edit would use up a reading.
- A light tap on saving and on opening a claim (`expo-haptics`; needs a new development build).
- Hindi written in development, for the native-speaker review: `photo.*`, `docs.edit`, `docs.whatIsIt`, `docs.delete`, `docs.deleteTitle`, `docs.deleteBody`, `docs.deleted`, `notice.*`, `exportData.zipHint`, `exportData.missing_*`, `feedback.addPicture`, `feedback.removePicture`, `feedback.picture`, `feedback.pictureHint`, `feedback.pictureFailed`, `review.aiImprove`, `review.aiImproveBody`; and on the website `addBill`, `addBillHint`, `chooseFile`, `chosen`, `removeFile`, `sendingFile`, `openFile`, `notHere`, `fileErrors.*`, `printHintFiles`.


From the visual check (every screen, both languages, light and dark, 320 to 412 wide):

- One rule for small phones, larger text and Simple Mode (`useTight`): what stands at the end of a row (a date, a value, the bars) goes under the words or away. Names were cut to three letters on 360-wide phones.
- Hindi initials are one whole letter of the first name ("श्री"), not the first letters of two names: bare letters can spell a word.
- "Every N" in the renewal form is now "Regularly" / "बार-बार", and Hindi says बदलें for Edit on the website and on Edit item too. For the native-speaker review.
- Deleting the account counts sold and archived things as well.
- The monthly summary starts in the app's language.
- After failed syncs the timer waits longer each time (2 to 16 minutes). Exports and claim kits are deleted from the phone's cache after a day and on signing out. The AI log goes after a year, as the docs say.
- Left as designed: headers differ in size between screens (each follows its design), and a wide button's words go on two lines when they don't fit.

## 22 Dec 2026: the extra-private review

Fixed from the review of the extra-private encryption, each with a test (how it works now, and what is still a limit: 03_API_DESIGN.md section 14):

- The new phone keeps the key only after a yes there too, and the old phone does nothing before "Are you setting up a new phone right now?". Before, a dishonest server could hand a new phone a key of its own, or collect offers until two numbers matched.
- The server can no longer make a phone send a private thing readable by saying it was turned off: each phone asks. So after really turning it off, the person's other phones ask once each.
- Sealed copies say what they belong to and carry a count, so they can't be moved or replaced by older ones.
- Two phones editing one private thing are merged field by field; before, the later one won whole.
- Locked things can't be changed on a phone without the key, "Mark renewed" on a notification included.
- Bills of a private thing go up locked over any connection, bills not on the phone are fetched to be locked, and the thing says how many aren't yet.
- Forwarded copies and the sealed text of deleted rows go from the server.
- New, without a design of their own (they reuse the code, log-in and question screens): "Make a new recovery code" in Privacy and consents, and the questions above.
- For the phone test: that the iPhone's share sheet and Android's print and share take the recovery code PDF, that no copy of it stays in the app's cache, that a screenshot of the code is blocked (Android) or blank (iPhone), and that the app switcher shows no code. Whether to leave the database and bills out of iCloud backups needs native code; decide before the iPhone release.
- Hindi written in development, for the native-speaker review: changed `private.heroBody`, `giveUp1`, `keepsDates`, `codeWarning`, `lockedNote`, `actionHint`, `approved` and `shareLink.notPrivate`; new `private.approveAsk*`, `approveNext`, `approveTooMany`, `approveDropped`, `same*`, `different`, `off*`, `notLocked_*`, `billWontOpen`, `unlink*`, `newCode*`; and "Extra-private things" in the website's privacy policy.

## 22 Dec 2026: the admin panel

- Built from the 9 Stitch screens (English, Hindi, dark). Where it differs from them: the numbers in the overview come once a day, so "Bills kept" and "Things kept" are last night's; a language switch above Log out; a set-up screen with a QR code for the first log-in (no design of its own); Save note appears when the note changed; a feedback picture is opened with a button, since it may show somebody's bill; in the list of news one that is on or waiting has "End it now"; a service number of a city has a name and an address; a warranty that is edited can be deleted.
- Phones, not people, are counted when an older version is stopped.
- Problems in the overview's amber card are the database's own words, in English.
- Dates and times in the panel are India's, wherever the person is.
- Service numbers are to be looked at again half a year after they were checked (the app still shows them).
- The log keeps a feedback message's id, not its title as in the design: the log outlives the message.
- Hindi in the panel is from the Stitch screens; the rest is written in development, for the native-speaker review (`apps/web/src/admin/text.ts`).

## 22 Dec 2026: the last review (code)

- A row the server breaks on (500) waits in the outbox and is refused only after breaking in 10 syncs in which others were taken. Before, a server that went down half way through a batch made the phone give up the rest of it. Such a row at the front of the queue doesn't hold up the others any more either.
- Two things that use one picture share its file. When the first gives it up or is deleted, the file goes to the other instead of being deleted. Not between extra-private things.
- A feedback picture that is refused for now (log-in being renewed, too many) is sent later; five pictures a day for each person.

## The last review: Manual QA (22 Dec 2026)

No crash and no lost data. Fixed: the dashboard takes dates from 1900 and says so, and an older date the app once took no longer stops other changes; form fields, chips, long names and the first pictures stay inside a small screen (web preview); long news doesn't stretch the admin preview; Hindi says "गोपनीयता और सहमति" and "एक्सपोर्ट" everywhere; the admin's Activity is in Hindi too; a message about something that didn't work shows a warning sign, not the green check; Escape closes the dashboard's item panel; the web preview's date field keeps to its last day; the focus stays on Save after a release is saved. Left as it is: the 404 under /hi has the English header (one static page serves both languages, and its text is in both).

- Sorted by price, Items is one list without rooms (the owner's choice).
- Feedback is sent once even when two syncs come together.
- Hindi written in development: `text.ts` `dateError`; `admin/text.ts` `activity.months`, `releaseFirst`, `releaseChange`

Not tried by hand in this round, but covered by the end-to-end tests: documents, share links, handover, "Is this covered?", complaint letter, voice, joining a family, phone sign-in, WhatsApp.

## 23 Dec 2026: private things list and "Call Amit" (Stitch Batch 9)

- Private things opens from Privacy and consents. Each thing shows its next date: a linked renewal that is due or cover that ends; the days left only within 90 days. Sold and archived things come last. "Make a new recovery code" is in the list and stays in Privacy and consents too, for someone with nothing private.
- Differs from the designs: the steps say "Make extra private", the words really in the menu; the icons are the ones the item has everywhere else in the app; the sheet's title is beside the close button, as in every other sheet; "Remove my number" shows only when there is one.
- "Call Amit" says "Looks after your settings", not "He manages your account": the app doesn't know anyone's gender.
- The number is typed by the helper on the page of the person they help. The phone keeps it for a call offline, so after a helper removes it, it stays on a phone that is offline until that phone is online again.
- The website's privacy policy says who sees the number, in both languages (for the legal review).
- Hindi written in development: `private.listRowHint`, `listCount_one`, `ended`, `wasDue`, `today`, `lockedListBody_one`; `family.callHelperHint`, `phoneAdd`, `phoneSaved`, `phoneRemoved`, `error.bad_phone`. The rest are the designs' words.

## 23 Dec 2026: the domain, roznio.com

- The owner bought `roznio.com` (Cloudflare) for a future company, with each app on a subdomain. Sambhal: website `sambhal.roznio.com`, app ID `com.roznio.sambhal`.
- Bills are forwarded to `name@roznio.com`, not to a subdomain: Cloudflare has no catch-all address on a subdomain, and every user has their own address. They end in random characters, so they can't be mistaken for `privacy@roznio.com`, which gets its own rule.
- Email the app sends (codes, monthly summary) should come from `sambhal.roznio.com`, so that one app's reputation doesn't hurt another's.
- No address is written in the screens: they come from settings. `EXPO_PUBLIC_SITE_URL` and the GitHub variable `SITE_URL` stay empty until the website is published, or links would open nothing.
- The designs and prompts still show `sambhal.in`. Left as they are: the app never copies an address from them.
- The name: a web search found no business called Roznio; Rozana (rural shopping, India) sounds close. The owner searched the trademark register (IP India) on 23 December and is fine with the name.

## 23 Dec 2026: AI for paid plans, feedback by email, more on the web

- The owner decided: AI is only on paid plans, wherever it is used. The limits are on the server, so an old app can't get round them.
- Feedback used to be only in the admin panel. Now every message is emailed too. The website's form needs no account, because somebody who can't log in must be able to say so.
- The web dashboard got Calendar, Family and Settings, which the design's menu always had.

## Bill reading on the phone, second version (23 Dec 2026)

- Asked by the owner, as AI reading is now only on paid plans. `packages/shared/src/billText.ts` (shop, date, total, GSTIN, brand) and `billThings.ts` (things in the table, model, serial number, IMEI or chassis number, warranties).
- **Which date:** the invoice's before the order's; never a due, delivery or expiry date, or one in the future.
- **Which price:** with one thing, what was paid for the bill. With several, or with a protection plan, the first thing's own price with its share of the tax.
- **Several things:** the others are listed under the form, unticked. A bill's file belongs to one item, so the others get the shop, date and price, and a note of which item has the bill.
- **Pictures:** a tilted page is straightened before its rows are put together (`rowsOf`); a page with few details found is also tried on its side and upside down; the pictures in a scanned PDF are read.
- **Tests:** `billCorpus.ts` has 42 made-up bills with their right answers. A bill that is read wrongly is added there first, then fixed.
- **Measured 23 Dec:** the first version found 72% of the details on the first 22 bills. The new one was tried on two sets of bills before it was changed for them: 91% and 95%. After the changes all 42 are read in full as text. As pictures read by the Mac's text recogniser, flat and tilted, 293 of 295 details. Real bills on a real phone are still to be tried.
- **Not possible on the phone:** Hindi words (the reader we use knows Latin letters only; numbers are still read), most handwriting, and telling 0 from O in a serial number. So the check step stays.

## 23 Dec 2026: the last four differences from the designs

- **Google sign-in** goes through the phone's browser instead of Google's Android library (reasons in 03_API_DESIGN.md section 3). Until Google has checked the app's name and logo, its page may say `<project>.supabase.co` instead of "Sambhal".
- **Coming back from Google** is an address, not a screen: `app/+native-intent.ts` keeps the router from opening "page not found".
- **Resale PDF:** the card on the screen is the summary; "See the PDF" opens the real pages in the phone's PDF viewer. "Download" is Android's own "Save as" page (`ACTION_CREATE_DOCUMENT`), which needs no permission; a folder picker can't choose Downloads on new Android versions.
- **Family on the website:** everything but joining. An invite opens the app.
- **Feedback screenshot on the website** is only offered when the build knows the storage (`NEXT_PUBLIC_FILES_URL`).
- The privacy policy names Google sign-in, so `NOTICE_VERSION` is '2026-12-v3'.
- **Light or dark on the website:** a switch in the header. The page follows the computer until somebody chooses; the choice is kept in the browser (`localStorage`, `theme`), and a small script in the page's head applies it before anything is drawn. On phones the header shows only the other language, to make room.

## Check of every document and design (23 December 2026)

- **Added in the app:** Save to Sambhal can start or join a renewal and shows a PDF's page count; the toast after saving says when this phone will remind (only if notifications are on and the reminder goes to this person); "Forward an email" on the empty Home once email forwarding is on; Update and Later on the update notification; one toast with Try again when a bill's upload first fails; the missing usage counts.
- **Also:** swipe actions, the shrinking title, and sliding switches. "Remove animations" on the phone still stops them.
- **Added on the website:** Export my data on Delete account (spreadsheet), Download as PDF on privacy and terms (the browser's print window), and Upload a PDF instead on Get the app (only when file storage is on).
- **Different on purpose:** Home has three header buttons, as Settings is there; the vault for a shared bill is chosen on the next screen; App locked has no PIN link, as the phone's own prompt offers the PIN.

## Paid plans with Razorpay (23 December 2026)

- Asked for by Aryan: Razorpay, and new prices (Plus ₹999, Family ₹1,999 a year; ₹129 and ₹249 a month).
- One plan at a time. To change, cancel it and buy the other when it ends. An upgrade in the middle of a period is left out for now.
- The refund rule on the website (all of it back within 7 days of the first payment) is a proposal: Aryan and a lawyer should agree to it before plans are sold.
- Decided 24 December 2026: making a family vault needs the Family plan, families made before keep theirs, the summary email and WhatsApp reminders need a paid plan, and there is no launch offer.
- Before real money: Razorpay's identity check, live keys, a webhook in live mode, and the "free during the beta" lines on the website and in the terms.
