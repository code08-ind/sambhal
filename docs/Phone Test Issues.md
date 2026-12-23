# Phone test issues

Found by trying the app on a real Android phone. Collected first, fixed together afterwards.
Build: 3 (`99eab00e`, preview, 23 Dec 2026).

| # | Where | What is wrong | Kind | Still needed | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Scan bill, Check details | The price read from the bill is wrong | Reading | Price shown, price on the bill, picture of the bill | Open |
| 2 | Scan bill, Check details | The item name isn't filled in | Reading | Item's name as printed, picture of the bill | Open |
| 4 | Claim kit PDF | It should look like a proper, detailed warranty claim | Design | Which details to add (ask the user), screenshot of the PDF | Open |
| 6 | Export my data: summary PDF | Needs to be detailed, with the Sambhal logo and name | Design | None | Open |
| 7 | Every PDF the app makes | One shared template with the logo and app name, so they all look like real documents (covers issues 4 and 6) | Design | None | Open |

## Cosmetic issues

| # | Where | What is wrong | Still needed | Status |
| --- | --- | --- | --- | --- |
| 3 | Item page, Add coverage, Home (to confirm) | Text wraps onto extra lines, and the parts of the screen are too big; they should be smaller | Screenshots, phone model, the phone's font size and display size settings | Open |
| 5 | Claim kit, Backup, adding offline | Text is cut off, and other cosmetic issues | Screenshots (the user sends them at the end) | Open |

## Works on the phone

- Sign-up with an emailed code, saving an item, and its bill reaching the server (checked on staging, 23 Dec 2026)
- Item page: opening the bill, adding a warranty, days left, and Home changing after it (the user's word, 23 Dec 2026)
- Reminder with the app closed: it arrived, and tapping it opened the renewal (the user's word, 23 Dec 2026)
- Website dashboard with the same account (the user's word, 23 Dec 2026)
- Claim kit (one claim is on staging, 23 Dec 2026)
- Adding an item with a bill on the website, seeing it on the phone, and an edit from the phone coming back (checked on staging, 23 Dec 2026)
- Adding an item with a scanned bill with no internet: "Offline test", saved on the phone at 10:55 UTC, was on staging with its bill within a minute (23 Dec 2026)
- App lock: hidden in recent apps, a reminder tapped while locked, and turning it off (the user's word, 23 Dec 2026)
- Search and filters, export my data, logging out and back in (the user's word, 23 Dec 2026)

## To confirm

- Family sharing: staging has one account and no family vault (23 Dec 2026), so an invite has not been tried between two people yet

- Whether an earlier offline item (about 10:45 UTC, 23 Dec 2026) was really saved: none reached staging. Asked the user if they still see one in Items

## What causes the cosmetic issues (looked into 23 Dec 2026, nothing changed yet)

The user says every screen is affected. Phone: Realme, given as "Neo GT 3" (likely GT Neo 3, which should be 360 dp wide at its default display size; its font and display size settings are not known yet).

Seen in the web preview at 360 x 780 with normal text size:

- The type and spacing sizes are too large for 360 dp: display 34, title 24, headline 20, card padding 20, buttons and fields 56 high
- Home: "LG Washing Machine warranty ends..." is cut before the number of days; the tab bar covers "This week"
- Items: the shop and date wrap
- Item page: the name and the shop wrap; the warranty card and button fill the screen
- Add item: "More details (optional)" wraps; the shop and purchase date are cut in their half-width boxes; categories take three rows
- Settings and Backup: long rows wrap

Not reproduced: "the colors are breaking". Needs a screenshot from the phone.
