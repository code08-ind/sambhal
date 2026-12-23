# Product Spec: Bill, Warranty & Home Admin Tracker (India-first)

Dec 5, 2026 · @Aryan Garg

## Summary

We are building an India-first app for Android and iOS that keeps every bill, warranty and household renewal in one place. It reminds people before anything expires and makes a warranty claim a one-tap job. Name: **Sambhal** (Hindi for "keep safe, look after").

The core idea alone will not win, because dozens of warranty trackers already exist. What we compete on:

1. **Weekly use, not yearly.** We track return windows, servicing, insurance, PUC and subscriptions, not only warranties.
2. **Near-zero effort to add a bill.** Scan, share from any app, forward an email to a personal address, or say it out loud.
3. **The best claim experience.** Claim Mode builds the full claim kit when something breaks.
4. **Built for Indian families.** Shared family vault, English and Hindi, and a Simple Mode for parents.
5. **Privacy as a feature.** Encrypted storage, no ads, no data selling, and AI only with consent.

### Decisions already made

| Topic | Decision |
| --- | --- |
| Market | India first, global later; English and Hindi at launch |
| Scope | Bills, warranties and wider home admin (renewals, servicing, documents) |
| Builder | Claude builds it with React Native and Expo for Android and iOS, plus a Next.js home page and web dashboard; published under your own name, no company for now |
| Privacy | Secure and private by default; encrypted at rest and in transit |
| Pricing | Free tier plus Plus and Family plans, monthly or yearly; no lifetime plan |
| Running cost | Supabase free tier for now; move to the paid plan once user numbers justify it |
| Family sharing | Included in the first version |
| Name | Sambhal (final), pending trademark and domain checks |

## Competitive landscape and positioning

The market is crowded but nobody leads it: most warranty apps have a few hundred to a few thousand installs. Scanning, OCR, expiry reminders and Gmail import are now standard, so none of them is a differentiator.

| App | Market | What it does well | Gap we can use |
| --- | --- | --- | --- |
| [WarrantyVault](https://apps.apple.com/us/app/id6758866183) | Global, iOS | Reminders at 30, 14, 7 and 1 days; offline, no sign-up | iOS only; warranties only |
| [WarrantyHub](https://apps.apple.com/app/id6759033483) | Global, iOS | AI scanning, Gmail import, AI chat on claims | iOS only; not India-specific |
| [Bill Vault](https://appgoblin.info/apps/com.earningfish.billvault) | India, Android | Warranty bills, reminders, dealer and toll-free contacts | About 338 installs; basic design |
| [Warranty Book](https://apps.apple.com/us/app/-/id6554007527) | India | Warranty cards, expiry alerts, call seller support | Warranties only |
| [OneDios](https://apps.apple.com/in/app/onedios/id1501954964) | India | Appliance warranties tied to service booking and AMCs | A services marketplace, not a personal vault |
| [WarrantyTrackr](https://play.google.com/store/apps/details?id=app.warrantytrackr&hl=en_US) | Global, Android | AI scanning plus a web app | No family or India features |

**Our position:** the household's memory for everything it owns and renews, made for Indian families. Competitors track a warranty; Sambhal runs the household's paperwork and does the work when something breaks.

What no competitor combines today: return windows plus home renewals, a forwarding email address, Claim Mode, a family vault, full Hindi support and a Simple Mode for elders.

## App name

Final name: **Sambhal**, with the store title "Sambhal: Bills, Warranty & Reminders". Sambhal means "keep safe, look after" in Hindi. It's short, easy for any age to say, and covers more than warranties. Searches on 5 December 2026 found no bill, warranty or document app using it.

| Name | Meaning | Status |
| --- | --- | --- |
| Sambhal | Keep safe, look after | Chosen; no clash found in app stores |
| Raseed / Rasid | Receipt | Taken: [Raseed](https://play.google.com/store/apps/details?id=com.raseedapp) is an Indian billing app |
| Pakka | Confirmed, genuine | Weak: [PakkaPanna](https://chrome-stats.com/d/com.waaydee.ledgerapp) already tracks expenses and bills |
| Bill Validity | Descriptive | Weak: generic and hard to own; many similar names |

Before the public launch, check:

- [ ] Trademark search on the IP India public search portal, classes 9 and 42
- [x] Domain: `sambhal.roznio.com`, on the company's domain (bought 23 Dec 2026); consider Sambhal's own domain as the app grows
- [ ] Handles on Instagram, X and YouTube
- [ ] Play Store and App Store name search on launch day

## Target users and personas

The first users are urban and semi-urban Indian households that buy appliances and electronics, shop on Amazon and Flipkart, and own a vehicle.

| Persona | Age | Need | What must work for them |
| --- | --- | --- | --- |
| Riya, young professional | 24 | Return windows on online orders, gadget warranties, subscriptions | Share from the Amazon or Gmail app in two taps; fast, modern UI |
| Amit, family manager | 38 | Appliance warranties, AMC, car insurance, PUC, servicing for the whole home | Family vault, claim kit, renewal calendar |
| Sunita, parent | 62 | Remember where the fridge bill is; call the service centre | Simple Mode: large text, voice, Hindi; the family adds bills for her |
| Kabir, student | 17 | Phone and laptop warranty, college documents | Free tier; quick scan |

Design rule: if Sunita can add a bill and find it again without help, the app is simple enough.

## Features and tiers

The free tier must be useful by itself, so people trust the app and tell others. Paid tiers add AI, more storage and family features, which are the things that cost us money to run.

### Feature list

| Area | Feature | Free | Plus | Family |
| --- | --- | --- | --- | --- |
| Capture | Document scanner with edge detection, saved as PDF | Yes | Yes | Yes |
| Capture | Import photos and PDFs; share from any app | Yes | Yes | Yes |
| Capture | On-device text reading fills date, store and amount | Yes | Yes | Yes |
| Capture | Personal forwarding address (name@roznio.com) for e-bills | 10 bills a month | Unlimited | Unlimited |
| Capture | AI extraction: product, model, serial, warranty period, GST, line items | No | Unlimited (fair use) | Unlimited (fair use) |
| Capture | Add by voice in English and Hindi | No | Yes | Yes |
| Track | Warranty, extended warranty and per-part warranty (for example a compressor) | Yes | Yes | Yes |
| Track | Return windows on online orders | Yes | Yes | Yes |
| Track | Home admin: insurance, PUC, servicing, AMC, subscriptions, ID documents | Up to 10 items | Unlimited | Unlimited |
| Track | Recurring service reminders (RO filter, AC service, car service) | Yes | Yes | Yes |
| Remind | Push reminders at 30, 7 and 1 days, plus custom times | Yes | Yes | Yes |
| Remind | Email digest of everything expiring this month | No | Yes | Yes |
| Claim | Claim Mode: invoice PDF, serial, photo, service centre number, drafted complaint | Yes | Yes | Yes |
| Claim | AI "Is this covered?" questions on your own warranty terms | No | Yes | Yes |
| Claim | AI help drafting a consumer complaint if a claim is refused | No | Yes | Yes |
| Organise | Search, categories, tags, rooms, timeline view | Yes | Yes | Yes |
| Organise | Spending insights by category, store and year | Basic | Full | Full |
| Organise | Export all data as PDF and CSV | Yes | Yes | Yes |
| Share | Resale handover: share a bill and remaining warranty with a buyer | Yes | Yes | Yes |
| Family | Shared family vault and roles | Join one vault | Join one vault | Owner, up to 6 members |
| Family | Simple Mode for elders, managed by a family member | Yes | Yes | Yes |
| Storage | Cloud backup and sync across devices | 10 items | 5 GB | 20 GB shared |
| Security | App lock with fingerprint or face, encrypted storage | Yes | Yes | Yes |
| Ads | No ads, ever | Yes | Yes | Yes |

### Pricing

| Plan | Monthly | Yearly |
| --- | --- | --- |
| Free | ₹0 | ₹0 |
| Plus | ₹129 | ₹999 |
| Family (up to 6 people) | ₹249 | ₹1,999 |

There is no lifetime plan, because AI and storage keep costing money for every user. Yearly is 37% below monthly for Plus and 29% below for Family, to push people toward yearly. The Play Store and App Store take a commission and GST is added on top, so confirm net revenue before launch. Launch offer: Plus free for the first 1,000 users for 6 months, in return for feedback.

Fair use: AI extraction on Plus and Family is unlimited within fair use. Cost is tracked per user, so a heavy user can't cost more than their plan brings in.

## Key user flows

Each main flow should take under 30 seconds and at most three taps before the user confirms.

### Onboarding (under 60 seconds)

1. Choose a language. Log in by email or mobile number with a one-time code, or with Google.
2. Choose a mode: Standard or Simple.
3. Pick what you own (fridge, AC, phone, car, bike) to set up reminder templates.
4. Allow notifications, with an explanation of why. Camera access is asked only on first scan.
5. Add the first bill, so the user gets something useful in the first session.

### Add a bill by scanning

1. Tap the big + button, then Scan.
2. The scanner detects edges and takes the photo automatically; add pages for multi-page bills.
3. Fields fill themselves (on the phone for free users, AI for Plus).
4. The user checks the fields, which have large touch targets. Warranty defaults to the brand's usual period.
5. Save. Reminders are scheduled at once.

### Add a bill from email

1. The user forwards an order or invoice email to their personal address.
2. The server reads the PDF attachment or email body and creates a draft.
3. A push says "New bill from Croma: LG washing machine. Review?"
4. One tap to confirm.

### Something broke: Claim Mode

1. Open the item, tap "Claim warranty".
2. The app shows remaining warranty days, or a clear warning if it has expired.
3. Take a photo of the fault (optional).
4. The app builds the claim kit: invoice PDF, serial, photo and a drafted message.
5. Buttons: call the service centre, send on WhatsApp, send by email, or share the PDF.
6. Track the claim: open, technician visited, resolved.

### Family vault

1. The owner creates the vault and invites members by link or QR code.
2. Each item is Personal or Family. Family items are visible to all members.
3. Reminders for a parent's items can also go to the owner's phone.

### Selling an item

1. Open the item, tap "Hand over".
2. The app creates a shareable PDF of the bill and remaining warranty, with personal details hidden.
3. Mark the item as sold. Its reminders stop.

## Design system, UX and accessibility

The design should feel calm, trustworthy and simple to use. Every screen answers one question: what needs my attention, and what should I do?

### Screens

| Screen | Purpose |
| --- | --- |
| Home | "Needs attention" cards (expiring soon, return windows closing, renewals due), then recent items |
| Add (+) | One big button: Scan, Upload, Forward email, Voice, Type manually |
| Items | All items, grouped by room or category, with filters (active, expiring, expired) |
| Item detail | Coverage ring showing time left, documents, reminders, service history, Claim and Hand over buttons |
| Calendar | Every expiry and renewal on a month view |
| Family | Members, shared items, invites |
| Settings | Language, mode, app lock, backup, export, delete account, privacy controls |

Navigation: four tabs at the bottom (Home, Items, Calendar, Family) and a floating + button.

### Visual language

- **Colour:** one calm primary colour (deep teal) and status colours: green for covered, amber for expiring within 30 days, red for expired. Every status also has an icon and a text label, never colour alone.
- **Type:** Inter for Latin script and Noto Sans Devanagari for Hindi. Body text 16 sp minimum; 20 sp in Simple Mode.
- **Shape:** rounded cards (12 dp radius), generous spacing on an 8 dp grid, no clutter.
- **Motion:** short, gentle transitions. Respect the system "reduce motion" setting.
- **Themes:** light, dark and high-contrast.
- **Signature element:** the coverage ring on each item shows time left at a glance, like a battery.

### Simple Mode for elders (ships in the MVP)

- Every feature of the app, in a larger and calmer layout. Home shows big buttons for Add bill, My things, Claim and Help; everything else is one tap away under More.
- Text 25% larger, touch targets at least 56 dp.
- Voice input everywhere; reads reminders aloud on request.
- No swipe gestures; every action is a visible button.
- A family member can manage the account remotely.

### Accessibility checklist

- [ ] Meets WCAG 2.2 AA contrast
- [ ] Touch targets at least 48 dp (56 dp in Simple Mode)
- [ ] Every control labelled for TalkBack and VoiceOver
- [ ] Supports system font scaling up to 200% without breaking layouts
- [ ] Works fully in English and Hindi, switchable in onboarding and Settings; more Indian languages only after v1, if users ask for them
- [ ] Works offline, and on low-end Android phones with 3 GB RAM
- [ ] Plain words: "Warranty ends in 12 days", not "Expiry: T-12"

## Tech stack and architecture

The app is offline-first: everything is saved on the phone first and synced to the cloud in the background. The app stays fast, works without internet, and reminders fire even when the server is down.

&#91;embedded content: system architecture · phone, Supabase, outside services\]

The phone holds a full copy of the user's data. The server adds backup, family sharing, email intake, AI and push, and the app keeps working if any of those are down.

| Layer | Choice | Why |
| --- | --- | --- |
| App framework | React Native with [Expo](https://expo.dev/sdk/58) (SDK 58), TypeScript, Expo Router | One codebase for Android and iOS; over-the-air fixes with EAS Update |
| UI | Custom component library on NativeWind, Reanimated for motion | Full control of design and accessibility |
| Local database | SQLite (expo-sqlite) with Drizzle ORM | Fast, offline, queryable on the phone |
| Sync | Custom sync: change log plus updated\_at timestamps; consider PowerSync later | Simple at first, no extra cost |
| State and data fetching | Zustand and TanStack Query | Small, well-known, easy to test |
| Document scanner | react-native-document-scanner-plugin (ML Kit on Android, VisionKit on iOS) | Native edge detection and PDF output |
| On-device text reading | Google ML Kit text recognition v2 | Free, offline; reads Latin text (the package we use has no Devanagari) |
| Secure storage | expo-secure-store (Keychain and Keystore), expo-local-authentication | App lock and key storage |
| Notifications | expo-notifications for reminders scheduled on the phone; Expo push service (FCM and APNs) from the server | Reminders work offline; server push as a backup |
| Backend | [Supabase](https://supabase.com/docs/pricing): Postgres, Auth, Edge Functions, row-level security | Managed Postgres that scales; can self-host later |
| File storage | Cloudflare R2 from the start | Supabase Free holds only 1 GB of files; R2 charges no egress fees |
| Email ingestion | [Cloudflare Email Routing and Email Workers](https://developers.cloudflare.com/email-routing/llms-full.txt), postal-mime parser | Free inbound email handled in code |
| AI | Gemini Flash-Lite-class vision model, called only from the server | Cheap per bill; API keys never ship in the app |
| Payments | Razorpay, on the website (it was RevenueCat with the app stores until 23 Dec 2026) | Handles subscriptions, renewals and receipts |
| Builds and releases | EAS Build, EAS Submit, EAS Update ([free plan](https://expo.dev/pricing.md) to start) | No Mac needed for iOS builds |
| Monitoring | Sentry for crashes, PostHog for product analytics (free tiers) | Find bugs and drop-off points |
| Testing | Jest, React Native Testing Library, Maestro for end-to-end flows | Tests each main flow before release |

**Login:** Google sign-in and email one-time codes are free. Phone OTP needs an SMS provider (such as MSG91) and costs money per SMS, so add it once revenue covers it. Languages: i18next with English and Hindi text files from day one; every screen is tested in both, and a native speaker checks the Hindi.

### Website and web dashboard

Both are one Next.js app in the same code repository as the phone app. They share types, Supabase access and the English and Hindi text files.

| Part | What it does | When |
| --- | --- | --- |
| Home page | Explains Sambhal; Play Store and App Store download buttons; waitlist; privacy policy, terms, support and account deletion pages, which the app stores ask for | Closed beta |
| Web dashboard | Log in with the same account; see all items, bills and expiry dates; add and edit details by typing or uploading a bill; download bills and claim kits | Public launch (v1) |
| Not on the web | Camera scanning, reminders, Simple Mode and buying a plan stay in the phone app; the dashboard links to the app for these | Always |

- **Framework:** Next.js with the App Router, TypeScript and Tailwind CSS. Same Supabase accounts as the phone app.
- **Hosting:** Cloudflare Workers, using [Cloudflare's recommended Next.js path](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs) (vinext) or the OpenNext adapter. Not Vercel's free plan: [Hobby is limited to non-commercial personal use](https://vercel.com/docs/limits/fair-use-guidelines), and a paid app is commercial, so Vercel would mean paying for Pro.
- **Security:** the same row-level security as the app, downloads through short-lived signed links, and sessions that expire after inactivity.

### Domain setup

Sambhal is on a subdomain of `roznio.com`, the owner's domain for all apps (bought 23 December 2026).

| Address | Use |
| --- | --- |
| sambhal.roznio.com | Home page, privacy policy, terms, support |
| sambhal.roznio.com/app | Web dashboard |
| name@roznio.com | Each user's bill forwarding address |

- Forwarding addresses are on `roznio.com` itself: Cloudflare Email Routing has a catch-all address only for the main domain, [not for a subdomain](https://developers.cloudflare.com/email-service/configuration/subdomains/). The domain's DNS is on Cloudflare.
- Login cookies stay limited to the Sambhal subdomain, so other apps on the domain and Sambhal never share sessions.
- The domain is one setting in the code, never typed into screens or emails. Moving to its own domain later means changing that value and keeping the old forwarding addresses working for at least a year.
- An own domain looks more trustworthy in a forwarding address and on store listings. Worth buying before the paid launch if budget allows.

## Data model

The same schema lives in Postgres on the server and in SQLite on the phone. Every table carries `id` (UUID), `vault_id`, `created_at`, `updated_at` and `deleted_at`, so sync and soft delete work the same everywhere. Row-level security means a user can only read rows in vaults they belong to.

| Table | Key fields | Notes |
| --- | --- | --- |
| users | phone or email, name, language, mode (standard or simple), plan | One row per person |
| vaults | name, owner\_id, type (personal or family) | Every user gets a personal vault; family vaults are shared |
| vault\_members | vault\_id, user\_id, role (owner, admin, member, viewer) | Family sharing and permissions |
| items | name, brand, model, serial, category, room, purchase\_date, price, store, status (active, sold, disposed) | One physical product or tracked thing |
| documents | item\_id, kind (invoice, warranty card, manual, photo, insurance policy), file\_key, pages, sha256, extracted\_json | Files live in object storage; the row holds metadata and extracted fields |
| coverages | item\_id, kind (warranty, extended, part, return window, AMC, insurance), part\_name, starts\_on, ends\_on, provider, terms\_text | One item can have several, such as 1 year overall plus 10 years on the compressor |
| renewals | vault\_id, kind (PUC, insurance, servicing, subscription, ID document), due\_on, repeat\_rule, amount | Recurring home admin not tied to a bill |
| reminders | target\_type, target\_id, fire\_at, channel (push, email), status | Generated from coverages and renewals |
| claims | item\_id, coverage\_id, status, opened\_on, notes, ticket\_no | Claim tracking |
| service\_centres | brand, city, phone, whatsapp, url | Shared reference data, filled over time |
| inbound\_emails | user\_id, from, subject, received\_at, status, draft\_item\_id | Audit of forwarded bills |
| ai\_jobs | document\_id, model, tokens, cost, status | Tracks AI cost per user for fair-use limits |
| consents | user\_id, purpose (ai\_processing, email\_ingest, analytics), granted\_at, withdrawn\_at | Proof of consent for the DPDP Act |

**Scale:** with indexes on (vault\_id, updated\_at) and on reminders(fire\_at), one Postgres instance handles hundreds of thousands of users. Files, not rows, are the real growth cost, which is why images are compressed and stored as PDFs.

## Bill ingestion, AI pipeline and reminders

Every bill passes through the same pipeline whatever its source: capture, read, review, schedule.

### Reading a bill

1. **On the phone (all users):** ML Kit reads the text offline. Rules find the date, price, GSTIN, store, name, brand, model, serial number and warranty. Free and private.
2. **AI (Plus and Family only):** the server sends the image or PDF to a vision model with a fixed JSON schema. It returns product, brand, model, serial, purchase date, price, GST, line items and any warranty terms printed on the bill.
3. **Warranty defaults:** if the bill gives no warranty period, the app suggests the usual period for that category and brand from a lookup table we build up over time.
4. **User review:** the user always confirms. Fields the AI is unsure of are highlighted.

AI rules: images are sent only with consent, never used for training (choose an API plan that guarantees this), and deleted from the provider after processing. Track cost per user in `ai_jobs` to enforce fair use.

### Email forwarding (instead of Gmail access)

Each user gets an address like `riya.k7x2@roznio.com`. Cloudflare Email Routing hands each incoming email to a Worker, which parses it and calls a Supabase Edge Function to create a draft. Only emails from the user's own verified addresses are accepted.

Why not connect Gmail directly: Google requires apps that handle Gmail data on servers to pass an [annual third-party security assessment](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification), which costs time and money. Forwarding avoids that and gives users more control. Revisit after product-market fit.

### Reminders

- **On the phone:** every reminder is scheduled locally as soon as an item is saved, so it fires offline.
- **From the server:** a daily scheduled job finds reminders due tomorrow and sends a push. This covers reinstalls and other devices in a family.
- **Email digest (paid):** a monthly summary of what expires next month.
- **WhatsApp (later):** WhatsApp reminders cost about [₹0.115 per utility message](https://www.freepressjournal.in/tech/how-much-does-india-have-to-pay-for-whatsapp-messages-from-october-1) before GST, plus any provider fees. Add them as a paid feature once revenue covers it.
- **Default timing:** warranty 30, 7 and 1 days before; return window 2 days and on the last day; insurance and PUC 15, 3 and 0 days. The user can change all of these.

## Security and privacy

Bills reveal addresses, phone numbers, purchases and spending, so security is part of the product, not an add-on. India's DPDP Rules were notified in November 2025, and most operating duties (notice, consent, security, breach reporting, erasure) take effect on [13 May 2027](https://conventuslaw.com/report/building-indias-digital-privacy-framework-an-overview-of-the-dpdp-rules-2025/). Building to them from day one costs little and is a selling point.

### Security controls

- TLS for all traffic; data encrypted at rest on the server and in storage.
- Postgres row-level security on every table; Edge Functions use the service key only on the server.
- Files in private buckets, accessed by short-lived signed URLs.
- App lock with fingerprint or face, and auto-lock after inactivity.
- Local database and cached files kept in app-private storage; keys in Keychain and Keystore.
- No API keys in the app bundle; AI and email processing only on the server.
- Rate limits on login, uploads and the email inbox; malware-type checks on attachments.
- Audit log of family vault access and sharing.
- Dependency scanning and OWASP MASVS checklist before each major release.
- Nightly database backup to separate storage by our own scheduled job, because Supabase Free has no backups; built-in backups once on the paid plan.

### Privacy and DPDP readiness

- [ ] Plain-language privacy notice in English and Hindi, shown before sign-up
- [ ] Separate, opt-in consent for AI processing, email ingestion and analytics; easy to withdraw in Settings
- [ ] Collect only what is needed; no contacts, location or advertising IDs
- [ ] Export all my data (PDF and CSV) and delete my account, both in-app
- [ ] Breach response plan: who decides, how users and the Data Protection Board are told
- [ ] Published grievance contact
- [ ] Choose server regions in or near India (Supabase Mumbai region) for speed and trust
- [ ] Contracts with AI and email providers that forbid training on user data

### Optional for later: end-to-end encrypted vault

A Plus feature where documents are encrypted on the phone with a key only the user holds. It's the strongest privacy, but server-side AI and email processing can't read those files, and a lost key means lost data. Offer it as a choice per item, not the default.

## Running cost plan

Sambhal launches on free tiers, including Supabase Free, and moves to paid plans only when usage requires it. The free database has no backups and pauses after a week without activity, so we add our own nightly backup. Real users and the daily reminder job should keep the project active.

| Stage | Users | Services | Approx. monthly cost |
| --- | --- | --- | --- |
| Build and closed beta | Up to 500 | Supabase Free, Cloudflare Free, Expo Free, Sentry and PostHog free tiers | About $0 |
| Public launch | Up to about 20,000 | Supabase Free, Cloudflare R2 for files, AI for paid users | About $0, plus AI costs for paid users |
| Growth | 100,000+ | Supabase Pro with larger compute, R2, AI, optional WhatsApp | Scales with usage; paid users should cover it |

Known limits and fees:

- **Supabase Free:** 500 MB database, 1 GB file storage, 50,000 monthly active users, 5 GB egress, paused after 1 week of inactivity, no backups ([pricing](https://supabase.com/docs/pricing)). File storage will run out first.
- **Supabase Pro:** $25 a month, including 8 GB database and 100,000 monthly active users ([breakdown](https://makerkit.dev/blog/saas/supabase-pricing)).
- **Cloudflare Email Workers:** the first [100,000 email triggers a day are free](https://blog.cloudflare.com:2096/announcing-route-to-workers).
- **Expo EAS:** the free plan includes a limited number of low-priority builds and updates each month ([plans](https://docs.expo.dev/billing/plans.md)).
- **AI:** Flash-Lite-class models cost a fraction of a rupee per bill. Check current rates on the provider's pricing page before launch; prices change often.
- **One-time and yearly fees:** Google Play developer account (one-time), Apple Developer Program (yearly), domain name.

Cost-saving rules: compress images to PDFs of about 200 to 400 KB per page, do text reading on the phone first, call AI only when needed, and keep WhatsApp for paid users.

### When to move to Supabase Pro

Move when any one of these happens:

- [ ] Database passes 400 MB of the 500 MB limit
- [ ] Monthly active users pass 40,000 of the 50,000 limit
- [ ] Egress is regularly above 4 GB of the 5 GB monthly limit
- [ ] Paying users join (recommended, so their data gets built-in backups)

Check these numbers weekly, so the switch is planned rather than forced by an outage.

## Roadmap

&#91;embedded content: roadmap · 4 phases, 3 gates\]

Each phase starts only when the gate above it is met. The durations are my estimates for one builder working with Claude; they will move once the MVP is under way.

## Launch and growth plan

Launch on Android first, because most Indian smartphone users are on Android, and launch iOS 2 to 4 weeks later from the same code. Growth should come from families and word of mouth, not ads.

1. **Before launch:** the Next.js home page with a waitlist; 50 to 100 beta testers from friends, family and your blog readers; fix the top 10 issues. At least 12 of these testers must stay in the Google Play closed test for 14 days in a row before the app can go public (see below).
2. **App store pages:** screenshots in English and Hindi, a 20-second video of Claim Mode, and keywords such as warranty tracker, bill organiser, invoice scanner and PUC reminder.
3. **Built-in growth:** family invites, resale handover PDFs with a "Made with Sambhal" footer, and "saved you ₹X" moments shared from the app.
4. **Content:** use your blog and short videos on "How to claim an AC warranty in India" and "Amazon return window rules". These help with search and build trust.
5. **Communities:** Reddit India, personal finance groups, housing society WhatsApp groups (ask admins first).
6. **Partnerships later:** appliance retailers and service companies (extended warranties, AMCs) are the likely revenue partners, never ad networks.

### Success metrics

| Metric | Target at 3 months after launch |
| --- | --- |
| Bills added in the first session | 60% of new users |
| Day-30 retention | 25% |
| Items per active user | 8 or more |
| Free-to-paid conversion | 2 to 4% |
| Play Store rating | 4.5 or higher |

These targets are my estimates for a utility app, not industry data. Adjust them after the beta.

### Publishing as an individual

Sambhal will be published under your own name, with no company for now. What that means:

- Your name appears as the developer on both app stores.
- **Google Play testing rule:** [personal accounts created after 13 November 2023](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en-EN) must run a closed test with at least 12 testers opted in for 14 days in a row before going public. Plan about 3 weeks for this inside the beta. Organisation accounts are exempt.
- **Privacy law:** you personally are responsible for users' data under the DPDP Act, so the security and privacy checklist matters even more.
- **Tax:** subscription income is personal income. Ask a chartered accountant about income tax and whether you need GST registration before charging users.
- **Switching later:** a [personal Play account can't be converted](https://dev.to/tizoc_araujo_3cd9fb67191f/google-play-personal-account-vs-organization-account-does-the-12-tester-rule-apply-to-you-242n) into an organisation account. Moving means registering a new account and transferring the app, so plan it if revenue grows.

## Risks and open questions

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Users forget the app between purchases | High | Return windows, renewals and servicing give weekly reasons to open it; monthly digest |
| Low willingness to pay in India | High | Generous free tier; low yearly price; Family plan as the main offer |
| AI misreads a bill | Medium | User always confirms; unsure fields highlighted; on-device fallback |
| Free-tier limits hit early (storage) | Medium | Compress files; R2 for files from day one; nightly backups; clear upgrade triggers |
| Data breach | High | RLS, encryption, private buckets, security review, breach plan |
| Store rejection (permissions, subscriptions) | Medium | Ask for camera and notifications only when needed; follow store billing rules |
| A big player (bank, retailer, Google) adds this feature | Medium | Stay independent of any one retailer; win on families, languages and claims |

### Open questions for you

- [ ] Trademark check for Sambhal before the public launch
- [ ] Move your portfolio domain's DNS to Cloudflare (needed for bill forwarding)
- [ ] Talk to a chartered accountant about income tax and GST on app income before charging users

## Sources

Checked on 5 December 2026. Prices and free-tier limits change often; confirm them before launch.

- [Supabase pricing](https://supabase.com/docs/pricing) and [Supabase Pro breakdown](https://makerkit.dev/blog/saas/supabase-pricing)
- [Expo SDK 58](https://expo.dev/sdk/58) and [Expo plans](https://docs.expo.dev/billing/plans.md)
- [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/llms-full.txt) and [Email Workers free usage](https://blog.cloudflare.com:2096/announcing-route-to-workers)
- [Google restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- [DPDP Rules 2025 timeline](https://conventuslaw.com/report/building-indias-digital-privacy-framework-an-overview-of-the-dpdp-rules-2025/)
- [WhatsApp India message rates](https://www.freepressjournal.in/tech/how-much-does-india-have-to-pay-for-whatsapp-messages-from-october-1)
- Competitors: [WarrantyVault](https://apps.apple.com/us/app/id6758866183), [WarrantyHub](https://apps.apple.com/app/id6759033483), [Bill Vault](https://appgoblin.info/apps/com.earningfish.billvault), [Warranty Book](https://apps.apple.com/us/app/-/id6554007527), [OneDios](https://apps.apple.com/in/app/onedios/id1501954964), [WarrantyTrackr](https://play.google.com/store/apps/details?id=app.warrantytrackr&hl=en_US)
