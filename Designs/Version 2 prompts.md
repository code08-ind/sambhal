# Stitch prompts: file backup and version 2

Written 19 December 2026. Batches 1 to 8 are designed and built. Batch 9 (added 23 December) is not designed yet. The screens for paid plans (Paywall, Manage plan, Free limit reached) already exist.

## How to use these

1. Open the Sambhal project in the Stitch website, with the design system **Calm Paper** selected.
2. For each batch, paste its three prompts in order: **English**, **Hindi**, **Dark**. Wait for each to finish before the next.
3. Count the screens. If Stitch leaves one out, paste that screen's own prompt from "One screen at a time" at the end of this file.
4. Check the names match: Claude finds the screens by name. Then tell Claude the batch is ready.

Example data, the same as every other screen: today is 5 Dec 2026, the user is Amit Garg, amit.k@gmail.com, +91 98765 43210.

## Batch 1: Bill file backup

Built first, right after the review and the security check. Bills are on one phone only until this exists. 4 screens.

**1. English**

```text
Create 4 separate screens for the Sambhal app. Make every screen listed, one frame each, and name each frame exactly as written before the colon.

Rules for all of them: design system Calm Paper, light theme, English, mobile 390 px wide unless a screen says otherwise. "Back button" means a round white button at the top left with the title beside it. White rounded cards on the pale grey page, Lucide line icons, black pill for the main button. No bottom tab bar. Use the words and numbers exactly as given. Don't add other sections.

SCREEN 1 - Settings - Backup: Back button, title "Backup". Brand-gradient card (green #23854A to #0F6B3A, solid white text) with a cloud-check icon: "44 of 46 bills backed up", "38 things are safe · last checked 2 minutes ago". White card "Storage": a thin single-colour green bar about one fifth full, "212 MB of 1 GB used", grey line "Photos are made smaller before they are backed up". White card with two switch rows: "Back up on Wi-Fi only" (on), hint "Saves mobile data"; "Keep all bills on this phone" (off), hint "Off: older bills download when you open them". White card "Waiting to back up" with two rows, each with a file icon: "Invoice · Havells Room Heater" and "Job sheet · LG Washing Machine", both with grey "Waiting for Wi-Fi". Tonal green pill button "Back up now". No tab bar.

SCREEN 2 - Item Detail - Document states: The Documents card from Item Detail, shown large on an otherwise plain page titled "LG Washing Machine" with a round white back button. Card title "Documents", five rows, each with a file or photo icon on the left and a status on the right: "Invoice · PDF · 1 page" with a small green cloud-check icon; "Warranty card · JPG" with a thin circular progress ring and "60%"; "Job sheet · PDF" with a grey clock icon and "Waiting for Wi-Fi"; "Photo · JPG" with a grey download icon and "On backup, tap to open"; "Manual · PDF · 12 pages" in pale red with an alert icon, "Couldn't back up" and a green text button "Try again". Below the rows a tonal button "Add a bill or photo" with a paperclip icon.

SCREEN 3 - New phone - Bringing back your bills: Full screen, no header. Centre illustration: a phone with two bills flying into it, soft green. Title "Bringing back your things". Text "38 things are ready. Your bills are downloading: 12 of 46." Single-colour green progress bar about a quarter full. White card with three lines and icons: green tick "Things and warranties", green tick "Reminders", spinner "Bills and photos". Grey small text "You can start using Sambhal now. The rest downloads by itself." Black full-width pill "Go to Home".

SCREEN 4 - Storage full: Bottom sheet over a dimmed Home screen, grab handle and round close button. Amber cloud-alert icon in a pale amber circle. Title "Backup storage is full". Text "New bills are saved on this phone only. If you lose it, they are lost too." Single-colour amber bar, full, with "1 GB of 1 GB used". Two rows with icons: "See the largest files" (chevron), "See plans" (chevron, small yellow Plus badge). Black pill "Make space", text button "Not now".
```

**2. Hindi**

```text
Now make a Hindi copy of each of the 4 screens you just made, light theme, 4 new frames. Name each one as the original with " - Hindi" added. Same layout, icons and numbers. Use simple everyday Hindi (Devanagari), as families speak it. Keep brand names, web addresses, PDF, SMS and WhatsApp in Latin letters, keep digits 0-9 and the ₹ sign, and use short Hindi months, like "25 दिसं 2026". The app's name is "संभाल". Let buttons grow if the words are longer; never cut text off.
```

**3. Dark**

```text
Now make a dark copy of each of the 4 English screens, 4 new frames. Name each one as the original with " - Dark" added. Same layout and English words. Page #0F1011, cards #1A1B1D, text #F2F2F0, grey text #A3A6AB. The main button is light (#F2F2F0) with dark text. No shadows.
```

## Batch 2: Share a thing by link

A buyer or family member opens it in a browser, without the app. It stops working after 7 days. 6 screens.

**1. English**

```text
Create 6 separate screens for the Sambhal app. Make every screen listed, one frame each, and name each frame exactly as written before the colon.

Rules for all of them: design system Calm Paper, light theme, English, mobile 390 px wide unless a screen says otherwise. "Back button" means a round white button at the top left with the title beside it. White rounded cards on the pale grey page, Lucide line icons, black pill for the main button. No bottom tab bar. Use the words and numbers exactly as given. Don't add other sections.

SCREEN 1 - Share link - Create: Back button, title "Share by link", grey subtitle "Sony Bravia 55-inch TV". White preview card: TV icon, "Sony Bravia 55-inch TV", "Bought 9 Aug 2025 · Reliance Digital", green chip "8 months of warranty left". White card "What they can see" with switch rows: "Price paid" (off), "Service history" (on), "Serial number" (off) with hint "Only share this with someone you trust". White card "Link works for" with three choice pills: "1 day", "7 days" (selected, black), "30 days". Grey info tile with an eye-off icon: "Your name, address and phone number are never shown. Your bill isn't attached." Black full-width pill "Make link".

SCREEN 2 - Share link - Ready: Bottom sheet over the previous screen. Green tick in a pale green circle. Title "Your link is ready". Text "Anyone with this link can see it until 12 Dec 2026." Mono text tile "sambhal.in/s/7Kq2xV9m" with a copy icon. Three round icon buttons in a row with labels: "WhatsApp" (generic chat icon, not the logo), "Copy", "More". Black pill "Share", red text button "Stop sharing".

SCREEN 3 - Shared links: Back button, title "Shared links". Grey intro "You can stop a link at any time." White cards, one per link: 1) TV icon, "Sony Bravia 55-inch TV", "Works until 12 Dec 2026 · opened 3 times", green chip "On", red text button "Stop"; 2) scooter icon, "Honda Activa 6G", "Ended 20 Nov 2026", grey chip "Ended", green text button "Share again". Empty space below. No tab bar.

SCREEN 4 - Web - Shared item: Desktop web page, 1440 px wide. No login and no sidebar. Simple header: Sambhal logo left, English/हिंदी switch right. One centred column 720 px wide. White card: large TV icon tile, title "Sony Bravia 55-inch TV", grey "Model KD-55X74K", green chip "8 months of warranty left". Two tiles side by side: "Bought 9 Aug 2025, Reliance Digital" and "Warranty until 8 Aug 2027". Section "Service history": one row "12 Mar 2026 · Panel checked · Sony Service Centre · Under warranty". Grey line with a shield icon: "Details entered by the owner. Ask to see the bill before you pay, and check with the brand that the warranty passes on." Grey small "This link stops working on 12 Dec 2026" and a text link "Report this page". Below the card a slim green-tinted strip: "Keep your own bills and warranties safe" with a black pill "Get Sambhal".

SCREEN 5 - Web - Shared item (phone): The same public web page as "Web - Shared item" laid out for a phone browser, 390 px wide: one column, the two tiles side by side at half width each, the "Get Sambhal" strip at the bottom.

SCREEN 6 - Web - Link ended: Desktop web page, 1440 px wide. Same simple header. Centred: grey link-off icon in a circle, title "This link has ended", text "The owner stopped sharing it, or its time ran out. Ask them for a new one." Outline pill "What is Sambhal?".
```

**2. Hindi**

```text
Now make a Hindi copy of each of the 6 screens you just made, light theme, 6 new frames. Name each one as the original with " - Hindi" added. Same layout, icons and numbers. Use simple everyday Hindi (Devanagari), as families speak it. Keep brand names, web addresses, PDF, SMS and WhatsApp in Latin letters, keep digits 0-9 and the ₹ sign, and use short Hindi months, like "25 दिसं 2026". The app's name is "संभाल". Let buttons grow if the words are longer; never cut text off.
```

**3. Dark**

```text
Now make a dark copy of each of the 6 English screens, 6 new frames. Name each one as the original with " - Dark" added. Same layout and English words. Page #0F1011, cards #1A1B1D, text #F2F2F0, grey text #A3A6AB. The main button is light (#F2F2F0) with dark text. No shadows.
```

## Batch 3: "Is this covered?" (AI answers)

Answers come only from the thing's own warranty terms, with the exact words quoted. 5 screens.

**1. English**

```text
Create 5 separate screens for the Sambhal app. Make every screen listed, one frame each, and name each frame exactly as written before the colon.

Rules for all of them: design system Calm Paper, light theme, English, mobile 390 px wide unless a screen says otherwise. "Back button" means a round white button at the top left with the title beside it. White rounded cards on the pale grey page, Lucide line icons, black pill for the main button. No bottom tab bar. Use the words and numbers exactly as given. Don't add other sections.

SCREEN 1 - Ask - Start: Back button, title "Is this covered?", grey subtitle "LG Washing Machine". White card "We'll read" with two ticked rows: "Warranty card · JPG" and "Invoice · PDF", and a green text button "Add warranty terms". Label "Try asking" and four outline question chips, stacked: "Is the motor covered if it stops working?", "Who pays for the technician's visit?", "Does a power cut damage count?", "What do I need to make a claim?". Grey info tile with a shield icon: "An AI service reads these papers once to answer. They aren't kept or used to train AI." At the bottom a pill text field "Ask in English or Hindi" with a microphone icon and a round black send button. Small grey "18 questions left this month" and a yellow Plus badge at the top right.

SCREEN 2 - Ask - Covered: Same screen with an answer. Right-aligned grey bubble: "Is the motor covered if it stops working?" White answer card: green chip with a tick "Looks covered", text "Yes. The motor has its own 10-year warranty, until 27 Nov 2036. The first 2 years also cover the visit and labour." A quote block with a green left line: "The motor is warranted for a period of ten years from the date of purchase against manufacturing defects." and grey "Warranty card, page 1" with a chevron. Grey small text "This is guidance from your papers, not legal advice. The brand decides." Two buttons: black pill "Start a claim", outline pill "Ask another". Thumbs-up and thumbs-down icons, small. Text field at the bottom as before.

SCREEN 3 - Ask - Not covered: Same layout. Question bubble: "The cat chewed the pipe. Is it covered?" White answer card: red chip with a cross "Looks not covered", text "Damage by animals is left out of this warranty. You can still ask LG for a paid repair." Quote block: "This warranty does not cover damage caused by pests, animals, accident or misuse." with "Warranty card, page 2". Same disclaimer. Buttons: black pill "Find a service centre", outline pill "Ask another".

SCREEN 4 - Ask - Can't tell: Same layout. Question bubble: "Is the door seal covered?" White answer card: amber chip with a question mark "Your papers don't say", text "The warranty card doesn't mention the door seal. Ask LG before you pay for anything." No quote. Grey tile: "A clearer photo of the full terms helps. Add both sides of the card." Buttons: black pill "Add warranty terms", outline pill "Find a service centre".

SCREEN 5 - Add warranty terms: Back button, title "Warranty terms", grey subtitle "LG Washing Machine". Grey intro "The small print on the card or in the manual. It lets Sambhal answer what is covered." Two large tiles: "Scan the card" (camera icon, "Both sides") and "Choose a PDF" (file icon). White card with a tall filled text box labelled "Or paste the text", containing four lines of warranty text, counter "612 / 8000". Footer: outline pill "Cancel", black pill "Save".
```

**2. Hindi**

```text
Now make a Hindi copy of each of the 5 screens you just made, light theme, 5 new frames. Name each one as the original with " - Hindi" added. Same layout, icons and numbers. Use simple everyday Hindi (Devanagari), as families speak it. Keep brand names, web addresses, PDF, SMS and WhatsApp in Latin letters, keep digits 0-9 and the ₹ sign, and use short Hindi months, like "25 दिसं 2026". The app's name is "संभाल". Let buttons grow if the words are longer; never cut text off.
```

**3. Dark**

```text
Now make a dark copy of each of the 5 English screens, 5 new frames. Name each one as the original with " - Dark" added. Same layout and English words. Page #0F1011, cards #1A1B1D, text #F2F2F0, grey text #A3A6AB. The main button is light (#F2F2F0) with dark text. No shadows.
```

## Batch 4: Complaint when a claim is refused

The user edits and sends it themselves. Sambhal never sends it. 3 screens.

**1. English**

```text
Create 3 separate screens for the Sambhal app. Make every screen listed, one frame each, and name each frame exactly as written before the colon.

Rules for all of them: design system Calm Paper, light theme, English, mobile 390 px wide unless a screen says otherwise. "Back button" means a round white button at the top left with the title beside it. White rounded cards on the pale grey page, Lucide line icons, black pill for the main button. No bottom tab bar. Use the words and numbers exactly as given. Don't add other sections.

SCREEN 1 - Claim - Refused: Back button, title "Claim refused", grey subtitle "Samsung 253L Fridge". Pale red card with an icon: "Samsung refused this claim on 3 Dec 2026", "Complaint SR-4471023 · Reason: physical damage". White card titled "What you can do" with three numbered steps and icons: "1. Ask Samsung again in writing. We'll draft the letter.", "2. Call the National Consumer Helpline, 1915" with a phone icon, "3. File a case with the consumer commission" with an external-link icon. Black full-width pill "Draft a complaint" with a small sparkle icon; text button "Not now".

SCREEN 2 - Complaint - Details: Back button, title "Draft a complaint", grey "Step 1 of 2" and a two-part progress line, first part green. White card "What went wrong" with a tall filled text box: "The fridge stopped cooling on 28 Nov. The technician said the gas pipe was damaged, but nobody had moved the fridge." White card "What do you want?" with choice pills: "Free repair" (selected, black), "Replacement", "Refund". White card "Letter language": pills "English" (selected), "हिंदी". White card "Tone": pills "Polite", "Firm" (selected). Switch row "Include my name and phone number" (on). Grey AI note as on Ask. Black pill "Write the letter" with a sparkle icon.

SCREEN 3 - Complaint - Letter: Back button, title "Your letter", grey "Step 2 of 2", progress line fully green. Amber note tile: "Read it carefully and change anything that isn't right. It's a draft, not legal advice." White paper-like card with an editable letter: "To: Customer Care, Samsung India", "Subject: Refused warranty claim SR-4471023", three short paragraphs mentioning the 253L fridge bought on 26 Dec 2024 from Croma, the warranty until 25 Dec 2026 and the refusal on 3 Dec 2026, ending "Amit Garg". Pencil icon at the card's top right. Row of attached chips: "Invoice.pdf", "Claim timeline". Buttons: outline pill "Write again", black pill "Send". Grey small "Opens your email or WhatsApp. Sambhal doesn't send it for you."
```

**2. Hindi**

```text
Now make a Hindi copy of each of the 3 screens you just made, light theme, 3 new frames. Name each one as the original with " - Hindi" added. Same layout, icons and numbers. Use simple everyday Hindi (Devanagari), as families speak it. Keep brand names, web addresses, PDF, SMS and WhatsApp in Latin letters, keep digits 0-9 and the ₹ sign, and use short Hindi months, like "25 दिसं 2026". The app's name is "संभाल". Let buttons grow if the words are longer; never cut text off.
```

**3. Dark**

```text
Now make a dark copy of each of the 3 English screens, 3 new frames. Name each one as the original with " - Dark" added. Same layout and English words. Page #0F1011, cards #1A1B1D, text #F2F2F0, grey text #A3A6AB. The main button is light (#F2F2F0) with dark text. No shadows.
```

## Batch 5: Service centres

Only numbers somebody has checked are shown. 2 screens.

**1. English**

```text
Create 2 separate screens for the Sambhal app. Make every screen listed, one frame each, and name each frame exactly as written before the colon.

Rules for all of them: design system Calm Paper, light theme, English, mobile 390 px wide unless a screen says otherwise. "Back button" means a round white button at the top left with the title beside it. White rounded cards on the pale grey page, Lucide line icons, black pill for the main button. No bottom tab bar. Use the words and numbers exactly as given. Don't add other sections.

SCREEN 1 - Service centres: Back button, title "Service centres". Pill search field "Search a brand". Brand chips in a scrolling row: "LG" (selected, black), "Samsung", "Sony", "Voltas", "Havells". White card with a headset icon: "LG customer care", "All India · toll free", mono "1800 000 0000", green chip "Checked 2 Dec 2026", and two pill buttons "Call" (black) and "WhatsApp" (outline, generic chat icon). Section title "Near you" with a tonal pill "Delhi" and a chevron. Two white cards: "LG Service Centre, Lajpat Nagar", "2.4 km · Open until 7 pm" and "LG Service Centre, Karol Bagh", "6.1 km · Open until 6 pm", each with round call and directions buttons. Grey text button "This number is wrong". Use these obviously made-up numbers.

SCREEN 2 - Service centres - Not listed: Same header and search with "Orient" typed in. Empty state: grey headset icon, title "We don't have Orient yet", text "We only list numbers we have checked." Black pill "Search the web", outline pill "Ask us to add it".
```

**2. Hindi**

```text
Now make a Hindi copy of each of the 2 screens you just made, light theme, 2 new frames. Name each one as the original with " - Hindi" added. Same layout, icons and numbers. Use simple everyday Hindi (Devanagari), as families speak it. Keep brand names, web addresses, PDF, SMS and WhatsApp in Latin letters, keep digits 0-9 and the ₹ sign, and use short Hindi months, like "25 दिसं 2026". The app's name is "संभाल". Let buttons grow if the words are longer; never cut text off.
```

**3. Dark**

```text
Now make a dark copy of each of the 2 English screens, 2 new frames. Name each one as the original with " - Dark" added. Same layout and English words. Page #0F1011, cards #1A1B1D, text #F2F2F0, grey text #A3A6AB. The main button is light (#F2F2F0) with dark text. No shadows.
```

## Batch 6: Monthly summary email and WhatsApp reminders

Both are off until the user turns them on. 3 screens.

**1. English**

```text
Create 3 separate screens for the Sambhal app. Make every screen listed, one frame each, and name each frame exactly as written before the colon.

Rules for all of them: design system Calm Paper, light theme, English, mobile 390 px wide unless a screen says otherwise. "Back button" means a round white button at the top left with the title beside it. White rounded cards on the pale grey page, Lucide line icons, black pill for the main button. No bottom tab bar. Use the words and numbers exactly as given. Don't add other sections.

SCREEN 1 - Settings - Monthly summary: Back button, title "Monthly summary". White card with a switch row "Email me once a month" (on), hint "On the 1st, at 9 am". White card "Send to": "amit.k@gmail.com" with a chevron. White card "What's in it" with three ticked rows: "What ends in the next 60 days", "Renewals due", "What you added". White card "Language": pills "English" (selected), "हिंदी". Green text button "See a sample". Grey small "Every email has a link to stop them." Yellow Plus badge beside the title.

SCREEN 2 - Email - Monthly summary: Email design, 600 px wide, simple blocks that work in email apps. Sambhal logo. Title "December at a glance". Text "Namaste Amit, here's what needs you this month." Three number tiles in a row: "29 covered", "3 ending soon", "2 renewals due". Section "Ending soon": "Samsung 253L Fridge · warranty ends 25 Dec 2026 · 20 days left". Section "Renewals due": "Car insurance · 16 Dec 2026" and "PUC certificate · 16 Dec 2026". Section "Added in November": "LG Washing Machine · covered until 27 Nov 2028". Black button "Open Sambhal". Footer in small grey: "You get this because you turned on the monthly summary." and links "Stop these emails" and "Privacy policy".

SCREEN 3 - Settings - WhatsApp reminders: Back button, title "WhatsApp reminders", yellow Plus badge. White card: chat icon (generic, not the logo), "+91 98••• ••210", green chip "Linked". Switch row "Send reminders on WhatsApp" (on), hint "As well as on this phone". White card "Remind me about" with ticked rows: "Warranties ending", "Return windows", "Renewals". White card "Quiet hours": "9:00 pm to 8:00 am" with a chevron. A small mock chat bubble, left-aligned, white with a thin line: "Samsung 253L Fridge: warranty ends on 25 Dec 2026, in 20 days. Check it now while repairs are free." and under it two outline buttons "Open item" and "Stop reminders". Grey note with a lock: "Meta, which runs WhatsApp, can see that we sent you a message."
```

**2. Hindi**

```text
Now make a Hindi copy of each of the 3 screens you just made, light theme, 3 new frames. Name each one as the original with " - Hindi" added. Same layout, icons and numbers. Use simple everyday Hindi (Devanagari), as families speak it. Keep brand names, web addresses, PDF, SMS and WhatsApp in Latin letters, keep digits 0-9 and the ₹ sign, and use short Hindi months, like "25 दिसं 2026". The app's name is "संभाल". Let buttons grow if the words are longer; never cut text off.
```

**3. Dark**

```text
Now make a dark copy of each of the 3 English screens, 3 new frames. Name each one as the original with " - Dark" added. Same layout and English words. Page #0F1011, cards #1A1B1D, text #F2F2F0, grey text #A3A6AB. The main button is light (#F2F2F0) with dark text. No shadows.
```

## Batch 7: Sign in with a phone number

Beside email, never instead of it. 3 screens.

**1. English**

```text
Create 3 separate screens for the Sambhal app. Make every screen listed, one frame each, and name each frame exactly as written before the colon.

Rules for all of them: design system Calm Paper, light theme, English, mobile 390 px wide unless a screen says otherwise. "Back button" means a round white button at the top left with the title beside it. White rounded cards on the pale grey page, Lucide line icons, black pill for the main button. No bottom tab bar. Use the words and numbers exactly as given. Don't add other sections.

SCREEN 1 - Sign up - Phone: Back button, title "Create account". Two-part pill switch: "Email", "Phone" (selected, black). Filled input "Mobile number" with a fixed "+91" on the left and "98765 43210". Grey small "We'll send a 6-digit code by SMS. Your network's charges may apply." Black pill "Send me a code". Line "or", then an outline pill "Continue with Google". Grey small text with links "Terms" and "Privacy policy".

SCREEN 2 - Verify phone: Back button, title "Enter the code", text "Sent to +91 98765 43210" with a green text button "Change". Six square code boxes, the first three filled "4 7 1", the fourth focused with a green border. Grey "Send again in 0:24". Outline pill "Use email instead". Black pill "Continue", faded.

SCREEN 3 - Settings - Sign-in methods: Back button, title "Ways to sign in". Grey intro "Keep at least two, so you can still get in if you lose one." White card rows with icons: "Email", "amit.k@gmail.com", green tick; "Phone", "Not added", green text button "Add"; "Google", "Not linked", green text button "Link". Amber note tile: "If you lose your phone number, whoever gets it next could receive your codes. Keep your email up to date."
```

**2. Hindi**

```text
Now make a Hindi copy of each of the 3 screens you just made, light theme, 3 new frames. Name each one as the original with " - Hindi" added. Same layout, icons and numbers. Use simple everyday Hindi (Devanagari), as families speak it. Keep brand names, web addresses, PDF, SMS and WhatsApp in Latin letters, keep digits 0-9 and the ₹ sign, and use short Hindi months, like "25 दिसं 2026". The app's name is "संभाल". Let buttons grow if the words are longer; never cut text off.
```

**3. Dark**

```text
Now make a dark copy of each of the 3 English screens, 3 new frames. Name each one as the original with " - Dark" added. Same layout and English words. Page #0F1011, cards #1A1B1D, text #F2F2F0, grey text #A3A6AB. The main button is light (#F2F2F0) with dark text. No shadows.
```

## Batch 8: Extra-private things

Encrypted on the phone, so that even Sambhal can't read them. Built last. 5 screens.

**1. English**

```text
Create 5 separate screens for the Sambhal app. Make every screen listed, one frame each, and name each frame exactly as written before the colon.

Rules for all of them: design system Calm Paper, light theme, English, mobile 390 px wide unless a screen says otherwise. "Back button" means a round white button at the top left with the title beside it. White rounded cards on the pale grey page, Lucide line icons, black pill for the main button. No bottom tab bar. Use the words and numbers exactly as given. Don't add other sections.

SCREEN 1 - Extra private - What it means: Back button, title "Extra private", subtitle "Passport - Amit". Centre: lock icon in a pale green circle. Title "Only you can open this". Text "It's locked on your phone before it's backed up. Not even Sambhal can read it." White card "What you give up" with four rows and grey minus icons: "Search inside its papers", "AI answers", "The web dashboard and share links", "Sharing with your family vault". Pale red tile with an alert icon: "If you lose your phones and your recovery code, it's gone for good. We can't get it back." Black pill "Set up", text button "Not now".

SCREEN 2 - Extra private - Recovery code: Back button, title "Your recovery code", grey "Step 1 of 2" with a two-part progress line. Text "Write this down and keep it somewhere safe, away from your phone." White card with the code in large mono text, in six groups on three lines: "K7QM 2XVP / 9RTD H4WN / C8FJ L3YS". Two outline pills side by side: "Save as PDF", "Print". Amber note tile: "Don't send it on WhatsApp or keep a screenshot. Anyone with this code and your account can open your private things." Checkbox row "I have written it down". Black pill "Next", faded until ticked.

SCREEN 3 - Extra private - Check the code: Back button, title "Check your code", grey "Step 2 of 2", progress line fully green. Text "Type the 3rd and 5th groups, so we both know you have it." Two filled inputs labelled "3rd group" ("9RTD") and "5th group" (empty, focused). Green text button "Show the code again". Black pill "Finish".

SCREEN 4 - Item Detail - Extra private: Item Detail for "Passport - Amit": round back and more buttons, hero tile with a passport icon and a small lock badge. Green chip with a lock "Extra private". White card "Expires", "14 Mar 2031", single-colour green bar mostly full, "1,560 days left". Documents card with one row "Passport · PDF · 2 pages" and a lock icon. Grey info tile: "Locked on your phones. Not in search, the web or family vaults." Outline pill "Turn off extra private".

SCREEN 5 - New phone - Open private things: Full screen, round back button. Lock icon in a pale green circle. Title "Open your private things". Text "You have 3 extra private things. Enter your recovery code to open them on this phone." Six small filled inputs in three rows of two for the code groups, the first one focused. Green text button "Use my other phone instead" with grey hint "Open Sambhal there and approve this phone". Black pill "Open", text button "Later".
```

**2. Hindi**

```text
Now make a Hindi copy of each of the 5 screens you just made, light theme, 5 new frames. Name each one as the original with " - Hindi" added. Same layout, icons and numbers. Use simple everyday Hindi (Devanagari), as families speak it. Keep brand names, web addresses, PDF, SMS and WhatsApp in Latin letters, keep digits 0-9 and the ₹ sign, and use short Hindi months, like "25 दिसं 2026". The app's name is "संभाल". Let buttons grow if the words are longer; never cut text off.
```

**3. Dark**

```text
Now make a dark copy of each of the 5 English screens, 5 new frames. Name each one as the original with " - Dark" added. Same layout and English words. Page #0F1011, cards #1A1B1D, text #F2F2F0, grey text #A3A6AB. The main button is light (#F2F2F0) with dark text. No shadows.
```

## Batch 9: Private things list, and "Call Amit"

Asked for by the owner on 23 December 2026. The list opens from a new row "Private things" in Privacy and consents. The fourth screen is where a helper gives their number; "Simple Mode - Help" already shows the "Call Amit" button. 4 screens.

**1. English**

```text
Create 4 separate screens for the Sambhal app. Make every screen listed, one frame each, and name each frame exactly as written before the colon.

Rules for all of them: design system Calm Paper, light theme, English, mobile 390 px wide unless a screen says otherwise. "Back button" means a round white button at the top left with the title beside it. White rounded cards on the pale grey page, Lucide line icons, black pill for the main button. No bottom tab bar. Use the words and numbers exactly as given. Don't add other sections.

SCREEN 1 - Private things: Back button, title "Private things". Under it, grey text "Only you can open these. Not even Sambhal can read them." Small grey heading "3 private things". One white card with three rows, thin lines between them; each row has a round pale grey icon on the left, a bold name with a grey line under it, a small green lock icon and a chevron on the right: passport icon, "Passport - Amit", "Expires 14 Mar 2031"; shield icon, "Health policy - Sunita", "Due 11 Jan 2027 · 37 days left"; gem icon, "Gold bangles", "No dates". Then a white card with one row: key icon, "Make a new recovery code", grey line "If you lost the old one, or someone saw it", chevron. Grey info tile with an info icon: "To make something private, open it, tap the three dots and choose Extra private." No tab bar.

SCREEN 2 - Private things - Empty: Back button, title "Private things". In the centre: lock icon in a large pale green circle. Title "Nothing private yet". Text "Lock a passport, a policy or anything else, so that only you can open it." White card with three short numbered steps, each with a small green number: "1 Open the thing", "2 Tap the three dots", "3 Choose Extra private". Black full-width pill "Choose a thing". No tab bar.

SCREEN 3 - Private things - Locked: The same list on a new phone, before the recovery code is typed. Back button, title "Private things". Pale amber card with a lock icon: title "Locked on this phone", text "You have 3 private things. Open them with your recovery code or your other phone.", black pill "Open them". Below it a white card with three rows, each with a round pale grey lock icon, the bold words "Locked thing" and a pale grey bar where the details would be, no chevrons. No tab bar.

SCREEN 4 - Family - Your number: Bottom sheet over a dimmed Family - Member screen for "Sunita Garg", grab handle and round close button. Phone icon in a pale green circle. Title "Let Sunita call you". Text "Sunita's Help screen will have a big Call Amit button." Filled input labelled "Your mobile number" with a fixed "+91" and "98765 43210". Grey info tile with an eye icon: "Only Sunita sees this number. You can remove it anytime." Black full-width pill "Save", red text button "Remove my number".
```

**2. Hindi**

```text
Now make a Hindi copy of each of the 4 screens you just made, light theme, 4 new frames. Name each one as the original with " - Hindi" added. Same layout, icons and numbers. Use simple everyday Hindi (Devanagari), as families speak it. Keep brand names, web addresses, PDF, SMS and WhatsApp in Latin letters, keep digits 0-9 and the ₹ sign, and use short Hindi months, like "25 दिसं 2026". The app's name is "संभाल". Let buttons grow if the words are longer; never cut text off.
```

**3. Dark**

```text
Now make a dark copy of each of the 4 English screens, 4 new frames. Name each one as the original with " - Dark" added. Same layout and English words. Page #0F1011, cards #1A1B1D, text #F2F2F0, grey text #A3A6AB. The main button is light (#F2F2F0) with dark text. No shadows.
```

## One screen at a time

Only for a screen Stitch left out or got wrong.

### 1. Settings - Backup

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Backup". Brand-gradient card (green #23854A to #0F6B3A, solid white text) with a cloud-check icon: "44 of 46 bills backed up", "38 things are safe · last checked 2 minutes ago". White card "Storage": a thin single-colour green bar about one fifth full, "212 MB of 1 GB used", grey line "Photos are made smaller before they are backed up". White card with two switch rows: "Back up on Wi-Fi only" (on), hint "Saves mobile data"; "Keep all bills on this phone" (off), hint "Off: older bills download when you open them". White card "Waiting to back up" with two rows, each with a file icon: "Invoice · Havells Room Heater" and "Job sheet · LG Washing Machine", both with grey "Waiting for Wi-Fi". Tonal green pill button "Back up now". No tab bar.
```

### 2. Item Detail - Document states

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. The Documents card from Item Detail, shown large on an otherwise plain page titled "LG Washing Machine" with a round white back button. Card title "Documents", five rows, each with a file or photo icon on the left and a status on the right: "Invoice · PDF · 1 page" with a small green cloud-check icon; "Warranty card · JPG" with a thin circular progress ring and "60%"; "Job sheet · PDF" with a grey clock icon and "Waiting for Wi-Fi"; "Photo · JPG" with a grey download icon and "On backup, tap to open"; "Manual · PDF · 12 pages" in pale red with an alert icon, "Couldn't back up" and a green text button "Try again". Below the rows a tonal button "Add a bill or photo" with a paperclip icon.
```

### 3. New phone - Bringing back your bills

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Full screen, no header. Centre illustration: a phone with two bills flying into it, soft green. Title "Bringing back your things". Text "38 things are ready. Your bills are downloading: 12 of 46." Single-colour green progress bar about a quarter full. White card with three lines and icons: green tick "Things and warranties", green tick "Reminders", spinner "Bills and photos". Grey small text "You can start using Sambhal now. The rest downloads by itself." Black full-width pill "Go to Home".
```

### 4. Storage full

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Bottom sheet over a dimmed Home screen, grab handle and round close button. Amber cloud-alert icon in a pale amber circle. Title "Backup storage is full". Text "New bills are saved on this phone only. If you lose it, they are lost too." Single-colour amber bar, full, with "1 GB of 1 GB used". Two rows with icons: "See the largest files" (chevron), "See plans" (chevron, small yellow Plus badge). Black pill "Make space", text button "Not now".
```

### 5. Share link - Create

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Share by link", grey subtitle "Sony Bravia 55-inch TV". White preview card: TV icon, "Sony Bravia 55-inch TV", "Bought 9 Aug 2025 · Reliance Digital", green chip "8 months of warranty left". White card "What they can see" with switch rows: "Price paid" (off), "Service history" (on), "Serial number" (off) with hint "Only share this with someone you trust". White card "Link works for" with three choice pills: "1 day", "7 days" (selected, black), "30 days". Grey info tile with an eye-off icon: "Your name, address and phone number are never shown. Your bill isn't attached." Black full-width pill "Make link".
```

### 6. Share link - Ready

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Bottom sheet over the previous screen. Green tick in a pale green circle. Title "Your link is ready". Text "Anyone with this link can see it until 12 Dec 2026." Mono text tile "sambhal.in/s/7Kq2xV9m" with a copy icon. Three round icon buttons in a row with labels: "WhatsApp" (generic chat icon, not the logo), "Copy", "More". Black pill "Share", red text button "Stop sharing".
```

### 7. Shared links

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Shared links". Grey intro "You can stop a link at any time." White cards, one per link: 1) TV icon, "Sony Bravia 55-inch TV", "Works until 12 Dec 2026 · opened 3 times", green chip "On", red text button "Stop"; 2) scooter icon, "Honda Activa 6G", "Ended 20 Nov 2026", grey chip "Ended", green text button "Share again". Empty space below. No tab bar.
```

### 8. Web - Shared item

```text
Desktop web page, 1440 px wide, light theme, design system Calm Paper, English. No login and no sidebar. Simple header: Sambhal logo left, English/हिंदी switch right. One centred column 720 px wide. White card: large TV icon tile, title "Sony Bravia 55-inch TV", grey "Model KD-55X74K", green chip "8 months of warranty left". Two tiles side by side: "Bought 9 Aug 2025, Reliance Digital" and "Warranty until 8 Aug 2027". Section "Service history": one row "12 Mar 2026 · Panel checked · Sony Service Centre · Under warranty". Grey line with a shield icon: "Details entered by the owner. Ask to see the bill before you pay, and check with the brand that the warranty passes on." Grey small "This link stops working on 12 Dec 2026" and a text link "Report this page". Below the card a slim green-tinted strip: "Keep your own bills and warranties safe" with a black pill "Get Sambhal".
```

### 9. Web - Shared item (phone)

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. The same public web page as "Web - Shared item" laid out for a phone browser, 390 px wide: one column, the two tiles side by side at half width each, the "Get Sambhal" strip at the bottom.
```

### 10. Web - Link ended

```text
Desktop web page, 1440 px wide, light theme, design system Calm Paper, English. Same simple header. Centred: grey link-off icon in a circle, title "This link has ended", text "The owner stopped sharing it, or its time ran out. Ask them for a new one." Outline pill "What is Sambhal?".
```

### 11. Ask - Start

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Is this covered?", grey subtitle "LG Washing Machine". White card "We'll read" with two ticked rows: "Warranty card · JPG" and "Invoice · PDF", and a green text button "Add warranty terms". Label "Try asking" and four outline question chips, stacked: "Is the motor covered if it stops working?", "Who pays for the technician's visit?", "Does a power cut damage count?", "What do I need to make a claim?". Grey info tile with a shield icon: "An AI service reads these papers once to answer. They aren't kept or used to train AI." At the bottom a pill text field "Ask in English or Hindi" with a microphone icon and a round black send button. Small grey "18 questions left this month" and a yellow Plus badge at the top right.
```

### 12. Ask - Covered

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Same screen with an answer. Right-aligned grey bubble: "Is the motor covered if it stops working?" White answer card: green chip with a tick "Looks covered", text "Yes. The motor has its own 10-year warranty, until 27 Nov 2036. The first 2 years also cover the visit and labour." A quote block with a green left line: "The motor is warranted for a period of ten years from the date of purchase against manufacturing defects." and grey "Warranty card, page 1" with a chevron. Grey small text "This is guidance from your papers, not legal advice. The brand decides." Two buttons: black pill "Start a claim", outline pill "Ask another". Thumbs-up and thumbs-down icons, small. Text field at the bottom as before.
```

### 13. Ask - Not covered

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Same layout. Question bubble: "The cat chewed the pipe. Is it covered?" White answer card: red chip with a cross "Looks not covered", text "Damage by animals is left out of this warranty. You can still ask LG for a paid repair." Quote block: "This warranty does not cover damage caused by pests, animals, accident or misuse." with "Warranty card, page 2". Same disclaimer. Buttons: black pill "Find a service centre", outline pill "Ask another".
```

### 14. Ask - Can't tell

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Same layout. Question bubble: "Is the door seal covered?" White answer card: amber chip with a question mark "Your papers don't say", text "The warranty card doesn't mention the door seal. Ask LG before you pay for anything." No quote. Grey tile: "A clearer photo of the full terms helps. Add both sides of the card." Buttons: black pill "Add warranty terms", outline pill "Find a service centre".
```

### 15. Add warranty terms

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Warranty terms", grey subtitle "LG Washing Machine". Grey intro "The small print on the card or in the manual. It lets Sambhal answer what is covered." Two large tiles: "Scan the card" (camera icon, "Both sides") and "Choose a PDF" (file icon). White card with a tall filled text box labelled "Or paste the text", containing four lines of warranty text, counter "612 / 8000". Footer: outline pill "Cancel", black pill "Save".
```

### 16. Claim - Refused

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Claim refused", grey subtitle "Samsung 253L Fridge". Pale red card with an icon: "Samsung refused this claim on 3 Dec 2026", "Complaint SR-4471023 · Reason: physical damage". White card titled "What you can do" with three numbered steps and icons: "1. Ask Samsung again in writing. We'll draft the letter.", "2. Call the National Consumer Helpline, 1915" with a phone icon, "3. File a case with the consumer commission" with an external-link icon. Black full-width pill "Draft a complaint" with a small sparkle icon; text button "Not now".
```

### 17. Complaint - Details

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Draft a complaint", grey "Step 1 of 2" and a two-part progress line, first part green. White card "What went wrong" with a tall filled text box: "The fridge stopped cooling on 28 Nov. The technician said the gas pipe was damaged, but nobody had moved the fridge." White card "What do you want?" with choice pills: "Free repair" (selected, black), "Replacement", "Refund". White card "Letter language": pills "English" (selected), "हिंदी". White card "Tone": pills "Polite", "Firm" (selected). Switch row "Include my name and phone number" (on). Grey AI note as on Ask. Black pill "Write the letter" with a sparkle icon.
```

### 18. Complaint - Letter

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Your letter", grey "Step 2 of 2", progress line fully green. Amber note tile: "Read it carefully and change anything that isn't right. It's a draft, not legal advice." White paper-like card with an editable letter: "To: Customer Care, Samsung India", "Subject: Refused warranty claim SR-4471023", three short paragraphs mentioning the 253L fridge bought on 26 Dec 2024 from Croma, the warranty until 25 Dec 2026 and the refusal on 3 Dec 2026, ending "Amit Garg". Pencil icon at the card's top right. Row of attached chips: "Invoice.pdf", "Claim timeline". Buttons: outline pill "Write again", black pill "Send". Grey small "Opens your email or WhatsApp. Sambhal doesn't send it for you."
```

### 19. Service centres

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Service centres". Pill search field "Search a brand". Brand chips in a scrolling row: "LG" (selected, black), "Samsung", "Sony", "Voltas", "Havells". White card with a headset icon: "LG customer care", "All India · toll free", mono "1800 000 0000", green chip "Checked 2 Dec 2026", and two pill buttons "Call" (black) and "WhatsApp" (outline, generic chat icon). Section title "Near you" with a tonal pill "Delhi" and a chevron. Two white cards: "LG Service Centre, Lajpat Nagar", "2.4 km · Open until 7 pm" and "LG Service Centre, Karol Bagh", "6.1 km · Open until 6 pm", each with round call and directions buttons. Grey text button "This number is wrong". Use these obviously made-up numbers.
```

### 20. Service centres - Not listed

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Same header and search with "Orient" typed in. Empty state: grey headset icon, title "We don't have Orient yet", text "We only list numbers we have checked." Black pill "Search the web", outline pill "Ask us to add it".
```

### 21. Settings - Monthly summary

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Monthly summary". White card with a switch row "Email me once a month" (on), hint "On the 1st, at 9 am". White card "Send to": "amit.k@gmail.com" with a chevron. White card "What's in it" with three ticked rows: "What ends in the next 60 days", "Renewals due", "What you added". White card "Language": pills "English" (selected), "हिंदी". Green text button "See a sample". Grey small "Every email has a link to stop them." Yellow Plus badge beside the title.
```

### 22. Email - Monthly summary

```text
Email design, 600 px wide, light theme, design system Calm Paper, English, simple blocks that work in email apps. Sambhal logo. Title "December at a glance". Text "Namaste Amit, here's what needs you this month." Three number tiles in a row: "29 covered", "3 ending soon", "2 renewals due". Section "Ending soon": "Samsung 253L Fridge · warranty ends 25 Dec 2026 · 20 days left". Section "Renewals due": "Car insurance · 16 Dec 2026" and "PUC certificate · 16 Dec 2026". Section "Added in November": "LG Washing Machine · covered until 27 Nov 2028". Black button "Open Sambhal". Footer in small grey: "You get this because you turned on the monthly summary." and links "Stop these emails" and "Privacy policy".
```

### 23. Settings - WhatsApp reminders

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "WhatsApp reminders", yellow Plus badge. White card: chat icon (generic, not the logo), "+91 98••• ••210", green chip "Linked". Switch row "Send reminders on WhatsApp" (on), hint "As well as on this phone". White card "Remind me about" with ticked rows: "Warranties ending", "Return windows", "Renewals". White card "Quiet hours": "9:00 pm to 8:00 am" with a chevron. A small mock chat bubble, left-aligned, white with a thin line: "Samsung 253L Fridge: warranty ends on 25 Dec 2026, in 20 days. Check it now while repairs are free." and under it two outline buttons "Open item" and "Stop reminders". Grey note with a lock: "Meta, which runs WhatsApp, can see that we sent you a message."
```

### 24. Sign up - Phone

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Create account". Two-part pill switch: "Email", "Phone" (selected, black). Filled input "Mobile number" with a fixed "+91" on the left and "98765 43210". Grey small "We'll send a 6-digit code by SMS. Your network's charges may apply." Black pill "Send me a code". Line "or", then an outline pill "Continue with Google". Grey small text with links "Terms" and "Privacy policy".
```

### 25. Verify phone

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Enter the code", text "Sent to +91 98765 43210" with a green text button "Change". Six square code boxes, the first three filled "4 7 1", the fourth focused with a green border. Grey "Send again in 0:24". Outline pill "Use email instead". Black pill "Continue", faded.
```

### 26. Settings - Sign-in methods

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Ways to sign in". Grey intro "Keep at least two, so you can still get in if you lose one." White card rows with icons: "Email", "amit.k@gmail.com", green tick; "Phone", "Not added", green text button "Add"; "Google", "Not linked", green text button "Link". Amber note tile: "If you lose your phone number, whoever gets it next could receive your codes. Keep your email up to date."
```

### 27. Extra private - What it means

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Extra private", subtitle "Passport - Amit". Centre: lock icon in a pale green circle. Title "Only you can open this". Text "It's locked on your phone before it's backed up. Not even Sambhal can read it." White card "What you give up" with four rows and grey minus icons: "Search inside its papers", "AI answers", "The web dashboard and share links", "Sharing with your family vault". Pale red tile with an alert icon: "If you lose your phones and your recovery code, it's gone for good. We can't get it back." Black pill "Set up", text button "Not now".
```

### 28. Extra private - Recovery code

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Your recovery code", grey "Step 1 of 2" with a two-part progress line. Text "Write this down and keep it somewhere safe, away from your phone." White card with the code in large mono text, in six groups on three lines: "K7QM 2XVP / 9RTD H4WN / C8FJ L3YS". Two outline pills side by side: "Save as PDF", "Print". Amber note tile: "Don't send it on WhatsApp or keep a screenshot. Anyone with this code and your account can open your private things." Checkbox row "I have written it down". Black pill "Next", faded until ticked.
```

### 29. Extra private - Check the code

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Check your code", grey "Step 2 of 2", progress line fully green. Text "Type the 3rd and 5th groups, so we both know you have it." Two filled inputs labelled "3rd group" ("9RTD") and "5th group" (empty, focused). Green text button "Show the code again". Black pill "Finish".
```

### 30. Item Detail - Extra private

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Item Detail for "Passport - Amit": round back and more buttons, hero tile with a passport icon and a small lock badge. Green chip with a lock "Extra private". White card "Expires", "14 Mar 2031", single-colour green bar mostly full, "1,560 days left". Documents card with one row "Passport · PDF · 2 pages" and a lock icon. Grey info tile: "Locked on your phones. Not in search, the web or family vaults." Outline pill "Turn off extra private".
```

### 31. New phone - Open private things

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Full screen, round back button. Lock icon in a pale green circle. Title "Open your private things". Text "You have 3 extra private things. Enter your recovery code to open them on this phone." Six small filled inputs in three rows of two for the code groups, the first one focused. Green text button "Use my other phone instead" with grey hint "Open Sambhal there and approve this phone". Black pill "Open", text button "Later".
```

### 32. Private things

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Private things". Under it, grey text "Only you can open these. Not even Sambhal can read them." Small grey heading "3 private things". One white card with three rows, thin lines between them; each row has a round pale grey icon on the left, a bold name with a grey line under it, a small green lock icon and a chevron on the right: passport icon, "Passport - Amit", "Expires 14 Mar 2031"; shield icon, "Health policy - Sunita", "Due 11 Jan 2027 · 37 days left"; gem icon, "Gold bangles", "No dates". Then a white card with one row: key icon, "Make a new recovery code", grey line "If you lost the old one, or someone saw it", chevron. Grey info tile with an info icon: "To make something private, open it, tap the three dots and choose Extra private." No tab bar.
```

### 33. Private things - Empty

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Round white back button top left, title "Private things". In the centre: lock icon in a large pale green circle. Title "Nothing private yet". Text "Lock a passport, a policy or anything else, so that only you can open it." White card with three short numbered steps, each with a small green number: "1 Open the thing", "2 Tap the three dots", "3 Choose Extra private". Black full-width pill "Choose a thing". No tab bar.
```

### 34. Private things - Locked

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. The same list on a new phone, before the recovery code is typed. Round white back button top left, title "Private things". Pale amber card with a lock icon: title "Locked on this phone", text "You have 3 private things. Open them with your recovery code or your other phone.", black pill "Open them". Below it a white card with three rows, each with a round pale grey lock icon, the bold words "Locked thing" and a pale grey bar where the details would be, no chevrons. No tab bar.
```

### 35. Family - Your number

```text
Mobile screen, 390 px wide, light theme, design system Calm Paper, English. Bottom sheet over a dimmed Family - Member screen for "Sunita Garg", grab handle and round close button. Phone icon in a pale green circle. Title "Let Sunita call you". Text "Sunita's Help screen will have a big Call Amit button." Filled input labelled "Your mobile number" with a fixed "+91" and "98765 43210". Grey info tile with an eye icon: "Only Sunita sees this number. You can remove it anytime." Black full-width pill "Save", red text button "Remove my number".
```
