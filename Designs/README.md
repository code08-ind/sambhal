# Sambhal: Design images

Screenshots of every Sambhal screen, exported from the Google Stitch project on 5 December 2026 (mismatch fixes re-exported on 6 December), for use as visual reference while building the app.

- **Source of truth for rules:** `../docs/06_DESIGN_DOC.md` (tokens, type, spacing, components, theme and language rules). Build from the tokens, not by colour-picking these images.
- **Live designs:** https://stitch.google.com/projects/15366964742358407206 (open a screen's "⋮" menu, then View Code, to see its HTML/Tailwind).
- **Status and notes:** `../docs/Progress.md`, `../docs/Project Notes.md`.
- **Clickable flows:** `../prototype/` (see its README).

## Folder layout

One folder per screen, named exactly as the screen is named in Stitch. Each folder holds up to three PNG files:

| File | What it shows |
| --- | --- |
| `English.png` | Light theme, English |
| `Hindi.png` | Light theme, Hindi |
| `Dark.png` | Dark theme, English |

Hindi + dark has no separate image: build it by combining the Hindi strings with the dark tokens (Design Doc section 3.5). Test every screen in all four combinations.

Exceptions:

- `Launch/` also has `Animation - 0ms.png` and `Animation - 400ms.png` (keyframes of the launch animation; motion notes are written on the 0 ms frame). No dark launch: the launch screen is always the green brand gradient.
- `Home - High contrast/` has English and Hindi only. High contrast is a separate theme; apply Design Doc section 2.3 to all screens in code.

## Image sizes

- **Mobile screens:** iPhone width 390 pt. Most images are 2x (780 px wide). Screens taller than the phone (scrolling pages such as Home, Items, Calendar, Insights, Add renewal) were captured whole and scaled to fit 1860 px tall, so they are narrower (488 to 776 px wide). Measure spacing from the Design Doc, not from pixels.
- **Web screens (`Web - ...`):** designed at 1440 x 1024; saved at 800 x 568 (scaled down by the capture tool). Open the screen in Stitch for full size. The `Admin - ...`, `Web - Shared item` and `Web - Link ended` images are full size.
- A small round link button in the bottom-right corner of every mobile image is a Stitch preview control, not part of the design.

## Screens by area

| Area | Folders |
| --- | --- |
| Pre-login and onboarding | Launch, Welcome, Sign up, Log in, Verify email, Choose mode, What do you own, Allow notifications, App locked, Sign up - Phone, Verify phone |
| Main tabs | Home, Home - Empty, Home - High contrast, Offline, Items, Items - Empty, Filters, Calendar, Calendar - List view, Family, Family - No vault, Search, Search - No results, Notifications, Push notification |
| Add a bill | Add Sheet, Scanner, Share to Sambhal, Review Details, Upload error, Duplicate warning, Duplicate warning - Same file, Manual entry, Saved toast, Saved - LG, Free limit reached, Email drafts, Voice add |
| Items and coverage | Item Detail, Edit item, Item actions, Add coverage, Add coverage - Return window, Service history, Add service record, Resale handover, Item - Reminder recipients, Item - Move vault, Add warranty terms, Item Detail - Document states, Item Detail - Extra private, Ask - Start, Ask - Covered, Ask - Not covered, Ask - Can't tell, Share link - Create, Share link - Ready, Shared links |
| Renewals and reminders | Renewals, Add renewal, Renewal Detail, Reminder timing, Reminder timing - LG, Settings - Reminders |
| Claim Mode | Claim Step 1, Claim Step 2, Claim Success, Claim Tracking, Claim - Warranty expired, Claim - Refused, Complaint - Details, Complaint - Letter, Service centres, Service centres - Not listed |
| Family | Family - Invite, Family - Accept invite, Family - Member, Family - Your number, Family - Leave vault |
| Settings and account | Settings, Settings - App lock, Theme, Privacy and consents, Export data, Delete account dialog, Sign out, Paywall, Manage plan, Insights, Settings - Backup, Storage full, Settings - Monthly summary, Email - Monthly summary, Settings - WhatsApp reminders, Settings - Sign-in methods, Extra private - What it means, Extra private - Recovery code, Extra private - Check the code, New phone - Open private things, Private things, Private things - Empty, Private things - Locked, New phone - Bringing back your bills |
| Simple Mode | Simple Mode Home, Simple Mode - My things, Simple Mode - Help, Simple Mode - Help (no helper) |
| Web dashboard | Web - Home page, Web - Log in, Web - Items, Web - Add item, Web - Get the app, Web - Privacy policy, Web - Delete account, Web - Shared item, Web - Shared item (phone), Web - Link ended |
| Admin panel (team only) | Admin - Two-step code, Overview, Feedback, Waitlist, Activity, App releases, News on Home, Service numbers, Usual warranties |

## Key flows (screen order)

- **Add a bill:** Home → Add Sheet → Scanner → Review Details → Saved - LG → (Change) Reminder timing - LG → Home
- **Claim warranty:** Items → Item Detail → Claim Step 1 → Claim Step 2 → Claim Success → Claim Tracking
- **Invite family:** Family → Family - Invite → Family - Accept invite → Family → Family - Member

`Saved toast` and `Reminder timing` show the same patterns for other items (boAt earbuds, car insurance).

## Example data

All screens use one data set (today is 5 Dec 2026, user Amit Garg). See "Example data convention" in `../docs/Project Notes.md`; use the same values in seed data and tests.

## Fixed on 6 Dec 2026

Fourteen data and copy mismatches found during the first export were fixed in Stitch and the affected images were re-saved:

- Launch, Welcome: sample chip now says 722 days (723 since 13 Dec, see below).
- Allow notifications: sample rows now say today / 11 days / 20 days.
- Home - Empty, Family - Accept invite: rupee receipt artwork and icon (no dollar signs); invite avatars no longer clip.
- Resale handover: invoice preview is now the Sony Bravia bill from Reliance Digital (₹57,990).
- Hindi screens (Item - Reminder recipients, Item - Move vault, Service history, Add service record, Duplicate warning, Voice add, Manage plan, Resale handover): Hindi month names.
- Settings: profile shows amit.k@gmail.com.
- Manual entry: example is now a new item, Havells Room Heater (Croma, 4 Dec 2026, ₹3,499, 2 years, Bedroom).
- Items: LG washing machine is under a "Utility area" group.
- Renewals: Passport sits under "Later", not February 2027.
- Home, Offline, High contrast: "Renewals due … this month"; week strip shows 1 due on Sat 5 and 0 on the other days.
- Web - Log in, Share to Sambhal: email is amit.k@gmail.com everywhere.
- Web - Items: Voltas AC store is Vijay Sales.
- `Claim Step 1/Dark.png` is now exported.

## Fixed on 13 Dec 2026

- **`Design Code/` brought up to date.** Its HTML had been exported before the 6 Dec fixes, so it still had the old data. All 14 fixes above are now in the code as well (and Welcome's chip shows all 10 bars filled, as in its PNG).
- **723 days, not 722.** The LG washing machine has 27 Nov 2028 − 5 Dec 2026 = 723 days left (2028 is a leap year). Fixed in the code and images of Launch, Welcome, Filters, Item Detail, Item - Move vault, Saved - LG, Web - Home page and Web - Items.
- **Solid white on the gradient.** Faded white text (70–95%) failed contrast on Launch (0 ms keyframe), Push notification, Manage plan, Web - Home page, Web - Log in and Web - Get the app; it is now solid white.
- **Rupee receipt.** Family - Accept invite used Lucide's `receipt` icon, which draws a dollar sign; it is now `receipt-indian-rupee`.
- **New screens:** Family - No vault, Free limit reached, Settings - App lock, Simple Mode - Help (no helper), Duplicate warning - Same file, Web - Add item, Web - Privacy policy, Web - Delete account. "Saved - LG" now has a code export.

## Made outside Stitch

**Stitch updated the same day (via the Stitch MCP):** the 39 Stitch screens affected by the 723-day and solid-white fixes were updated in place with the exact HTML in `Design Code/`, and every one of the 225 Stitch screens was checked afterwards to match. The 62 repo exports that differed from Stitch were replaced with Stitch's current code (plus those fixes), which also brought in Stitch's embedded images (Review Details, Scanner), HTML bill drawings (Home - Empty, Resale handover) and Hindi product names. "Saved - LG" and "Reminder timing - LG" now have Stitch's own code exports.

**The 8 new screens are in Stitch too.** They were generated in Stitch from written prompts (the MCP cannot create screens), then checked: in English and Dark, the privacy page said Sambhal keeps your phone number for sign-in (sign-in is by email only), and the Hindi version said the same; all three were fixed. On Web - Add item, the preview's coverage bars were flat dashes; all three versions now use vertical Coverage Bars. Both fixes were pushed back to Stitch. `Design Code/` now holds Stitch's versions of all 249 screens, and (22 Dec 2026) the admin panel's 9, each in English, Hindi and dark.

Images re-rendered or made on 13 Dec 2026 were rendered with headless Chromium from the code at the sizes on this page; they have no Stitch link button in the corner.

## Still to handle in code

1. Home's "Renewals due 2 this month" counts car insurance and PUC; Renewals also lists the RO purifier service on 16 Dec. Compute counts from real data and decide whether services count as renewals. **Decided 14 Dec 2026: they count** (the real count from the example data is 3; fix the Home mockup when next editing it).
2. All Hindi copy needs a native-speaker review before release (see Progress.md).

## Feedback and update screens (added 14 Dec 2026, for MVP step 6)

**Done 14 Dec 2026:** the user generated all six in Stitch (English, Hindi, Dark; 18 frames, Stitch now has 267 screens). Claude downloaded their HTML through the Stitch MCP into `Design Code/` and rendered each at 390 px wide, 2x, into `Designs/<screen>/English.png`, `Hindi.png`, `Dark.png`. The app's Hindi text was matched to these frames. The Hindi frames write full month names ("5 दिसंबर 2026"); the app keeps the short ones used everywhere else ("5 दिसं 2026").

The Stitch MCP can't create screens in this project ("Precondition check failed"; it works only in projects made through the MCP), so new screens are generated in the Stitch website from prompts like the ones below.

### Prompts used

The Stitch MCP can't create screens ("Precondition check failed"), so paste each prompt into the Stitch website (project Sambhal, design system "Calm Paper"), then make the " - Hindi" and " - Dark" versions. Claude checks and fixes them through the MCP and exports them here. Example data: today 5 Dec 2026, Amit, amit.k@gmail.com, app version 1.0.3, new version 1.1.0.

1. **Settings - Feedback.** Mobile, light. Round white back button, centred title "Send feedback". Intro (grey): "Found a bug or have an idea? Tell us. We read every message." White card "What is it about?" with three choice pills: "Bug" (selected: black fill, white text, bug icon), "Something's not right" (alert-circle), "Idea" (lightbulb). Card with a multi-line filled input "Your message": "The Saved toast covers the tab bar on my phone after scanning a bill." and counter "76 / 4000". Row tile "Add a screenshot" (image-plus icon, chevron). Input "Reply email (optional)": amit.k@gmail.com. Grey info tile with smartphone icon: "We'll include: Sambhal 1.0.3 · Android 15 · Redmi Note 13 · English". Full-width black pill "Send feedback"; under it a green link "See what you've sent (2)". No tab bar.
2. **Feedback sent.** Same header. Centre: green tick in a pale green circle, title "Thank you, Amit", text "We got your message. If you gave an email, we'll reply there." List card "What you've sent": "Bug · The Saved toast covers the tab bar… · 5 Dec 2026 · Sent" and "Idea · Show AMC visits on the Calendar · 28 Nov 2026 · Sent". Black pill "Done".
3. **Settings - Update available.** The Settings screen (as designed) with, at the very top, a brand-gradient card (green #23854A to #0F6B3A, solid white text): download icon, "Update available", "Sambhal 1.1.0 · you have 1.0.3", white pill button "Update" with dark text. Settings rows below include a new row "Send feedback" (message-square icon, chevron) in the Help section.
4. **Update sheet.** Bottom sheet over Settings: title "What's new in 1.1.0", bullets "Renewals list and reminders", "Faster scanning", "Fixes for Hindi dates"; small grey "About 12 MB · Wi-Fi recommended"; black pill "Update now", text button "Later".
5. **Please update.** Full screen, no header: Sambhal logo, title "Please update Sambhal", text "This version (1.0.1) no longer works with your account's backup. Update to keep your bills safe." Black pill "Update now"; grey small "Your data on this phone is safe."
6. **Update notification.** Like "Push notification": lock screen card "Sambhal · now", title "Sambhal 1.1.0 is ready", body "Renewals list, faster scanning and fixes. Tap to update." Actions "Update" (black) and "Later".

## WhatsApp forwarding screens (added 14 Dec 2026, for the closed beta; FR-CAP-10)

Built in the app on 15 Dec 2026 from these prompts; the Stitch screens are not made yet. Paste each prompt into the Stitch website (project Sambhal, design system "Calm Paper"), then make the " - Hindi" and " - Dark" versions. Example data: Amit, linked number +91 98765 43210 (shown as +91 98••• ••210), Sambhal's WhatsApp number +91 80000 00000 (placeholder until the real number exists).

1. **Add Sheet** (edit the existing screen). Keep the four tiles (Scan bill, Upload, Type it in, Voice with the Plus badge). Replace the "Forward bills by email" card with a card titled "Forward bills to Sambhal" holding two rows split by a thin divider: row 1, mail icon, "Email", mono text "amit.k7@bills.sambhal.in", tonal green pill "Copy"; row 2, WhatsApp-style chat icon (generic message-circle, not the WhatsApp logo), "WhatsApp", mono text "+91 80000 00000", tonal green pill "Open". Under the card, small grey text "Send a photo or PDF of any bill. It shows up here to review."
2. **Add Sheet - WhatsApp not linked.** Same as 1, but row 2 reads "WhatsApp" with grey "Link your number once" and a black pill "Connect".
3. **Connect WhatsApp.** Bottom sheet: title "Send bills on WhatsApp", three numbered steps: "1. Tap Connect. WhatsApp opens with a code typed in", "2. Tap Send", "3. Done. Forward any bill to Sambhal's chat". A small mock chat bubble (green, right-aligned) with "LINK K7X2Q9". Grey note with a lock icon: "We only read what you send to Sambhal. We never see your other chats." Black pill "Connect WhatsApp", text button "Not now".
4. **WhatsApp linked toast.** Over Home: green-tick toast "WhatsApp linked · +91 98••• ••210".
5. **Settings - Forwarding.** Screen "Bill forwarding": card "Email" (address, Copy) and card "WhatsApp" (linked number, "Linked 14 Dec 2026", red text button "Unlink"). Below: "This month: 4 of 10 forwarded bills used (Free)". Link "See forwarded bills" (opens Email drafts, renamed "Forwarded bills" with a small Email or WhatsApp chip on each draft).
