# Phone test issues

Found by trying the app on a real Android phone. Collected first, fixed together afterwards.
Build: 3 (`99eab00e`, preview, 23 Dec 2026).

| # | Where | What is wrong | Kind | Still needed | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Scan bill, Check details | The price read from the bill is wrong | Reading | Price shown, price on the bill, picture of the bill | Fixed on `fix/phone-test-issues`, to check on the phone |
| 2 | Scan bill, Check details | The item name isn't filled in | Reading | Item's name as printed, picture of the bill | Fixed on `fix/phone-test-issues`, to check on the phone |
| 4 | Claim kit PDF | It should look like a proper, detailed warranty claim | Design | Which details to add (ask the user), screenshot of the PDF | Fixed on `fix/phone-test-issues`, to check on the phone |
| 6 | Export my data: summary PDF | Needs to be detailed, with the Sambhal logo and name | Design | None | Fixed on `fix/phone-test-issues`, to check on the phone |
| 7 | Every PDF the app makes | One shared template with the logo and app name, so they all look like real documents (covers issues 4 and 6) | Design | None | Fixed on `fix/phone-test-issues`, to check on the phone |

## Cosmetic issues

| # | Where | What is wrong | Still needed | Status |
| --- | --- | --- | --- | --- |
| 3 | Item page, Add coverage, Home (to confirm) | Text wraps onto extra lines, and the parts of the screen are too big; they should be smaller | Screenshots, phone model, the phone's font size and display size settings | Fixed on `fix/phone-test-issues`, to check on the phone |
| 5 | Claim kit, Backup, adding offline | Text is cut off, and other cosmetic issues | Screenshots (the user sends them at the end) | Fixed on `fix/phone-test-issues`, to check on the phone |

## More from the user (23 Dec 2026)

| # | Where | What is wrong | Status |
| --- | --- | --- | --- |
| 8 | Simple Mode | Too enlarged; the end of a page is hidden behind the black tab bar | Fixed on the branch |
| 9 | Whole app | No smooth transitions or animations | Fixed on the branch |
| 10 | Add item | Can be saved with nothing real in it: a real name and the purchase date are now needed | Fixed on the branch |
| 11 | Whole app | Fonts: use the website's | Fixed on the branch |
| 12 | Items | The 10-item limit isn't clear: a meter "n of 10 items" | Fixed on the branch |
| 13 | Home | Says only "Namaste": the name is now asked for at sign-up, and once on Home | Fixed on the branch |
| 14 | First screen | Should look like the website | Fixed on the branch |
| 15 | App and website | A small loader of our own | Fixed on the branch |
| 16 | Search | A magnifying glass before anything is typed, as in the designs | Fixed on the branch |
| 17 | Item page | Tapping the photo doesn't open it | Fixed on the branch |
| 18 | Every screen | Check all 133 designs and the screens without one for cosmetic faults, and fix each | In progress |
| 19 | Home | Build the Notifications list with the bell on Home (`Designs/Notifications`); the user said yes on 23 Dec 2026 | Built 23 Dec, waiting for the new Android build |
| 20 | Settings, limits | Build Paywall and Manage plan to the designs now, and connect the Play Store payment later (the user, 23 Dec 2026). Until then the buy button says that payment isn't open yet | Built 23 Dec, waiting for the new Android build |
| 21 | Scan a bill | Must read every detail, accurately: model, serial number or IMEI, warranty and the other things on the bill are now read, and tilted photos (the user, 23 Dec 2026) | Built 23 Dec, waiting for the new Android build and real bills |
| 22 | Family | Somebody who joined showed on the inviter's phone only after restarting the app | Fixed 24 Dec, waiting for the new Android build |
| 23 | Items | Scrolling is still jerky and slow (build 306c543c) | Changed 24 Dec: the title no longer redraws the screen while scrolling, cards draw less. Only a phone can tell |
| 24 | Share into Sambhal | AI reading failed on a bill shared from the gallery: the shared file was deleted before Check details could read it, or save it | Fixed 24 Dec, waiting for the new Android build |
| 25 | Add by voice | It stopped at the first pause and missed details. Now it listens until Done, and also reads model, serial, part warranties, room and delivery date; the words are kept as a note | Fixed 24 Dec, waiting for the new Android build |
| 26 | Turn off extra private | The button's words wrapped; long buttons now stand one above the other in every such pop-up | Fixed 24 Dec, waiting for the new Android build |
| 27 | Find a service centre | Must work properly. Google Maps search answers on staging, but centres were lost when the brand was saved with company words, or the app was in Hindi, and the screen opened with "We don't have ... yet". The table of checked numbers on staging is empty: nobody has called the 18 candidates | Search and screen fixed 24 Dec, waiting for the server update and the new Android build. Numbers: 18 brands' are shown as "from the brand's website, not checked" (user, 24 Dec), waiting for the server update and the next Android build |
| 28 | App lock | Opening the app went straight to the lock: the logo and tagline now come first (1.5 seconds), then the lock or Home | Fixed 24 Dec, confirmed on the phone in build 5f4db2f4 |
| 29 | Items | Scrolling still jerks (build 14ebbd68). Android took each row off the screen and put it back while scrolling, every card had two gesture handlers, and touching a card redrew the whole screen: all three are gone | Fixed 24 Dec, confirmed by the user in build 5f4db2f4 |
| 30 | A second phone | An existing account was set up again and its name replaced. Whether an account is set up is now asked of the server, not of the button that was pressed | Fixed 24 Dec, confirmed on the phone in build 5f4db2f4 |
| 31 | Every screen | A change on one device must show on the others within seconds, also theme, mode, language and name, and on the website | Fixed 24 Dec, confirmed by the user in build 5f4db2f4 |
| 32 | Create account | An email or number that has an account is refused, with Log in beside it, and **no code is sent** (`account_taken`). In build 5f4db2f4 a code still came | Fixed again 24 Dec, waiting for the staging update and a new Android build |
| 33 | Sign-in, reviewed | The website had no "Send a new code"; an email or phone changed on one device showed the old one on another for up to an hour | Fixed 24 Dec, confirmed by the user in build 5f4db2f4 |
| 34 | Settings | Delete account's words are centred, like Sign out | Fixed 24 Dec, confirmed on the phone in build 5f4db2f4 |
| 35 | Family | Somebody who joined still didn't show on the inviter's open Family screen | Fixed 24 Dec, confirmed by the user in build 5f4db2f4 |
| 36 | Website, Your plan | The renewal day was a day early: a paid period ends at midnight in India (18:30 UTC). `planDay` in the shared package, for the app too | Fixed 24 Dec, waiting for the website and the new Android build |
| 37 | Website, buying a plan | A sign covers the page while the payment opens and is checked; then a banner says how it went, closes after 5 seconds or with its cross, and waits while it is pointed at. A failed one leads to the feedback form, filled in | Built 24 Dec, waiting for the website |

The words of every design were compared with the app and the website again on 24 December: what differs is sample data, Apple sign-in and "Phone PIN only" (both dropped), and the store's payment buttons (waiting for the payment account).

Seen in the screenshots and fixed too: the calendar's Sunday column was empty and dates stood under the wrong day; the green card's colour stopped short of its edge; "Please check" lay over the next label.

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
- Add by voice, the "Turn off extra private" pop-up, and service centres near you (the user's word, 24 Dec 2026, build 14ebbd68)

## To confirm

- Family sharing: staging has one account and no family vault (23 Dec 2026), so an invite has not been tried between two people yet

- Whether an earlier offline item (about 10:45 UTC, 23 Dec 2026) was really saved: none reached staging. Asked the user if they still see one in Items

## What causes the cosmetic issues (looked into 23 Dec 2026, before the fixes)

The user says every screen is affected. Phone: Realme, given as "Neo GT 3" (likely GT Neo 3, which should be 360 dp wide at its default display size; its font and display size settings are not known yet).

Seen in the web preview at 360 x 780 with normal text size:

- The type and spacing sizes are too large for 360 dp: display 34, title 24, headline 20, card padding 20, buttons and fields 56 high
- Home: "LG Washing Machine warranty ends..." is cut before the number of days; the tab bar covers "This week"
- Items: the shop and date wrap
- Item page: the name and the shop wrap; the warranty card and button fill the screen
- Add item: "More details (optional)" wraps; the shop and purchase date are cut in their half-width boxes; categories take three rows
- Settings and Backup: long rows wrap

Not reproduced: "the colors are breaking". Needs a screenshot from the phone.
