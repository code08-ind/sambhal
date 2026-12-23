# Sambhal: Design Doc and Design System

|              |                                                      |
| ------------ | ---------------------------------------------------- |
| Version      | 1.2 (draft)                                          |
| Date         | 13 December 2026 (v1.1: 5 December 2026)             |
| Platforms    | Android, iOS (React Native), web dashboard (Next.js) |
| Themes       | Light, dark, high contrast; Standard and Simple Mode |
| Languages    | English and Hindi                                    |
| Related docs | 01_PRD.md, 05_TECH_STACK.md                          |

---

## 1. Design direction

**"Calm paper, bold numbers."** A soft warm-grey canvas, white rounded cards, big confident headings and numbers, one dark floating navigation bar, and a deep green brand that means "you're covered". Colour is used for meaning (covered, expiring, expired), not decoration.

### 1.1 What we take from the reference designs

The 12 reference screens share one modern language. We combine them like this:

| Reference                                       | What we adopt                                                                                                                                                                                                                                                                                                           | Where it appears in Sambhal                                                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Metrics / Teams / Calendar dashboard            | Very large page titles; round icon buttons (search, bell, +); dark floating tab bar with a white active pill and label; pill segment filters ("Last 3 days"); stat cards with big numbers and delta chips; red-to-green gradient bars; month calendar with dots and highlighted days; "Today" list with dark time pills | Page headers, tab bar, filters on Items, Home stat tiles, Calendar tab, "Due soon" list                                  |
| Healthcare booking (DocSpot)                    | Brand gradient (we use an all-green version); day chips with slot counts; step flow (choose, review, confirm); green check success sheet; yellow "Top" badge; profile header with a row of stat tiles; category grid with friendly 3D icons; upcoming appointment card with Date and Time columns; chat bubbles         | Brand colour, Claim Mode steps, success screens, Plus/Family badges, item header stats, category picker, "Next due" card |
| EV dashboard (battery, diagnostics, car health) | Hero product image on a light canvas; vertical "battery" bars for remaining charge; "score /100" tiles; recommendations list with amber attention dots; expandable diagnostic cards with a progress bar; dark mode with soft green and amber                                                                            | Item detail hero, **Coverage Bars** (signature), Home stat tiles, "Needs attention" list, coverage cards, dark theme     |
| Fitness (dark, coral)                           | Dark surfaces with warm contrast; ring progress for goals; date strip                                                                                                                                                                                                                                                   | Dark theme surfaces; renewals progress ring. We **do not** adopt the coral accent, to keep one brand colour              |

### 1.2 Design principles

1. **Answer one question per screen:** what needs my attention, and what do I do?
2. **Numbers are heroes.** Days left, amount, count: large and tabular.
3. **Colour means something.** Green = covered, amber = expiring within 30 days, red = expired. Every status also has an icon and words.
4. **One primary action per screen,** in the dark pill button at the bottom.
5. **Calm by default.** Flat white cards on grey; shadows only for things that float.
6. **Equal in two languages.** Every layout is designed in Hindi too, never just translated afterwards.
7. **Simple Mode is the same app, bigger and calmer** (not a cut-down app).

## 2. Colour

All colours below were checked against WCAG 2.2 in code (ratios in section 2.5).

### 2.1 Light theme

| Token                                           | Hex                               | Use                                                                                     |
| ----------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------- |
| `canvas`                                        | `#F3F3F1`                         | App background (warm light grey)                                                        |
| `surface`                                       | `#FFFFFF`                         | Cards, sheets, inputs                                                                   |
| `surface-2`                                     | `#F7F7F5`                         | Inner tiles, filled inputs, pressed rows                                                |
| `line`                                          | `#E6E6E3`                         | Dividers, card outlines when needed                                                     |
| `line-strong`                                   | `#8C9097`                         | Input borders, unselected radio (3:1 non-text)                                          |
| `ink-900`                                       | `#111214`                         | Primary text, primary buttons, tab bar                                                  |
| `ink-600`                                       | `#5B5F66`                         | Secondary text                                                                          |
| `ink-400`                                       | `#686C74`                         | Placeholder text, disabled labels                                                       |
| `brand-50`                                      | `#E3F4EF`                         | Brand tint backgrounds (tonal buttons, selected chips)                                  |
| `brand-600`                                     | `#0E7C6B`                         | Links, brand text, brand fills with white text                                          |
| `brand-700`                                     | `#0A6457`                         | Text on `brand-50`                                                                      |
| `gradient-brand`                                | `#23854A → #0F6B3A`               | Hero cards, success icon, day highlight, Add button, launch screen. **White text only** |
| `covered-50` / `covered-600` / `covered-dot`    | `#E3F5E8` / `#1F7A43` / `#2E9D57` | Covered status chip, text and dot                                                       |
| `expiring-50` / `expiring-700` / `expiring-dot` | `#FFF1DA` / `#8A5300` / `#B87500` | Expiring status chip, text and dot                                                      |
| `expired-50` / `expired-700` / `expired-dot`    | `#FDE7E5` / `#B3261E` / `#E5483B` | Expired status chip, text and dot                                                       |
| `info-600`                                      | `#2457C5`                         | Information links and notices                                                           |
| `highlight-400`                                 | `#F5B400`                         | Plus / Family badge (ink text on it)                                                    |
| `overlay`                                       | `rgba(17,18,20,0.45)`             | Behind sheets and dialogs                                                               |

### 2.2 Dark theme

| Token            | Hex                                                                | Use                                        |
| ---------------- | ------------------------------------------------------------------ | ------------------------------------------ |
| `canvas`         | `#0F1011`                                                          | App background                             |
| `surface`        | `#1A1B1D`                                                          | Cards                                      |
| `surface-2`      | `#232427`                                                          | Inner tiles, inputs                        |
| `line`           | `#2E3033`                                                          | Dividers                                   |
| `ink-900` (text) | `#F2F2F0`                                                          | Primary text                               |
| `ink-600`        | `#A3A6AB`                                                          | Secondary text                             |
| `tabbar`         | `#000000` bar; active pill `#FFFFFF` with `#111214` icon and label | Keeps the reference look in both themes    |
| `brand`          | `#3DD6AE`                                                          | Brand text and fills (ink text on fills)   |
| `covered`        | `#5CCB7E`                                                          | Status text and dots                       |
| `expiring`       | `#F2B24C`                                                          | Status text and dots                       |
| `expired`        | `#FF7A6E`                                                          | Status text and dots                       |
| `primary-button` | `#F2F2F0` fill, `#111214` text                                     | The dark-pill button flips to a light pill |

### 2.3 High-contrast theme

Light theme with: `ink-600` → `ink-900`; `line` → `line-strong`; card outlines always on (1 px `ink-900`); status chips get a 1.5 px border in their text colour; no gradients.

### 2.4 Gradients and status bars

| Gradient      | Stops                                                          | Use                                                                              | Text on it                                 |
| ------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------ |
| Brand         | `#23854A` → `#0F6B3A`, 135°                                    | Hero card, success icon, today's date, Add button, paywall header, launch screen | White only, at 100% opacity                |
| Time-left bar | `expired-dot` → `expiring-dot` → `covered-dot` (left to right) | Linear coverage meter, like the reference "time tracking" bar                    | None inside the bar; value shown beside it |

The gradient was changed in v1.1 from teal-green (`#1FA88A → #2FB45A`) to a deeper all-green so it can carry white text. White on the old gradient measured only 2.7 to 3.0:1 and failed; white on the new one measures 4.64 to 6.59:1 and passes AA. Gradient cards always use white text and icons; never put dark ink on the gradient. Use solid white for secondary text too: white at 85% measures only 3.82:1 on the lighter stop and fails. Show hierarchy with size and weight instead of opacity, and check any new lighter stop against 4.5:1 before using it.

### 2.5 Contrast results (computed)

| Pair                                            | Ratio                                     | Passes       |
| ----------------------------------------------- | ----------------------------------------- | ------------ |
| `ink-900` on `canvas`                           | 16.87                                     | AA, AAA      |
| `ink-900` on `surface`                          | 18.74                                     | AA, AAA      |
| `ink-600` on `surface`                          | 6.42                                      | AA           |
| `ink-600` on `canvas`                           | 5.77                                      | AA           |
| `ink-400` placeholder on `surface-2`            | 4.91                                      | AA           |
| White on `ink-900` button                       | 18.74                                     | AA, AAA      |
| `brand-600` on `surface`                        | 5.10                                      | AA           |
| White on `brand-600`                            | 5.10                                      | AA           |
| `brand-700` on `brand-50`                       | 6.21                                      | AA           |
| `covered-600` on `covered-50`                   | 4.71                                      | AA           |
| `expiring-700` on `expiring-50`                 | 5.68                                      | AA           |
| `expired-700` on `expired-50`                   | 5.52                                      | AA           |
| `ink-900` on `highlight-400`                    | 10.18                                     | AA, AAA      |
| `info-600` on `surface`                         | 6.47                                      | AA           |
| White on brand gradient (`#23854A` / `#0F6B3A`) | 4.64 / 6.59                               | AA           |
| Status dots on `surface` (non-text)             | covered 3.46, expiring 3.76, expired 3.95 | 3:1 non-text |
| `line-strong` input border on `surface`         | 3.21                                      | 3:1 non-text |
| Dark: text on `canvas` / `surface`              | 16.99 / 15.38                             | AA, AAA      |
| Dark: secondary on `surface` / `surface-2`      | 7.06 / 6.36                               | AA           |
| Dark: `brand` on `surface`                      | 9.38                                      | AA, AAA      |
| Dark: covered / expiring / expired on `surface` | 8.45 / 9.23 / 6.78                        | AA           |

Note: the expiring dot was darkened from a brighter amber (`#D98A00`, 2.77:1) to `#B87500` to pass the 3:1 rule for non-text marks.

## 3. Typography

### 3.1 Typefaces

| Script     | Family                                                                          | Why                                                      |
| ---------- | ------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Latin      | **DM Sans**; **Anek Latin** 600 for page titles, section titles and big numbers | The website's fonts, so both feel like one product; free |
| Devanagari | **Noto Sans Devanagari**; **Anek Devanagari** 600 for titles                    | Clear matras and conjuncts; Anek matches its Latin; free |
| Numbers    | DM Sans with `fontVariant: ['tabular-nums']`                                    | Counts and dates don't jump as they change               |

Fonts are bundled in the app (`expo-font`) and self-hosted on the web; no network font loading.

The website has had its own look since 23 Dec 2026: Anek for headlines, DM Sans for text, cards with a thin edge, and one green (`apps/web/app/globals.css`, `src/components/ui.tsx`). The drawings in `Designs/Web - ...` are older.

### 3.2 Type scale (Standard Mode, sizes in dp / px)

| Token       | Size / line | Weight | Tracking | Use                                                  |
| ----------- | ----------- | ------ | -------- | ---------------------------------------------------- |
| `metric-xl` | 42 / 48     | 600    | -1.5%    | Hero number (days left on item detail)               |
| `metric-l`  | 28 / 34     | 600    | -1%      | Stat tiles ("12 expiring")                           |
| `display`   | 26 / 32     | 600    | -1%      | Page titles ("Items", "Calendar")                    |
| `title`     | 18 / 24     | 600    | -0.5%    | Section titles, sheet titles                         |
| `headline`  | 16 / 22     | 600    | 0        | Card titles, item name on detail                     |
| `body-l`    | 15 / 22     | 500    | 0        | Item names in lists, button labels                   |
| `body`      | 14 / 20     | 400    | 0        | Default text                                         |
| `label`     | 13 / 18     | 500    | 0        | Chips, tab labels, field labels                      |
| `caption`   | 12 / 16     | 400    | 0        | Secondary lines ("Croma · 28 Nov 2026")              |
| `micro`     | 11 / 14     | 500    | +1%      | Badges, delta chips; never for important information |

These are the app's sizes since 23 Dec 2026 (`phoneType` in `packages/tokens`), made for a phone 360 dp wide, the common width in India; the drawings in `Designs/` are larger. The sides of a screen are 16 dp, buttons and fields 48 dp high.

### 3.3 Hindi adjustments

- Same sizes, **line height +4** (Devanagari needs room above and below for matras).
- No negative tracking on Devanagari.
- Mixed text (Hindi with English brand names, "LG वॉशिंग मशीन") uses Noto Sans Devanagari, which includes Latin glyphs, so baselines line up.
- Allow labels to wrap to 2 lines; never truncate a Hindi button label.

### 3.4 Simple Mode

All text tokens × 1.2 (body becomes 17), minimum weight 500 for body, and line height × 1.05. Larger was tried on a phone and was too much (23 Dec 2026); "Make text bigger" in Help adds 15% a step.

### 3.5 Theme and language work independently

Theme (light, dark, high contrast) and language (English, Hindi) are two separate settings, and every combination must work on every screen. A user can switch language in light or dark mode, and switch theme in either language, without restarting the app.

|                   | English                                | Hindi                                                                            |
| ----------------- | -------------------------------------- | -------------------------------------------------------------------------------- |
| **Light**         | Default designs                        | "- Hindi" designs                                                                |
| **Dark**          | "- Dark" designs                       | Hindi strings with dark tokens (no separate mockups; built by combining the two) |
| **High contrast** | Light designs with section 2.3 changes | Same, with Hindi strings                                                         |

Rules for development:

- Colours come only from theme tokens (section 9); text comes only from i18n string keys. No screen hard-codes a colour or a string, so any theme can pair with any language.
- Layouts are designed for the longer Hindi strings: labels wrap to two lines instead of truncating, and buttons grow in height, not width.
- Typography switches by language, not theme: Anek for large headings, DM Sans for English text and Noto Sans Devanagari for Hindi text, with the section 3.3 line-height and tracking rules in both themes.
- Status colours, the brand gradient and white text on the gradient are identical in every language.
- Theme follows the system by default (FR-SET-3); language is chosen on the Welcome screen and in Settings (FR-AUTH-2). Both changes apply instantly.
- Test every P0 screen in all four main combinations: light English, light Hindi, dark English, dark Hindi.

## 4. Layout, spacing, shape and depth

### 4.1 Spacing (4 dp base)

| Token      | Value | Use                                |
| ---------- | ----- | ---------------------------------- |
| `space-1`  | 4     | Icon to text in chips              |
| `space-2`  | 8     | Inside tight groups                |
| `space-3`  | 12    | Gap between cards in a list        |
| `space-4`  | 16    | Inner tile padding                 |
| `space-5`  | 20    | Screen side padding, card padding  |
| `space-6`  | 24    | Between sections                   |
| `space-8`  | 32    | Above page titles                  |
| `space-10` | 40    | Bottom clearance above the tab bar |

Screen layout: 20 dp side padding; content max width 560 dp on tablets; the floating tab bar sits 16 dp above the bottom safe area, and lists get 104 dp bottom padding so the last card isn't hidden.

### 4.2 Corner radius

| Token         | Value | Use                                           |
| ------------- | ----- | --------------------------------------------- |
| `radius-sm`   | 12    | Small tiles, thumbnails                       |
| `radius-md`   | 16    | Inputs, inner tiles, day chips                |
| `radius-lg`   | 24    | Cards                                         |
| `radius-xl`   | 32    | Bottom sheet top corners, tab bar             |
| `radius-pill` | 999   | Buttons, chips, segment control, icon buttons |

### 4.3 Depth

| Level | Style                                      | Use                                         |
| ----- | ------------------------------------------ | ------------------------------------------- |
| 0     | Flat: white card on grey canvas, no shadow | Cards (as in the references)                |
| 1     | `0 2 8 rgba(17,18,20,0.06)`                | Cards on a white background (web dashboard) |
| 2     | `0 8 24 rgba(17,18,20,0.18)`               | Floating tab bar, floating + button         |
| 3     | `0 -8 32 rgba(17,18,20,0.16)`              | Bottom sheets                               |

Dark theme uses no shadows; depth comes from the lighter `surface` and `surface-2` steps.

### 4.4 Icons and imagery

- **Icons:** Lucide, outline, 1.75 px stroke; 24 dp in buttons and tab bar, 20 dp in chips and rows. Filled versions only for the active tab.
- **Category icons:** soft 3D-style illustrations (like the reference category grid) for Appliances, Electronics, Vehicle, Furniture, Gadgets, Home services, Insurance, Documents. Commission or create originals; don't reuse the reference app's artwork.
- **Item photos:** the user's own photo, or the category illustration as a placeholder. No stock photos of people anywhere in the app.
- **Brand logos** (store or brand names) are shown as text, not logos, unless we have rights to use them.

### 4.5 Motion

| Motion                                                                   | Duration                             | Easing      |
| ------------------------------------------------------------------------ | ------------------------------------ | ----------- |
| Press feedback (scale 0.97)                                              | 100 ms                               | ease-out    |
| Tab pill slide                                                           | 240 ms                               | ease-out    |
| Switches and the segmented bar slide                                     | 160 to 200 ms                        | ease-out    |
| Cards close the gap after one is archived or filtered out                | 220 ms                               | linear      |
| Sheet open                                                               | 280 ms, the dimming fades            | ease-out    |
| Coverage bars fill on first view                                         | 420 ms, 20 ms stagger per bar        | ease-out    |
| Parts of a screen coming in                                              | 280 ms, 45 ms apart, at most 7 steps | ease-out    |
| Between screens; between tabs                                            | the phone's slide; a short shift     |             |
| Loader (the bill mark in a turning ring)                                 | 1 s a turn                           | linear      |
| Logo and tagline after logging in or setting up, while Home loads behind | 2 s, at most 3 s                     | fades out   |
| Success check                                                            | 400 ms draw                          | ease-in-out |

All motion is disabled or reduced to fades when the system "reduce motion" setting is on.

## 5. Components

Each component lists its parts, sizes and states. Sizes are Standard Mode; Simple Mode scales text 1.25 and touch targets to at least 56 dp.

### 5.1 App header

- Large title (`display`) left-aligned, 32 dp below the status bar.
- Up to two **round icon buttons** on the right (48 dp, `surface` fill on `canvas`, 24 dp icon): Search, Notifications (with an 8 dp brand dot when unread), or Add.
- On scroll, the title shrinks into a 56 dp compact bar with `headline` text, and the buttons stay in reach (`src/ui/ShrinkHeader.tsx`, on the tabs).

### 5.2 Floating tab bar

- Pill-shaped, `ink-900`, radius 32, height 72, 16 dp from the screen edges and the safe area, depth 2.
- Four tabs: **Home, Items, Calendar, Family.** Inactive: 24 dp white icon at 70% opacity, no label. Active: white pill (radius 999, 48 dp tall) with ink icon and `label` text.
- **Add** button: a separate 56 dp round brand-gradient button with a white "+" icon, floating just right of the bar (like the EV reference's round search button).
- Simple Mode: the bar shows all labels and only three tabs (Home, My things, Help); Add moves to a large button on Home.

### 5.3 Buttons

| Variant     | Fill                   | Text          | Use                                                   |
| ----------- | ---------------------- | ------------- | ----------------------------------------------------- |
| Primary     | `ink-900`              | White         | The one main action (Save, Next, Share claim kit)     |
| Secondary   | `surface`, 1 px `line` | `ink-900`     | Cancel, Back                                          |
| Tonal       | `brand-50`             | `brand-700`   | Helpful extras ("Add to calendar", "Improve with AI") |
| Ghost       | None                   | `brand-600`   | Inline links ("See all")                              |
| Destructive | `expired-50`           | `expired-700` | Delete, Leave family                                  |

Sizes: L 56 dp (screen footers, `body-l` 600), M 48 dp, S 40 dp (inside cards). Full pill radius. States: pressed (scale 0.97, 8% darker), disabled (40% opacity, still readable), loading (spinner replaces label, width fixed).

Footer pattern from the booking reference: Secondary and Primary side by side (1:1), or Primary alone at full width.

### 5.4 Segmented control and chips

- **Segmented control:** pills in a row; selected = `ink-900` fill with white text, others = `surface` with ink text. Height 44. Used for Items filters: All · Expiring · Covered · Expired.
- **Filter chip:** 36 dp, `surface`, icon + label + optional chevron or ×; selected = `brand-50` with `brand-700`.
- **Status chip:** 28 dp, status `-50` fill, status text colour, leading 8 dp dot, words always shown ("Covered", "12 days left", "Expired").
- **Delta chip:** 22 dp, small pill on stat tiles ("+3 this month"), status colours.
- **Plan badge:** `highlight-400` pill with ink star icon and "Plus" or "Family".

### 5.5 Cards

| Card                            | Contents                                                                                                     | Reference look                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| **Base card**                   | `surface`, radius 24, padding 20                                                                             | All references                                      |
| **Stat tile**                   | Caption label + icon top, `metric-l` number, caption or delta chip below; 2 per row                          | Metrics "Public Messages Sent", EV "Battery 80/100" |
| **Item card**                   | 56 dp photo (radius 16), name (`body-l`), store · date (`caption`), status chip, mini Coverage Bars at right | EV recommendations rows                             |
| **Attention card**              | Icon in a 40 dp `surface-2` circle, title, one-line reason, amber or red dot top-right, chevron              | EV "Cooling system inspection"                      |
| **Next due card**               | Item or renewal, then a divider, then two columns: "Date" and "Days left" with icons                         | Booking "Upcoming appointments"                     |
| **Coverage card** (item detail) | Coverage name, provider, linear time-left bar with % and dates, expandable terms                             | EV diagnostic HVAC card                             |
| **Hero card**                   | Brand gradient, white text, big number (e.g. "₹4,82,300 of things protected")                                | Booking "Monday 21 Jan" tile                        |

### 5.6 Coverage Bars (signature component)

A row of vertical rounded bars showing coverage time left, like the EV battery screen.

- 20 bars (detail) or 10 bars (mini, in lists). Bar width 6 dp, gap 6 dp, height 64 dp (detail) or 20 dp (mini), radius 3.
- Filled bars = share of coverage time left (rounded up). Filled colour by status: `covered-dot`, `expiring-dot` or `expired-dot`. Empty bars: `line` (light) or `surface-2` (dark).
- Beside it: `metric-xl` days left ("723 days") and caption "Covered until 27 Nov 2028".
- Accessibility label: "Warranty: 723 days left, until 27 November 2028, 99 percent remaining."
- Example data across the designs assumes today is 5 Dec 2026: the LG washing machine was bought 28 Nov 2026 with a 2-year warranty, so 723 of 730 days remain and all 20 bars are filled. Days left is always `ends_on − today` (27 Nov 2028 − 5 Dec 2026 = 723, counting 29 Feb 2028), the same rule that gives the fridge 20 days. Use an older item (for example the Samsung fridge, 20 days left) to show a partly filled or amber meter.

### 5.7 Linear time-left meter

Track `surface-2`, height 12 dp, radius 999. The fill uses the time-left gradient clipped to the remaining share, with a 2 dp ink tick at "today". Used inside coverage cards and on the web dashboard.

### 5.8 Calendar month

- Card with month name and a "This month" dropdown (like the reference).
- 7 columns, Monday first; day cells 40 dp circles.
- Today: brand gradient fill with white number. Selected day: `ink-900` fill with white number.
- Days with events: 6 dp dot under the number in the most urgent status colour; up to 3 dots.
- Below: "Due on 16 Dec" list of next-due cards with dark date pills on the right ("16 Dec").

### 5.9 Day strip

From the booking reference: horizontally scrolling chips (64 × 88 dp, radius 16) with weekday, date and a count ("2 due"). Selected = brand gradient with white text. Used for "This week" on Home in Standard Mode.

### 5.10 Lists and rows

- Row height 64 dp (two lines) or 56 dp (one line); 40 dp leading icon or avatar; trailing value or chevron; divider inset 72 dp.
- Swipe actions only in Standard Mode, and always duplicated on the card's own page (`src/ui/SwipeRow.tsx`): items have Edit and Archive, renewals Edit and Mark renewed. Archive and Mark renewed offer Undo.

### 5.11 Inputs

- Filled style: `surface-2`, radius 16, height 56, label above in `label` (never placeholder-only).
- Focus: 2 dp `brand-600` border. Error: 2 dp `expired-dot` border plus `caption` message with an icon.
- Date fields open a sheet with a calendar; money fields show "₹" prefix and Indian grouping.
- AI-filled fields show a small sparkle icon; low-confidence ones get an amber outline and the hint "Please check".

### 5.12 Sheets, dialogs, toasts

- **Bottom sheet:** radius 32 top, 36 × 4 dp handle, `title` heading, close button (48 dp round) top-right. Used for Add menu, filters, confirmations.
- **Dialog:** only for destructive confirmation; two buttons, the destructive one on the right.
- **Toast:** `ink-900` pill at the top, white text, optional action ("Undo"), 4 seconds.

### 5.13 Success and empty states

- **Success sheet:** 64 dp brand-gradient circle with white check, `title` ("Claim kit ready"), one `body` line, a tonal action, a summary card, then the primary button (as in "Booking confirmed").
- **Empty state:** category illustration, one line saying what goes here, one primary button ("Add your first bill").

### 5.14 Family avatars

Initials in 40 dp circles with soft category colours, overlapping stacks of up to 3 plus "+2". Photos only if the user sets one.

## 6. Screens

### 6.0 Launch, sign-in and onboarding

Order: Welcome → Sign up or Log in → Verify email → Your name (needed) → Choose mode → What do you own → Allow notifications → Home. No tab bar on any of these.

| Screen                        | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Welcome since 23 Dec 2026** | Logo and name, language switch, the website's headline, and its demo of the four steps (scan, filled in, reminder, claim) playing on a green card. It replaced Launch and the older Welcome described below.                                                                                                                                                                                                                                                                                                        |
| **Launch** (removed)          | Full-bleed brand gradient with a faint dot pattern. Soft 3D household objects (fridge, phone, invoice; washing machine, scooter, shield) partly cropped at the top and bottom corners, each with a small glass chip ("Covered", "723 days", "Renews 16 Dec"). Centre: 88 dp white logo tile with the green receipt-and-check mark, "Sambhal" wordmark, tagline "सब संभाल के रखें।" / "Every bill, warranty and renewal – safely kept." Bottom: white pill "Get started →" (green label) and "Already a member? Log in". |
| **Launch motion**             | Objects fly in from their nearest corner (600 ms spring, 60 ms stagger); logo scales 0.6 → 1 with a 400 ms fade; tagline fades up 300 ms later; button slides up last. Reduce motion: fade only.                                                                                                                                                                                                                                                                                                                    |
| **Welcome**                   | Language pill EN / हिं at top right; gradient illustration card; title "Every bill, warranty and renewal. Safely kept."; three value rows; "Get started" primary and "I already have an account · Log in".                                                                                                                                                                                                                                                                                                           |
| **Sign up / Log in**          | "Create your account" or "Welcome back"; Continue with Google; "or"; email field and "Send me a code"; terms links; switch link at the bottom. No passwords. Phone OTP is P2 and not shown.                                                                                                                                                                                                                                                                                                                         |
| **Verify email**              | Six 56 dp code boxes, focused box with a 2 dp green border, "Resend code in 0:42", "Verify" primary.                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Choose mode**               | Step 1 of 3. Standard and Simple cards with mini previews; "You can change this anytime in Settings."                                                                                                                                                                                                                                                                                                                                                                                                               |
| **What do you own**           | Step 2 of 3. 3-column grid of category tiles (fridge, AC, washing machine, TV, phone, laptop, car, bike, water purifier, inverter, health insurance, other); selected tiles get a 2 dp green border and check.                                                                                                                                                                                                                                                                                                      |
| **Allow notifications**       | Step 3 of 3. Bell illustration, three example reminders, quiet hours note, "Allow notifications" primary and "Not now".                                                                                                                                                                                                                                                                                                                                                                                             |

### 6.1 Home

```text
┌──────────────────────────────────────┐
│ Namaste, Amit                (🔍)(🔔)│  display, round buttons
│ ┌──────────────────────────────────┐ │
│ │ ▓▓ Brand gradient hero          │ │  white text
│ │ 38 things protected              │ │  metric-l
│ │ ₹4,82,300 total value            │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────┐ ┌──────────────┐   │  stat tiles
│ │ Expiring     │ │ Renewals due │   │
│ │ 3   ● amber  │ │ 2  this month│   │
│ └──────────────┘ └──────────────┘   │
│ Needs attention (3)        See all › │
│ ┌──────────────────────────────────┐ │
│ │ (❄) Return window closes today  ●│ │  attention card, red dot
│ │     boAt Airdopes · Amazon       │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ (🛡) Car insurance in 11 days   ●│ │  amber dot
│ └──────────────────────────────────┘ │
│ This week   [Sat 5][Sun 6][Mon 7]…   │  day strip
│                                      │
│ ╭────────────────────────────────╮(+)│  floating tab bar + add
│ │ (Home)  ▢   ▦   ☺             │   │
│ ╰────────────────────────────────╯   │
└──────────────────────────────────────┘
```

### 6.2 Items

- Header "Items" with Search and Add.
- Segmented control: All · Expiring · Covered · Expired.
- Filter chips: Category, Room, Vault (Me / Family).
- Item cards grouped by room or category (sorted by price: one list, no groups); mini Coverage Bars on each.

### 6.3 Item detail

```text
┌──────────────────────────────────────┐
│ (←)   LG Washing Machine      (⋯)    │
│        FHM1408BDL                     │
│      [ item photo on canvas ]         │  hero, like EV car image
│ ┌──────────┐┌──────────┐┌──────────┐ │  stat row, like doctor profile
│ │ Bought   ││ Price    ││ Store    │ │
│ │ 28 Nov 26││ ₹32,990  ││ Croma    │ │
│ └──────────┘└──────────┘└──────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ Warranty                 Covered │ │
│ │ ▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮  723 days  │ │  Coverage Bars
│ │ Covered until 27 Nov 2028        │ │
│ └──────────────────────────────────┘ │
│ Motor (part) ████████████░ 9 yrs left │  coverage card, linear meter
│ Documents   [Invoice] [Warranty card] │
│ Service history                    ›  │
│ ┌──────────────────────────────────┐ │
│ │        Claim warranty            │ │  primary button
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
```

### 6.4 Add flow

1. **Add sheet:** Scan · Upload · Type it in · Voice (Plus) · "Forward bills" card with two rows: Email (the address with Copy) and WhatsApp (Sambhal's number with "Open WhatsApp", or "Connect WhatsApp" before the number is linked).
2. **Scanner** (native).
3. **Review:** document preview on top (pinch to zoom), fields below, AI sparkle and amber "Please check" hints, warranty suggestion chips ("1 year", "2 years", "Custom").
4. **Success toast** with "Add reminder for return window?" when the store is an online retailer.
5. **Duplicates** (FR-CAP-9), two cases:
   - _Same details, different file_ (store, date and amount match a saved bill): "Duplicate warning" sheet with Discard new · Open saved item · Save anyway.
   - _Exact same file_ (same SHA-256 in the vault): "Duplicate warning - Same file" sheet with Open saved item · Discard new, and **no** Save anyway. The database keeps one copy of a file per vault (02_DB_DESIGN.md, `documents_dedupe`), so a second copy can't be saved.

### 6.5 Claim Mode (three steps, like the booking flow)

| Step                | Screen                                                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1. What happened    | Coverage status card on top; fault chips ("Not starting", "Noise", "Leaking", "Other"); optional photo; short text                     |
| 2. Review claim kit | Summary card (item, serial, bought, covered until), document checklist with toggles, message preview (editable), language toggle EN/HI |
| 3. Send             | Success sheet "Claim kit ready", tonal "Add follow-up reminder", buttons: WhatsApp · Email · Call · Share PDF                          |

Footer on steps 1 and 2: Cancel (secondary) + Next (primary).

### 6.6 Calendar

Calendar month card (5.8), then "Due on <date>" list. A segmented control switches between Month and List.

### 6.7 Family

Vault card with member avatars, plan badge, "Invite" tonal button; members list with role and "Gets reminders" switch; shared items count; Simple Mode members marked "Helped by Amit".

**No vault yet** ("Family - No vault"): what a family vault gives, then "Create a family vault" (Family plan; opens the Paywall) and "Join with an invite" (free on every plan). During the closed beta "Create a family vault" is free and says so; the plan badge, price and Paywall come with paid plans.

### 6.8 Settings

Grouped list: Profile · Language (English / हिंदी) · Mode (Standard / Simple) · Theme · Reminders and quiet hours · App lock · Forwarding (email address, WhatsApp number with Unlink) · Privacy and consents · Export my data · Plan · Help · Delete account.

### 6.9 Paywall, Your plan and Notifications

**Paywall** (`/plans`): brand gradient header with white text; monthly / yearly control, yearly picked first; three plan cards (Free, Plus, Family) with what a year saves worked out from the prices; a list of what the picked plan has; primary "Continue". Until the Play Store payment is connected (`PAYMENT_OPEN` in `features/plans/prices.ts`), an amber box says payment isn't open yet and Continue repeats it. Renewal terms and "Restore purchases" come with the payment.

**Your plan** (`/settings/plan`): gradient card with the plan, meters for items backed up, storage and forwarded bills, "See plans". "Manage in Play Store" comes with the payment.

**Notifications** (`/notifications`, the bell on Home): the last 30 days under Today, Yesterday and Earlier: reminders whose time has come, forwarded bills to review, and what the family added. A green dot marks what is new; opening it or "Mark all read" clears it, on this phone only.

### 6.10 Simple Mode Home

```text
┌──────────────────────────────────────┐
│ Namaste, Sunita ji                   │  display × 1.25
│ ┌──────────────────────────────────┐ │
│ │ (+)  Add a bill                  │ │  72 dp buttons, label + icon
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ (▦)  My things                   │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ (🛠)  Something broke            │ │  opens Claim Mode
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ (?)  Help / Call Amit            │ │  calls the managing member
│ └──────────────────────────────────┘ │
│ Coming up                            │
│ Fridge warranty ends in 20 days  ●   │
│ ╭──────────────────────────────────╮ │
│ │ Home   My things   Help         │ │  labels always visible
│ ╰──────────────────────────────────╯ │
└──────────────────────────────────────┘
```

Every Standard feature stays reachable under "My things" → item → actions, and under "More".

**Help with no helper:** "Help / Call Amit" needs a family member who manages the account (FR-FAM-5, beta). Until someone does, the first Help card is "Ask family to help" (invite someone) and the questions list gains "Write to Sambhal support" ("Simple Mode - Help (no helper)"). This is the MVP state for every Simple Mode user.

### 6.11 Web dashboard

- Left sidebar on desktop (Items, Calendar, Family, Settings); same tokens as the app. All four are built, with Get the app beside them (23 Dec 2026).
- Items table with status chips and a detail panel on the right.
- "Get the app" card with Play Store and App Store buttons where a phone-only feature is needed (scanning, reminders, plans).
- Light and dark: follows the system until somebody uses the switch in the header.
- **Add item** ("Web - Add item"): optional bill upload (PDF/JPG/PNG/WebP, 20 MB), the same fields as Manual entry, vault picker, warranty chips with the computed end date, a preview card, and a note that reminders are set and changed in the app (FR-WEB-3, FR-WEB-5).
- **Public pages** (FR-WEB-1, needed for beta and the Play listing): "Web - Privacy policy" is the layout for privacy, terms and support (side menu, "In short" summary, numbered sections, grievance contact); "Web - Delete account" works without the app (what happens, family-vault owner transfer, export first, type DELETE, confirm). Legal text is a placeholder until it is reviewed.

### 6.12 Other P0 screens

| Screen                   | Contents                                                                                                                                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **App locked**           | Logo, "Sambhal is locked", 72 dp fingerprint button on `brand-50`, "Use phone PIN instead", auto-lock note.                                                                                                                                                                                      |
| **Search**               | Focused pill search field with Cancel; chips All · Items · Documents · Renewals; grouped results with the match highlighted, including matches in bill text; "Works offline" caption.                                                                                                            |
| **Renewal detail**       | Status chip and big days-left number, linear meter, provider / policy / premium / repeat rows, reminder chips with Edit, documents, history; footer Snooze + "Mark as renewed".                                                                                                                  |
| **Claim tracking**       | Vertical timeline: Claim kit sent → Technician visited → Resolved (or Rejected); complaint number with copy; notes; "Add update" and "Mark resolved".                                                                                                                                            |
| **Privacy and consents** | Separate switches for AI reading of bills, bill forwarding (email and WhatsApp) and usage analytics, each with a plain-language line; Export my data; Delete account ("Erased within 30 days").                                                                                                  |
| **Settings - App lock**  | "Lock Sambhal" switch; unlock with fingerprint or face (phone PIN as fallback) or phone PIN only; lock after Right away / 1 / 5 (default) / 15 minutes; hide screen in recent apps; note that the phone PIN always unlocks (FR-AUTH-6).                                                          |
| **Free limit reached**   | Sheet shown when a Free user saves item 11: "Saved on this phone only", the item with a "Not backed up" chip, what still works (reminders on this phone), what happens next, See plans / Not now. Items over the limit keep a "Not backed up" chip on their card (03_API_DESIGN.md section 4.1). |

## 7. Accessibility

- [ ] WCAG 2.2 AA contrast for all text (section 2.5); 3:1 for icons, dots, borders and focus rings
- [ ] Touch targets 48 dp minimum (56 dp in Simple Mode); 8 dp between targets
- [ ] Every status has words and an icon, not colour alone
- [ ] TalkBack and VoiceOver labels on every control; charts have text summaries
- [ ] Font scaling to 200% without clipping; layouts switch to one column when needed
- [ ] Focus order follows reading order; visible 2 dp focus ring on web and with keyboards
- [ ] Reduce motion respected; no flashing
- [ ] Haptics never carry information alone
- [ ] Forms show errors in text next to the field and announce them

## 8. Content and voice

| Rule                    | English                                                | Hindi                                          |
| ----------------------- | ------------------------------------------------------ | ---------------------------------------------- |
| Plain words, not jargon | "Warranty ends in 12 days"                             | "वारंटी 12 दिन में खत्म होगी"                      |
| Say what to do          | "Add the bill so you can claim later"                  | "बिल जोड़ें ताकि बाद में क्लेम कर सकें"                 |
| Friendly, not cute      | "Done. We'll remind you on 20 Nov."                    | "हो गया। हम 20 नवंबर को याद दिलाएँगे।"            |
| No blame in errors      | "Couldn't upload. We'll try again when you're online." | "अपलोड नहीं हो सका। इंटरनेट आने पर फिर कोशिश करेंगे।" |

- Respectful address in Hindi ("आप"), and "ji" after names in Simple Mode greetings.
- Dates as "27 Nov 2028" / "27 नवं 2028"; money as "₹32,990" with Indian grouping (₹4,82,300).
- Keep common English loanwords Hindi users already use ("बिल", "वारंटी", "क्लेम", "सर्विस").
- Hindi strings must be reviewed by a native speaker before release.

## 9. Design tokens (source of truth)

`packages/tokens/src/tokens.ts` holds this block as written and feeds the Tailwind preset used by NativeWind (app) and Tailwind (web). `packages/tokens/src/themes.ts` builds the full light, dark and high-contrast palettes from it (adding the dark values this block doesn't list), and `tokens.test.ts` checks the section 2.5 contrast ratios.

```ts
export const color = {
  light: {
    canvas: '#F3F3F1',
    surface: '#FFFFFF',
    surface2: '#F7F7F5',
    line: '#E6E6E3',
    lineStrong: '#8C9097',
    ink900: '#111214',
    ink600: '#5B5F66',
    ink400: '#686C74',
    brand50: '#E3F4EF',
    brand600: '#0E7C6B',
    brand700: '#0A6457',
    gradientBrand: ['#23854A', '#0F6B3A'], // white text on it
    covered50: '#E3F5E8',
    covered600: '#1F7A43',
    coveredDot: '#2E9D57',
    expiring50: '#FFF1DA',
    expiring700: '#8A5300',
    expiringDot: '#B87500',
    expired50: '#FDE7E5',
    expired700: '#B3261E',
    expiredDot: '#E5483B',
    info600: '#2457C5',
    highlight400: '#F5B400',
    overlay: 'rgba(17,18,20,0.45)',
  },
  dark: {
    canvas: '#0F1011',
    surface: '#1A1B1D',
    surface2: '#232427',
    line: '#2E3033',
    ink900: '#F2F2F0',
    ink600: '#A3A6AB',
    brand: '#3DD6AE',
    covered: '#5CCB7E',
    expiring: '#F2B24C',
    expired: '#FF7A6E',
    tabbar: '#000000',
    primaryButton: '#F2F2F0',
    primaryButtonText: '#111214',
  },
} as const;

export const radius = { sm: 12, md: 16, lg: 24, xl: 32, pill: 999 } as const;
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const;

export const type = {
  metricXl: { size: 56, line: 60, weight: '600', tracking: -0.015 },
  metricL: { size: 40, line: 44, weight: '600', tracking: -0.01 },
  display: { size: 34, line: 40, weight: '600', tracking: -0.01 },
  title: { size: 24, line: 30, weight: '600', tracking: -0.005 },
  headline: { size: 20, line: 26, weight: '600', tracking: 0 },
  bodyL: { size: 17, line: 24, weight: '500', tracking: 0 },
  body: { size: 16, line: 24, weight: '400', tracking: 0 },
  label: { size: 14, line: 20, weight: '500', tracking: 0 },
  caption: { size: 13, line: 18, weight: '400', tracking: 0 },
  micro: { size: 12, line: 16, weight: '500', tracking: 0.01 },
} as const;

export const hindi = { lineHeightAdd: 4, tracking: 0 } as const;
export const simpleMode = { textScale: 1.25, lineScale: 1.2, minTarget: 56 } as const;

export const elevation = {
  0: 'none',
  1: '0 2 8 rgba(17,18,20,0.06)',
  2: '0 8 24 rgba(17,18,20,0.18)',
  3: '0 -8 32 rgba(17,18,20,0.16)',
} as const;

export const motion = {
  press: { duration: 100, scale: 0.97 },
  sheet: { open: 300, close: 220 },
  bars: { duration: 600, stagger: 20 },
} as const;
```

## 10. Design deliverables checklist

- [ ] Figma (or Penpot) library with the tokens and components above, light and dark (the Google Stitch project is used instead for now)
- [x] Every MVP screen in English and Hindi, plus dark (Stitch and `Designs/`); Simple Mode as three screens plus the scaling rules in 3.4
- [ ] App icon and logo: a rounded square in the brand gradient, or white with a green mark (as on the launch screen), (for example a folded receipt with a check); test at 48 px
- [ ] Original category illustrations (8)
- [ ] Store screenshots in English and Hindi
- [x] Prototype of the three key flows (add a bill, claim, invite family) for beta testing (`prototype/`)
