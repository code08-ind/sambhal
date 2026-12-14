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
| Plans | Free ₹0 (100 items), Plus ₹79/month or ₹599/year, Family ₹129/month or ₹1,099/year (up to 6 people) |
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

