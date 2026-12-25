import type { Group } from './types';

export const groups: readonly Group[] = [
  {
    id: 'start',
    title: 'Add your bills',
    topics: [
      {
        id: 'add-bill',
        title: 'Add a bill or warranty card',
        about:
          'Take a photo of a paper bill, pick a photo or PDF, or type it in. Your phone reads the shop, date, price and model for you.',
        steps: [
          'Tap + in the app.',
          'Choose Scan bill, Upload, or Type it in.',
          'Check what was read and correct anything that’s wrong.',
          'Tap Save. Reminders are set for you.',
        ],
        notes: ['Reading happens on your phone, so it works without internet.'],
        words: 'scan camera photo pdf upload receipt invoice new item manual type ocr',
      },
      {
        id: 'share-to-sambhal',
        title: 'Save a bill from another app',
        about:
          'Got a bill as a photo or PDF in WhatsApp, Gmail or your files? Send it to Sambhal without saving it first.',
        steps: [
          'Open the photo or PDF in the other app and tap Share.',
          'Choose Sambhal.',
          'Pick New item, Add to existing item or Renewal document, then save.',
        ],
        words: 'whatsapp gmail email files share forward import attachment order',
      },
      {
        id: 'voice',
        title: 'Add by voice',
        about:
          'Say what you bought and Sambhal fills in the details. For example: “Bought a Sony TV from Reliance Digital yesterday for 54,990 with 1 year warranty”.',
        steps: [
          'Tap +, then Voice.',
          'Tap the microphone and speak, in English or Hindi.',
          'Check the details, then save.',
        ],
        notes: [
          'Sambhal never keeps the sound. On some phones, Google or Apple turns it into text.',
          'The Free plan has 5 tries. Plus and Family have no limit.',
        ],
        words: 'speak microphone talk hindi say dictate',
      },
      {
        id: 'ai-reading',
        title: 'Let AI read your bills',
        about:
          'For crumpled, long or handwritten bills, an AI service can read more than your phone can. It’s off until you turn it on.',
        steps: ['Open Settings, Privacy and consents.', 'Turn on AI reading.'],
        notes: [
          'The Free plan has 5 tries. Plus reads up to 300 bills a month, and a family on the Family plan shares 300.',
          'Your bills aren’t used to train AI.',
        ],
        words: 'artificial intelligence gemini automatic extract handwriting limit',
      },
      {
        id: 'sign-in',
        title: 'Log in, or change how you log in',
        about:
          'There’s no password. Log in with a code sent to your email, or with Google. Use the same account on every phone and on this website.',
        steps: [
          'To change your email or link Google, open Settings, Ways to sign in.',
          'Keep at least two ways, so you can still get in if you lose one.',
        ],
        notes: ['No code? Wait a minute, look in spam, and check the email for typing mistakes.'],
        words: 'login password otp code google account email signin sign up',
      },
    ],
  },
  {
    id: 'things',
    title: 'Look after your things',
    topics: [
      {
        id: 'find',
        title: 'Find anything you saved',
        about:
          'Search looks through names, shops, brands, serial numbers and the words on your bills. It works without internet.',
        steps: [
          'Tap Search on Home and type a word.',
          'Or open Items and use Filters: status, category or room.',
        ],
        words: 'search filter lost where sort category room offline',
      },
      {
        id: 'warranties',
        title: 'Warranties and return windows',
        about:
          'One thing can have several covers: the main warranty, an extended one, a longer one for a part like the compressor, and the days you have to return it.',
        steps: [
          'Open the thing and tap More.',
          'Choose Add coverage, pick the kind and enter the dates.',
        ],
        notes: [
          'Covers that end within 30 days are shown as expiring.',
          'If the bill doesn’t say how long the warranty is, Sambhal may suggest the usual one. Check it.',
        ],
        words: 'guarantee extended amc part compressor return expiry status covered coverage insurance',
      },
      {
        id: 'calendar',
        title: 'Calendar',
        about:
          'See every warranty end and renewal in a month or as a list. Dots show the days when something is due.',
        steps: [
          'In the app, open Calendar.',
          'On the website, open Calendar in your dashboard. Save as a calendar file puts the dates in Google Calendar, Outlook or Apple Calendar.',
        ],
        words: 'dates month agenda google outlook apple ics due',
      },
      {
        id: 'service-history',
        title: 'Service history',
        about:
          'Write down each repair or service: what was done, what it cost and who did it, with a photo of the receipt.',
        steps: ['Open the thing and tap More.', 'Choose Add service record.'],
        words: 'repair maintenance technician cost record',
      },
      {
        id: 'insights',
        title: 'See what you spent',
        about: 'Your spending by category, shop and year, and how much of it is still covered.',
        steps: ['Open Settings, Insights.'],
        words: 'money total spending value chart report',
      },
      {
        id: 'sold',
        title: 'Sold it or gave it away',
        about: 'Reminders for the thing stop, but its bill stays with you.',
        steps: [
          'Open the thing and tap More.',
          'Choose Mark as sold, given away or disposed, or Archive.',
        ],
        words: 'archive delete remove dispose old',
      },
    ],
  },
  {
    id: 'reminders',
    title: 'Reminders and renewals',
    topics: [
      {
        id: 'reminders',
        title: 'Reminders before something ends',
        about:
          'Sambhal reminds you 30, 7 and 1 days before a warranty ends, 2 days before and on the last day to return something, and 15 days, 3 days and on the day for insurance and PUC.',
        steps: [
          'To change the days for everything, open Settings, Reminders and quiet hours.',
          'To change them for one thing, open it and tap its reminders.',
        ],
        notes: ['Reminders on your phone are on every plan and work without internet.'],
        words: 'notification alert timing days before notify',
      },
      {
        id: 'renewals',
        title: 'Insurance, PUC, servicing and subscriptions',
        about:
          'Add anything that comes round again: vehicle or health insurance, PUC, servicing, AMC, subscriptions and ID documents.',
        steps: [
          'On Home, open Renewals and add one.',
          'Choose what it is, the next due date and how often it repeats. You can attach the policy or certificate.',
          'When you have paid, tap Mark as renewed. The next date is set for you.',
        ],
        notes: ['The Free plan has 5 renewals. Plus and Family have no limit.'],
        words: 'policy car bike pollution licence passport repeat yearly amc bill subscription',
      },
      {
        id: 'quiet-hours',
        title: 'Quiet hours',
        about: 'No reminder makes a sound at night. Quiet hours are 9 pm to 8 am until you change them.',
        steps: ['Open Settings, Reminders and quiet hours.', 'Choose the hours.'],
        words: 'night sleep silent do not disturb time',
      },
      {
        id: 'no-reminder',
        title: 'I didn’t get a reminder',
        about: 'Most often the phone is holding notifications back. This finds out in a minute.',
        steps: [
          'Open Settings, Reminders and quiet hours, and tap Send a test reminder.',
          'If nothing comes, allow notifications for Sambhal in your phone’s settings.',
          'If Allow on-time reminders is shown, turn it on.',
          'On some phones, also let Sambhal run in the background.',
        ],
        words: 'missing late notification battery background not working problem permission',
      },
      {
        id: 'monthly-email',
        title: 'Monthly summary by email',
        about: 'Once a month, an email with what ends or is due soon. For Plus and Family.',
        steps: ['Open Settings, Reminders and quiet hours.', 'Turn on the monthly summary.'],
        notes: ['Every email has a link to stop them.'],
        words: 'digest newsletter unsubscribe mail',
      },
    ],
  },
  {
    id: 'claims',
    title: 'When something breaks',
    topics: [
      {
        id: 'claim',
        title: 'Claim a warranty',
        about:
          'Sambhal makes a claim kit: one PDF with the bill, serial number and dates, and a message ready to send to the brand.',
        steps: [
          'Open the thing and tap Claim warranty.',
          'Say what’s wrong, and add a photo if you like.',
          'Check the kit, then send it by WhatsApp or email, call the brand, or share the PDF.',
        ],
        notes: ['The Free plan has 2 claim kits. Plus and Family have no limit.'],
        words: 'broken repair brand customer care kit pdf not working damage',
      },
      {
        id: 'claim-status',
        title: 'Follow a claim',
        about: 'Keep the complaint number, notes and what happened, until it’s solved.',
        steps: [
          'Open the thing and tap the open claim.',
          'Add the complaint number, or tap Add update.',
          'Tap Mark resolved when it’s done.',
        ],
        words: 'complaint number status technician visit resolved rejected track',
      },
      {
        id: 'is-this-covered',
        title: 'Ask “Is this covered?”',
        about:
          'Ask in your own words, in English or Hindi. AI answers from the warranty papers you saved. For Plus and Family.',
        steps: ['Open the thing and tap Is this covered?', 'Type your question.'],
        notes: ['It can be wrong. The brand’s own terms decide.'],
        words: 'question ai terms conditions accident water damage',
      },
      {
        id: 'complaint-letter',
        title: 'The brand refused my claim',
        about:
          'Sambhal shows what you can do next, and AI can draft a complaint letter for you to check and send.',
        steps: [
          'Open the claim, tap Add update and choose Rejected.',
          'Tap Draft a complaint, say what went wrong and what you want.',
          'Read it, correct it, then send it with your papers.',
        ],
        notes: [
          'The National Consumer Helpline is 1915. The call is free.',
          'The Free plan has 5 tries of AI letters. This is general information, not legal advice.',
        ],
        words: 'refused rejected consumer court helpline 1915 legal letter jagriti',
      },
      {
        id: 'service-centres',
        title: 'Find a service centre',
        about: 'The brand’s customer care number, and service centres near you.',
        steps: [
          'Open the thing, tap Claim warranty and find the number, or open More and find a centre.',
          'Use your location, or type a place.',
        ],
        notes: [
          'Your exact location stays on your phone.',
          'Before you pay, call the brand and check that the centre is its own.',
        ],
        words: 'customer care phone number repair shop near me map toll free',
      },
    ],
  },
  {
    id: 'family',
    title: 'Family',
    topics: [
      {
        id: 'family-vault',
        title: 'Share with your family',
        about:
          'A family vault keeps shared bills in one place, for up to 6 people. What you don’t move there stays only yours.',
        steps: [
          'Open Family and create a vault.',
          'Tap Invite, and send the link or show the QR code.',
          'They open it, or go to Family, Join with an invite, and type the code.',
        ],
        notes: [
          'Each invite is for one person and lasts 7 days.',
          'Making a vault needs the Family plan. Joining one is free.',
        ],
        words: 'invite join member code qr parents wife husband share vault group',
      },
      {
        id: 'family-roles',
        title: 'Who can do what',
        about:
          'The owner controls the vault. Admins can also manage members. Members add and edit shared things. Viewers only look.',
        steps: ['Open Family and tap a person to change their role or remove them.'],
        notes: ['An owner chooses a new owner before leaving.'],
        words: 'owner admin member viewer permission role leave remove',
      },
      {
        id: 'family-things',
        title: 'Share a thing, and choose who is reminded',
        about: 'Move a thing between your own things and the family’s, and choose who gets its reminders.',
        steps: [
          'Open the thing, tap More and choose Move to family vault, or Move to my own things.',
          'To choose who is reminded, tap the names beside Reminds.',
        ],
        words: 'move personal private shared reminders who',
      },
      {
        id: 'simple-mode',
        title: 'Simple Mode, for parents',
        about:
          'Big text, fewer buttons and reminders read aloud. Somebody in the family can look after the settings.',
        steps: [
          'On their phone, open Settings, Mode and choose Simple.',
          'Or, if you’re the vault’s owner or admin, open Family, tap them and turn on Use Simple Mode.',
        ],
        words: 'elderly old people big text large easy read aloud accessibility senior',
      },
    ],
  },
  {
    id: 'safety',
    title: 'Safety and privacy',
    topics: [
      {
        id: 'backup',
        title: 'Backup, and moving to a new phone',
        about:
          'Everything is saved on your phone first, then backed up. On a new phone, log in with the same account and it all comes back.',
        steps: [
          'Before you stop using the old phone, open Settings, Backup.',
          'Check that every bill is backed up, or tap Back up now.',
          'On the new phone, log in with the same email or Google account.',
        ],
        notes: [
          'You can back up on Wi-Fi only, to save mobile data.',
          'The Free plan backs up 5 items. Plus has 5 GB and Family 20 GB for bills.',
        ],
        words: 'restore lost phone new phone sync cloud storage transfer reinstall',
      },
      {
        id: 'app-lock',
        title: 'App lock',
        about: 'Opens Sambhal only with your fingerprint, face or phone lock.',
        steps: ['Open Settings, App lock.', 'Turn on Lock Sambhal, and choose how soon it locks.'],
        words: 'fingerprint face pin password security biometric hide',
      },
      {
        id: 'extra-private',
        title: 'Extra private things',
        about:
          'Locks a thing’s details and bills on your phone, so that not even Sambhal can read them.',
        steps: [
          'Open the thing, tap More and choose Make extra private.',
          'Write down the recovery code and keep it away from your phone.',
        ],
        notes: [
          'If you lose your phones and the code, it’s gone for good. We can’t get it back.',
          'You won’t find it in search, on the website or in the family vault.',
          'The Free plan has 1. Plus and Family have no limit.',
        ],
        words: 'encryption encrypted secret hidden recovery code jewellery gold end-to-end',
      },
      {
        id: 'export',
        title: 'Download all your data',
        about:
          'Get everything as a PDF to read, a spreadsheet, or a full backup with every bill and photo.',
        steps: ['Open Settings, Export my data.', 'Choose PDF, CSV or Full backup (ZIP).'],
        words: 'csv excel zip pdf download copy',
      },
      {
        id: 'consents',
        title: 'Choose what Sambhal may do',
        about: 'AI reading and usage analytics are both off until you turn them on.',
        steps: ['Open Settings, Privacy and consents.', 'Turn each one on or off at any time.'],
        words: 'privacy permission analytics tracking data consent',
      },
      {
        id: 'delete-account',
        title: 'Delete your account',
        about:
          'You’re signed out everywhere at once, and your things are erased within 30 days. What you shared in a family vault stays with the family.',
        steps: [
          'Export your data first if you want a copy.',
          'Open Settings, Delete account. Without the app, use the Delete account page on this website.',
        ],
        words: 'erase remove close account data deletion',
      },
    ],
  },
  {
    id: 'sharing',
    title: 'Sell or hand over',
    topics: [
      {
        id: 'share-link',
        title: 'Share a thing by link',
        about:
          'A page that a buyer can open, with the warranty that’s left. Your name, address, phone number and bill are never on it.',
        steps: [
          'Open the thing, tap More and choose Share by link.',
          'Choose what they can see, and for how many days.',
          'To stop it early, open Settings, Shared links.',
        ],
        words: 'buyer sell olx resale url stop sharing',
      },
      {
        id: 'resale-pdf',
        title: 'Resale PDF',
        about: 'A PDF for the next owner with the warranty and service history.',
        steps: [
          'Open the thing, tap More and choose Share resale PDF.',
          'Choose whether to hide your name, address and the price you paid.',
        ],
        words: 'handover second hand used sell buyer',
      },
    ],
  },
  {
    id: 'more',
    title: 'Website, plans and settings',
    topics: [
      {
        id: 'web-dashboard',
        title: 'Use Sambhal on a computer',
        about:
          'Log in on this website with the same account to see, add and edit your things, upload and download bills, and look at the calendar and family.',
        notes: [
          'You’re logged out when you close the tab.',
          'Scanning, reminders and extra private things are only in the app.',
        ],
        words: 'web browser laptop pc desktop dashboard online',
      },
      {
        id: 'plans',
        title: 'What’s in each plan',
        about:
          'Free backs up 5 items and has 5 renewals, 2 claim kits, 1 extra private thing, and 5 tries each of AI reading, AI letters and voice. Plus removes these limits for one person. Family does it for up to 6 people, with a shared vault.',
        steps: ['Open Settings, Plan to see your plan and what you have used.'],
        notes: [
          'Have a paid plan? Log in to the app with the same account and it turns on by itself.',
          'If a paid plan ends, everything you saved stays on your phone.',
        ],
        words: 'free plus family limit upgrade subscription premium storage paid',
      },
      {
        id: 'language-theme',
        title: 'Language and theme',
        about:
          'Use Sambhal in English or Hindi, in light, dark or high contrast colours, or let it follow your phone.',
        steps: ['Open Settings and tap Language or Theme.'],
        words: 'hindi english dark mode light contrast colour',
      },
      {
        id: 'help',
        title: 'Get help, or tell us something',
        about: 'We read every message.',
        steps: [
          'In the app, open Settings, Send feedback. You can add a screenshot.',
          'On this website, use Send feedback at the bottom of the page.',
        ],
        words: 'support contact bug problem idea feature request email',
      },
    ],
  },
];
