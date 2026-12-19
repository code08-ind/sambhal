# If something goes wrong with people's data

What to do, in order, when personal data may have been seen, changed, lost or locked by someone who shouldn't. Written 19 December 2026. The legal times below need checking by the lawyer who reviews the privacy policy.

**Who decides:** the owner of Sambhal (the grievance officer named in the privacy policy). Nobody needs permission to do step 1.

## 1. Stop it (first hour)

| If | Do |
| --- | --- |
| A server key leaked (Supabase service role, `INBOUND_SECRET`, `CRON_SECRET`, WhatsApp, AI, R2) | Make a new one in that service, set it with `supabase secrets set`, delete the old one |
| Accounts are being broken into | Supabase, Authentication: turn off new sign-ups; end all sessions by changing the JWT signing key |
| A rule lets people see others' things | Take the rule away in a migration; if that takes long, pause the project |
| The website was changed | Cloudflare: roll the Worker back to the last version; change the API token |
| A phone or laptop with access was lost | Sign it out of GitHub, Supabase, Cloudflare, Expo, Google |

Write down the time you first knew, and every step with its time. Don't delete logs.

## 2. Find out (same day)

What data, whose, since when, and is it still going on? Look at the Supabase API and auth logs, `audit_log`, the Cloudflare logs and the GitHub history. Keep copies of the logs outside those services.

## 3. Tell

| Who | When | What |
| --- | --- | --- |
| CERT-In (incident@cert-in.org.in) | Within 6 hours of knowing, for the kinds of incident its directions of April 2022 list (break-ins, data leaks, stolen accounts) | What is known so far; more can follow |
| Data Protection Board of India | At once, then the details within 72 hours of knowing | What happened, when, where, how many people, likely harm, what was done |
| Every person affected | At once, by email and in the app, in their language | What happened, what it can mean for them, what we did, what they should do, whom to write to |

There is no smallest size: every personal data breach is told, even one person's.

Message to people, to fill in (English; the Hindi goes with it):

> On [date] we found that [what happened]. Your [kinds of data] [was seen / may have been seen] by someone who shouldn't have. [What was not affected.] We have [what we did]. Please [what to do]. We are sorry. Write to [contact]; we answer every message.

> [तारीख] को हमें पता चला कि [क्या हुआ]। आपकी [किस तरह की जानकारी] किसी ऐसे व्यक्ति ने [देखी है / देखी हो सकती है] जिसे नहीं देखनी चाहिए थी। [क्या सुरक्षित रहा।] हमने [क्या किया]। कृपया [क्या करें]। हमें खेद है। [संपर्क] पर लिखें; हम हर संदेश का जवाब देते हैं।

## 4. Repair and learn (within two weeks)

Fix the cause with a test that fails without the fix, restore from a backup if data was changed (`scripts`, README), and add a short account to `Project Notes.md`: what happened, how it was found, what changed.

## Before the first real user

- [ ] The grievance officer's name and a mailbox someone reads every day
- [ ] Two-step log-in on GitHub, Supabase, Cloudflare, Expo, Google and Meta
- [ ] `health.yml` on, with its emails going to that mailbox
- [ ] Read this page through once together, as a practice
