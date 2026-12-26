# Dark pattern check, December 2026

The written record behind the certificate at `/fair-design` (rule 4(15), Consumer Protection (E-Commerce) Rules, 2020, from 1 January 2027).
Checked against the 13 patterns in the Guidelines for Prevention and Regulation of Dark Patterns, 2023.

- **Covers:** the Android app (build 8) and sambhal.roznio.com. Not covered: iPhone (no app yet).
- **How:** the full check of 25 December 2026, then on 26 December a search of the app's and website's texts for pushing words, and a reading of the plan and payment code.
- **Certified by:** the proprietor of Roznio, after the open points below are closed.

## Found

| # | Pattern | Finding | State |
| --- | --- | --- | --- |
| 1 | False urgency | "Most popular" on a plan, with no numbers behind it | Fixed 25 December (750907f), gone from the app's texts |
| 2 | Bait and switch | The home page (Free plan, question about price) and the terms offer 5 tries of WhatsApp reminders, and the terms and privacy page name WhatsApp forwarding. Both are off on the live server. The Play listing's text says it too | **Open.** Take the words out, or switch the feature on, before the certificate is published |
| 3 | Interface interference | On the website, Plus for a year is chosen when the plan list opens (`PlanCard.tsx`). It can be changed, the price is shown, and renewal is never chosen in advance | **Owner to decide.** Safer: nothing chosen |

Nothing was found under the other ten. The reasons are on the page itself.

## Repeat

By December 2027, and after any change to how plans are sold. Change the date in `apps/web/src/legal.ts` and add a new record here.
