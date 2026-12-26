// Privacy policy, terms and support. DRAFT: needs a lawyer's review before the site is published
// (docs/Progress.md, pending items). It describes what the app does today; change both together.
import { type Lang, site } from './site';

export interface Doc {
  title: string;
  description: string;
  version?: string;
  updated?: string;
  short?: string[];
  sections: { title: string; text?: string[]; list?: string[] }[];
}
export type LegalPage =
  'privacy' | 'terms' | 'refunds' | 'fair-design' | 'about' | 'contact' | 'support';

const UPDATED = '2026-12-25';
const { seller } = site;

const en: Record<LegalPage, Doc> = {
  privacy: {
    title: 'Privacy policy',
    description: 'What Sambhal keeps, why, for how long, and how to see, correct or erase it.',
    version: '1.2',
    updated: UPDATED,
    short: [
      'No ads. We never sell your data.',
      'AI reads your bills only if you turn it on.',
      'Delete your account any time. It’s erased within 30 days.',
    ],
    sections: [
      {
        title: 'What we keep',
        list: [
          'Your account: email address, phone number if you sign in with one or give it to a family member you help, the name you choose, language and display settings. If you sign in with Google, Google gives us your name, email address and profile picture’s address, nothing else.',
          'What you add: bills and warranty cards, item details, prices, dates, renewals, claims and notes.',
          'Your family vault, if you join one: who is in it and what is shared there.',
          'Bills you forward by email or WhatsApp. For WhatsApp, also the number you link.',
          'Feedback you send from the app or this website, with your app version and phone model, or your browser’s name, and your email if you give it. A screenshot, if you add one. Feedback sent without an account is deleted after a year, with its screenshot.',
          'If you buy a plan: the plan, the amount, the dates and the payment’s number. Never your card number or UPI PIN.',
          'On this website: your email, if you join the waitlist. If you log in here, your browser keeps the log-in until you close the tab.',
        ],
      },
      {
        title: 'Why we keep it',
        text: [
          'To show your things on your phones, remind you, help you claim, and answer you. We don’t use it for advertising or to build a profile of you.',
        ],
      },
      {
        title: 'Your choices',
        text: [
          'These are off until you turn them on in the app, and you can turn them off again: Settings, Privacy and consents.',
        ],
        list: [
          'AI reading, if you turn it on: an AI service reads a bill to find the shop, date and warranty, or a thing’s papers to answer your question about its warranty. It can also draft a complaint letter from your claim, without your name or phone number.',
          'Your location, only when you tap “Use my location” to find service centres. The exact place stays on your phone. A rough one, to about a kilometre, goes to Google Maps for the search, without your name, and isn’t kept.',
          'Adding by voice: your phone turns what you say into text. Some phones send the sound to Google or Apple for that, under their own privacy policies. We never get or keep the sound, or the sentence: only the details you save.',
          'Bill forwarding: we take in bills you forward by email or WhatsApp. We never see your inbox or your other chats.',
          'Usage analytics: how the app is used, and technical reports when something in it breaks. Never your name, or what’s in your bills.',
        ],
      },
      {
        title: 'Who can see it',
        text: [
          'You, and the people in your family vault for what is shared there. They also see your name and email. If you help a family member in Simple Mode and add your phone number, only that person sees it. Your own things stay private.',
          'Anyone you send a share link to, for that one thing, until the link ends or you stop it. The page never shows your name, address, phone number or bill.',
          `Companies that run parts of Sambhal for us, only for that work: Supabase (accounts and database, in Mumbai), Cloudflare (files, email${site.turnstileKey ? ', this website, and checking that a person and not a robot asks for a log-in code' : ' and this website'}), Meta, if you log in with a code on WhatsApp, forward bills or get reminders there, Resend, if you turn on the monthly email, Google, if you sign in with Google or turn on AI reading, Razorpay, if you buy a plan: it gets your email address or phone number, takes the payment, and keeps its own records as the law requires, and Sentry and PostHog (both in the European Union), if you turn on usage analytics. If a page on this website or one of our servers breaks, Sentry also gets a technical report of the error, without your name, email or things. Google reads the bill, or the papers and your question, once, and doesn’t keep them for us or train its AI on them. We don’t keep your questions or the answers either, only whether an answer helped, if you tell us. Reminders sent from our server go through Expo and then Google or Apple to your phone.`,
          'Authorities, when the law requires it.',
        ],
      },
      {
        title: 'Extra-private things',
        text: [
          'If you make something extra private, its name, details, notes, prices and bills are locked on your phones before they are backed up. Only your phones, or your recovery code together with your account, can open them. We can’t read them, or get them back for you if you lose both.',
          'We can still see what kind of thing it is, its warranty, renewal, repair and claim dates, whether it is sold, given away or archived, how many bills, repairs and claims it has, how its claims are going, and each bill’s type, number of pages and size.',
          'Copies we could read, from before you made it private, are replaced once your phone has sent the locked ones, and are gone from our database backups within 35 days. A backup of your phone itself, such as iCloud, follows that company’s rules.',
        ],
      },
      {
        title: 'How long we keep it',
        list: [
          'Your account and things: until you delete them.',
          'After you delete your account: erased within 30 days, and from backups within 35 days.',
          'If you bought a plan: after you delete your account we keep the record of the sale, without your name, email or phone number.',
          'Files you forward by email: up to 90 days.',
          'The waitlist: until we have written to you, or you ask us to remove you.',
        ],
      },
      {
        title: 'Your rights',
        text: [
          'You can see, correct and download your data in the app, withdraw a consent, and delete your account. You can also name someone to use these rights if you die or can’t act. For any of this, or a complaint, write to us. If our answer doesn’t help, you can go to the Data Protection Board of India.',
        ],
      },
      {
        title: 'Safety and age',
        text: [
          'Data travels encrypted and is encrypted on our servers. If something goes wrong with your data, we will tell you and the Data Protection Board.',
          'Accounts are for people aged 18 or over.',
        ],
      },
      {
        title: 'Changes',
        text: [
          'If this policy changes in a way that matters, we will tell you in the app before it applies.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of use',
    description: 'The rules for using Sambhal, in plain words.',
    version: '1.3',
    updated: '2026-12-26',
    short: [
      'Your bills stay yours.',
      'Keep the originals: some shops and brands ask for them.',
      'Reminders help, but check important dates yourself.',
    ],
    sections: [
      {
        title: 'What Sambhal is',
        text: [
          `Sambhal is made and sold by ${seller.business}, a sole proprietorship of ${seller.name}, at ${seller.address}. “We” in these terms means the seller.`,
          'An app to keep bills, warranties and renewals, and be reminded of them. We are not a shop, a brand, an insurer or a lawyer. We don’t decide claims, and the app’s messages are not legal advice.',
        ],
      },
      {
        title: 'Your account',
        text: [
          'You must be 18 or over. Keep your email safe: whoever can read it can log in. Tell us if you think someone else has used your account.',
        ],
      },
      {
        title: 'What you add',
        text: [
          'It stays yours. You let us store and show it only to run Sambhal for you and the family you share it with. Add only what you have the right to keep, and nothing unlawful.',
        ],
      },
      {
        title: 'Family vaults',
        text: [
          'What you put in a family vault can be seen by everyone in it, and changed by most of them. It stays there if you leave. The owner and admins decide who is in it.',
        ],
      },
      {
        title: 'What to check yourself',
        text: [
          'Reading a bill can get things wrong, and a phone can miss a reminder. Check dates and amounts, and don’t rely on Sambhal alone for something like insurance. Keep your original bills.',
        ],
      },
      {
        title: 'Plans and price',
        text: [
          'The Free plan costs nothing. Whether to buy a paid plan is your choice; they are sold on this website, and the price, renewal and how to cancel are shown first.',
          'The Free plan has 5 items backed up, 5 renewals, 3 forwarded bills a month, 2 claim kits and 1 extra-private thing. It also has 5 tries each of AI bill reading, AI complaint letters, adding by voice and WhatsApp reminders. Claim kits and tries are given once, not every month. What you saved before a limit changed stays.',
          'Plus and Family have no limit on items or renewals. Bills can use 5 GB on Plus and 20 GB on Family, and AI reads up to 300 bills a month and answers or writes up to 100 questions and letters. On Family, everybody shares these limits.',
          'The price shown is the full price. The seller isn’t registered for GST, so no GST is charged. Your receipts are on this website, in Settings, under Your plan.',
          'You choose how to pay. A plan that renews automatically does so every month or every year, until you cancel it. A plan paid once runs for the month or year you paid for and is not charged again. Razorpay takes the payment; we never see your card number or UPI PIN. You can change plans: a bigger one starts at once, with the time left on your old plan taken off the price; any other change starts when the time you paid for ends. If a price changes, we tell you before it applies to you. Cancelling and refunds has its own page.',
        ],
      },
      {
        title: 'Changes to Sambhal',
        text: [
          'Sambhal is new and we keep improving it, so things may change or break. Export your data now and then.',
        ],
      },
      {
        title: 'Ending it',
        text: [
          'You can delete your account any time. We may close an account that breaks these terms or the law, and will tell you first when we can, so you can take your data.',
        ],
      },
      {
        title: 'Our responsibility',
        text: [
          'We work to keep Sambhal safe and running, but can’t promise it never fails. As far as the law allows, we don’t pay for indirect losses, such as a claim refused because a date was missed. Nothing here limits rights the law gives you as a consumer.',
        ],
      },
      {
        title: 'Law and changes',
        text: [
          'Indian law applies. If these terms change in a way that matters, we will tell you in the app first.',
        ],
      },
    ],
  },
  refunds: {
    title: 'Cancelling and refunds',
    description: 'How to cancel a paid Sambhal plan, and when you get your money back.',
    version: '2',
    updated: UPDATED,
    sections: [
      {
        title: 'Cancelling',
        text: [
          'Log in on this website, open Settings, then Your plan, and choose Cancel plan. It takes effect at once and nothing more is taken. Your plan stays on until the end of the time you paid for.',
          'A plan paid once doesn’t renew, so there is nothing to cancel.',
        ],
      },
      {
        title: 'Your money back',
        list: [
          'Your first plan, monthly or yearly: write to us within 7 days of your first payment for a Sambhal plan and we return all of it, whether it renews or was paid once. This is once per person. The plan ends when we refund it.',
          'Renewals: a monthly renewal isn’t refunded. If a yearly plan renews and you didn’t want it, write to us within 7 days of that payment and we return all of it. The plan then ends.',
          'Moving to a bigger plan: write to us within 7 days of the move. We return what you paid for it and put your old plan back, for the time it had left.',
          'A plan that starts later: you can cancel it for a full refund any time before it starts.',
          'Always refunded: a payment taken twice, taken after you cancelled, or for a plan that didn’t work as described and that we couldn’t fix.',
          'Otherwise, time you don’t use isn’t refunded. We charge nothing for cancelling. Nothing here limits your rights under consumer law.',
        ],
      },
      {
        title: 'How to ask',
        text: [
          'Write to us from your account’s email address, with the date and amount of the payment. We confirm that we have it within 48 hours. Refunds go back the way you paid, usually within 5 to 7 working days after we approve them.',
        ],
      },
      {
        title: 'What happens to your things',
        text: [
          'When a plan ends you are on the Free plan. Everything you saved stays on your phone, and what is already backed up stays backed up.',
        ],
      },
    ],
  },
  'fair-design': {
    title: 'No dark patterns: our certificate',
    description: 'Our yearly check and certificate that Sambhal doesn’t trick or push you.',
    sections: [
      {
        title: 'Certificate',
        text: [
          `${seller.business}, which makes and sells Sambhal, has checked the Sambhal app for Android and the website sambhal.roznio.com against India’s Guidelines for Prevention and Regulation of Dark Patterns, 2023. We certify that both are free from the 13 dark patterns the guidelines name.`,
          `Checked on 26 December 2026. Next check: by December 2027. Certified by ${seller.name}, proprietor, ${seller.business}.`,
          'This is our own certificate, as rule 4(15) of the Consumer Protection (E-Commerce) Rules, 2020 asks of every online seller. It was not issued by the government or an outside auditor.',
        ],
      },
      {
        title: 'What this is',
        text: [
          'India’s consumer rules name 13 “dark patterns”: tricks in an app or website that push people into something they didn’t choose. The seller of Sambhal checks the app and this website against them once a year, and after any change to how plans are sold.',
        ],
      },
      {
        title: 'What we found',
        text: [
          'We found one thing and removed it: a “Most popular” label on a plan in the app, which we had no numbers to support.',
        ],
      },
      {
        title: 'What we checked',
        list: [
          'False urgency: no countdowns, “last chance” or made-up demand. Dates shown are your own warranties and renewals.',
          'Basket sneaking: nothing is added to what you pay.',
          'Confirm shaming: saying no is a plain button. No words to make you feel bad.',
          'Forced action: a paid plan isn’t needed to keep using what you saved, and AI, the monthly email and usage analytics are never a condition.',
          'Subscription trap: you cancel in Settings, under Your plan, without calling or explaining. There is no trial that turns into a paid plan: free tries end by themselves, and need no card.',
          'Interface interference: Plus for a year is marked first in the list, and you can change it. Automatic renewal is never chosen for you.',
          'Bait and switch: you get the plan and price you picked.',
          'Drip pricing: the first price shown is the full price.',
          'Disguised advertisement: there are no ads.',
          'Nagging: we don’t send notifications to sell you a plan.',
          'Trick question: consents say plainly what turns on, and start off.',
          'Repeat billing: the amount and how often it is taken are shown before you pay, and on your plan afterwards.',
          'Harmful software: none, and no false warnings about your phone.',
        ],
      },
      {
        title: 'Seen something unfair?',
        text: [
          'Tell us with Send feedback, or write to the grievance officer named below. You get a ticket number, and we settle it within one month.',
        ],
      },
    ],
  },
  about: {
    title: 'About us',
    description: 'What Sambhal is, and who makes it.',
    sections: [
      {
        title: 'What we do',
        text: [
          'Sambhal keeps a family’s bills, warranties and renewals in one safe place, reminds you before they end, and gets the papers ready when you need to claim. It’s an app for your phone, with this website for a bigger screen.',
          'There are no ads, and we never sell your data. The Free plan costs nothing; the paid plans, Plus and Family, pay for the work.',
        ],
      },
      {
        title: 'Who we are',
        text: [
          'Sambhal is a product of Roznio, a small independent business in India. Seller details are on the Contact us page.',
        ],
      },
    ],
  },
  contact: {
    title: 'Contact us',
    description: 'How to reach Sambhal, and what happens to a complaint.',
    sections: [
      {
        title: 'Customer care',
        text: ['For help, a refund or anything else, write or call.'],
        list: [
          `Email: ${site.contact}`,
          `Phone: ${seller.phone}`,
          `Address: ${seller.business} (${seller.name}), ${seller.address}`,
        ],
      },
      {
        title: 'Complaints',
        text: [
          'Write to our grievance officer, named below, with your account’s email address and what went wrong. We confirm that we have it within 48 hours and settle it within one month.',
          'Or use Send feedback: you get a ticket number at once, and by email if you give your address. If you are logged in to the app and give your account’s own email, a copy of what you wrote comes with it.',
        ],
      },
    ],
  },
  support: {
    title: 'Support',
    description: 'Answers to common questions about Sambhal, and how to reach us.',
    sections: [
      {
        title: 'How do I add a bill?',
        text: [
          'Tap + in the app, then scan the bill, pick a photo or PDF, or type it in. Check what was read, then Save.',
        ],
      },
      {
        title: 'I have a new phone. Are my things safe?',
        text: [
          'Log in with the same email and your items, warranties and renewals come back. Photos and PDFs of bills come back too if they were backed up: on the old phone, look in Settings, Backup before you stop using it.',
        ],
      },
      {
        title: 'I didn’t get a reminder',
        text: [
          'Check that notifications for Sambhal are allowed in your phone’s settings, and that the reminder isn’t in your quiet hours (Settings, Reminders and quiet hours). On some phones, also let Sambhal run in the background.',
        ],
      },
      {
        title: 'The login code doesn’t arrive',
        text: [
          'Wait a minute, then look in spam. Check the email for typing mistakes before asking for another code.',
        ],
      },
      {
        title: 'How do I share with my family?',
        text: [
          'Open Family in the app, create a vault and send an invite. Each invite is for one person and lasts 7 days.',
        ],
      },
      {
        title: 'How do I get my data out?',
        text: ['Settings, Export my data. You get a PDF to read or a CSV for a spreadsheet.'],
      },
      {
        title: 'Is there an iPhone app?',
        text: ['Not yet. We’re coming to iPhone soon.'],
      },
      {
        title: 'Something else?',
        text: [
          'Use Send feedback on this website or in the app (Settings), or write to us at the address below.',
        ],
      },
    ],
  },
};

const hi: Record<LegalPage, Doc> = {
  privacy: {
    title: 'प्राइवेसी पॉलिसी',
    description: 'संभाल क्या रखता है, क्यों, कितने समय तक, और इसे कैसे देखें, सुधारें या मिटाएँ।',
    version: '1.2',
    updated: UPDATED,
    short: [
      'कोई विज्ञापन नहीं। हम आपका डेटा कभी नहीं बेचते।',
      'AI आपके बिल तभी पढ़ता है जब आप इसे चालू करते हैं।',
      'कभी भी अपना खाता हटाएँ। यह 30 दिनों में मिटा दिया जाता है।',
    ],
    sections: [
      {
        title: 'हम क्या रखते हैं',
        list: [
          'आपका खाता: ईमेल पता, फ़ोन नंबर अगर आप उससे लॉग इन करते हैं, आपका चुना हुआ नाम, भाषा और डिस्प्ले सेटिंग्स। अगर आप Google से साइन इन करते हैं, तो Google हमें आपका नाम, ईमेल पता और प्रोफ़ाइल फ़ोटो का पता देता है, और कुछ नहीं।',
          'जो आप जोड़ते हैं: बिल और वारंटी कार्ड, चीज़ों की जानकारी, कीमतें, तारीखें, रिन्यूअल, क्लेम और नोट।',
          'आपका परिवार वॉल्ट, अगर आप किसी में हैं: उसमें कौन है और क्या शेयर है।',
          'ईमेल या WhatsApp से फ़ॉरवर्ड किए गए बिल। WhatsApp के लिए, आपका जोड़ा हुआ नंबर भी।',
          'ऐप या इस वेबसाइट से आपकी भेजी हुई प्रतिक्रिया, ऐप के वर्ज़न और फ़ोन के मॉडल या ब्राउज़र के नाम के साथ, और आपका ईमेल और स्क्रीनशॉट अगर आप दें। बिना खाता भेजी गई प्रतिक्रिया, स्क्रीनशॉट समेत, एक साल बाद मिटा दी जाती है।',
          'अगर आप प्लान खरीदते हैं: प्लान, रकम, तारीखें और भुगतान का नंबर। आपका कार्ड नंबर या UPI पिन कभी नहीं।',
          'इस वेबसाइट पर: आपका ईमेल, अगर आप वेटलिस्ट में जुड़ते हैं। अगर आप यहाँ लॉग इन करते हैं, तो टैब बंद करने तक आपका ब्राउज़र लॉग इन याद रखता है।',
        ],
      },
      {
        title: 'हम इसे क्यों रखते हैं',
        text: [
          'आपके फ़ोन पर आपकी चीज़ें दिखाने, याद दिलाने, क्लेम में मदद करने और आपको जवाब देने के लिए। हम इसे विज्ञापन के लिए या आपकी प्रोफ़ाइल बनाने के लिए इस्तेमाल नहीं करते।',
        ],
      },
      {
        title: 'आपके विकल्प',
        text: [
          'ये तब तक बंद रहते हैं जब तक आप इन्हें ऐप में चालू न करें, और आप इन्हें फिर बंद कर सकते हैं: सेटिंग्स, गोपनीयता और सहमति।',
        ],
        list: [
          'AI रीडिंग, अगर आप इसे चालू करें: एक AI सेवा बिल पढ़कर दुकान, तारीख और वारंटी ढूँढती है, या किसी चीज़ के कागज़ पढ़कर उसकी वारंटी के बारे में आपके सवाल का जवाब देती है। यह आपके क्लेम से शिकायत की चिट्ठी भी लिख सकती है, आपके नाम और फ़ोन नंबर के बिना।',
          'आपकी जगह, सिर्फ़ तब जब आप सर्विस सेंटर ढूँढने के लिए “मेरी जगह इस्तेमाल करें” दबाते हैं। सही जगह आपके फ़ोन पर ही रहती है। खोज के लिए Google Maps को आपके नाम के बिना सिर्फ़ मोटी जगह (लगभग एक किलोमीटर तक) जाती है, और उसे रखा नहीं जाता।',
          'बोलकर जोड़ना: आपका फ़ोन आपकी बात को शब्दों में बदलता है। कुछ फ़ोन इसके लिए आवाज़ Google या Apple को भेजते हैं, उनकी अपनी प्राइवेसी पॉलिसी के अनुसार। आवाज़ या पूरा वाक्य हमें नहीं मिलता और हम उसे नहीं रखते: सिर्फ़ वही जानकारी जो आप सेव करते हैं।',
          'बिल फ़ॉरवर्डिंग: हम वे बिल लेते हैं जो आप ईमेल या WhatsApp से भेजते हैं। हम आपका इनबॉक्स या दूसरी चैट कभी नहीं देखते।',
          'इस्तेमाल के आँकड़े: ऐप कैसे इस्तेमाल होता है, और उसमें कुछ ख़राब होने पर तकनीकी रिपोर्ट। आपका नाम या आपके बिलों की जानकारी कभी नहीं।',
        ],
      },
      {
        title: 'इसे कौन देख सकता है',
        text: [
          'आप, और परिवार वॉल्ट में शेयर की गई चीज़ों के लिए उसके सदस्य। वे आपका नाम और ईमेल भी देखते हैं। अगर आप सिंपल मोड वाले किसी सदस्य की मदद करते हैं और अपना फ़ोन नंबर जोड़ते हैं, तो वह केवल उसी को दिखता है। आपकी अपनी चीज़ें प्राइवेट रहती हैं।',
          'जिसे आप किसी चीज़ का लिंक भेजते हैं, वह सिर्फ़ उसी चीज़ को देख सकता है, जब तक लिंक चले या आप उसे बंद न करें। उस पेज पर आपका नाम, पता, फ़ोन नंबर या बिल कभी नहीं दिखता।',
          `वे कंपनियाँ जो हमारे लिए संभाल के हिस्से चलाती हैं, सिर्फ़ उसी काम के लिए: Supabase (खाता और डेटाबेस, मुंबई में), Cloudflare (फ़ाइलें, ईमेल${site.turnstileKey ? ', यह वेबसाइट, और यह जाँच कि लॉग इन कोड कोई इंसान माँग रहा है, रोबोट नहीं' : ' और यह वेबसाइट'}), Meta, अगर आप WhatsApp पर आए कोड से लॉग इन करते हैं, वहाँ बिल भेजते हैं या रिमाइंडर पाते हैं, Resend, अगर आप मासिक ईमेल चालू करते हैं, Google, अगर आप Google से साइन इन करते हैं या AI रीडिंग चालू करते हैं, Razorpay, अगर आप प्लान खरीदते हैं: उसे आपका ईमेल पता या फ़ोन नंबर मिलता है, वह भुगतान लेता है और कानून के अनुसार अपना रिकॉर्ड रखता है, और Sentry और PostHog (दोनों यूरोपीय संघ में), अगर आप इस्तेमाल के आँकड़े चालू करते हैं। अगर इस वेबसाइट का कोई पेज या हमारा कोई सर्वर रुक जाए, तो Sentry को गड़बड़ी की तकनीकी रिपोर्ट भी जाती है, आपके नाम, ईमेल या चीज़ों के बिना। Google बिल को, या कागज़ों और आपके सवाल को, एक बार पढ़ता है, उन्हें हमारे लिए रखता नहीं और उनसे अपने AI को सिखाता नहीं। आपके सवाल और जवाब हम भी नहीं रखते, सिर्फ़ यह कि जवाब से मदद मिली या नहीं, अगर आप बताएँ। हमारे सर्वर से भेजे गए रिमाइंडर Expo और फिर Google या Apple के ज़रिए आपके फ़ोन तक पहुँचते हैं।`,
          'सरकारी अधिकारी, जब कानून के अनुसार ज़रूरी हो।',
        ],
      },
      {
        title: 'अतिरिक्त निजी चीज़ें',
        text: [
          'जब आप किसी चीज़ को अतिरिक्त निजी बनाते हैं, तो उसका नाम, जानकारी, नोट, कीमत और बिल बैकअप से पहले आपके फ़ोन पर ही लॉक हो जाते हैं। उन्हें सिर्फ़ आपके फ़ोन खोल सकते हैं, या आपके खाते के साथ आपका रिकवरी कोड। हम उन्हें नहीं पढ़ सकते, और दोनों खो जाएँ तो वापस भी नहीं ला सकते।',
          'हमें अब भी दिखता है कि यह किस तरह की चीज़ है, इसकी वारंटी, रिन्यूअल, मरम्मत और क्लेम की तारीखें, यह बिक गई, दे दी गई या आर्काइव है या नहीं, इसके कितने बिल, मरम्मत और क्लेम हैं, क्लेम कहाँ तक पहुँचे हैं, और हर बिल का प्रकार, पन्नों की संख्या और साइज़।',
          'निजी बनाने से पहले की जो कॉपियाँ हम पढ़ सकते थे, वे आपके फ़ोन से लॉक की हुई कॉपियाँ आते ही बदल दी जाती हैं, और हमारे डेटाबेस के बैकअप से 35 दिनों में हट जाती हैं। आपके फ़ोन के अपने बैकअप, जैसे iCloud, पर उस कंपनी के नियम लागू होते हैं।',
        ],
      },
      {
        title: 'हम इसे कितने समय तक रखते हैं',
        list: [
          'आपका खाता और चीज़ें: जब तक आप उन्हें न हटाएँ।',
          'खाता हटाने के बाद: 30 दिनों में मिटा दिया जाता है, और बैकअप से 35 दिनों में।',
          'अगर आपने प्लान खरीदा है: खाता हटाने के बाद हम बिक्री का रिकॉर्ड रखते हैं, आपके नाम, ईमेल और फ़ोन नंबर के बिना।',
          'ईमेल से भेजी गई फ़ाइलें: 90 दिनों तक।',
          'वेटलिस्ट: जब तक हम आपको लिख न दें, या आप हटाने को न कहें।',
        ],
      },
      {
        title: 'आपके अधिकार',
        text: [
          'आप ऐप में अपना डेटा देख, सुधार और डाउनलोड कर सकते हैं, सहमति वापस ले सकते हैं और खाता हटा सकते हैं। आप किसी को नामित भी कर सकते हैं जो आपकी मृत्यु या असमर्थता में ये अधिकार इस्तेमाल करे। इसके लिए, या शिकायत के लिए, हमें लिखें। हमारे जवाब से संतुष्ट न हों, तो आप भारत के डेटा संरक्षण बोर्ड के पास जा सकते हैं।',
        ],
      },
      {
        title: 'सुरक्षा और उम्र',
        text: [
          'डेटा एन्क्रिप्ट होकर जाता है और हमारे सर्वर पर भी एन्क्रिप्टेड रहता है। आपके डेटा के साथ कुछ गड़बड़ हुई, तो हम आपको और डेटा संरक्षण बोर्ड को बताएँगे।',
          'खाता 18 साल या उससे ज़्यादा उम्र के लोगों के लिए हैं।',
        ],
      },
      {
        title: 'बदलाव',
        text: ['अगर इस पॉलिसी में कोई ज़रूरी बदलाव होता है, तो लागू होने से पहले हम आपको ऐप में बताएँगे।'],
      },
    ],
  },
  terms: {
    title: 'उपयोग की शर्तें',
    description: 'संभाल इस्तेमाल करने के नियम, आसान शब्दों में।',
    version: '1.3',
    updated: '2026-12-26',
    short: [
      'आपके बिल आपके ही रहते हैं।',
      'असली बिल संभालकर रखें: कुछ दुकानें और कंपनियाँ उन्हें माँगती हैं।',
      'रिमाइंडर मदद करते हैं, पर ज़रूरी तारीखें खुद भी जाँचें।',
    ],
    sections: [
      {
        title: 'संभाल क्या है',
        text: [
          `संभाल को ${seller.business} बनाता और बेचता है, जो ${seller.name} की एकल स्वामित्व वाली फ़र्म है। पता: ${seller.address}। इन शर्तों में “हम” का मतलब विक्रेता है।`,
          'बिल, वारंटी और रिन्यूअल रखने और उन्हें याद दिलाने का ऐप। हम दुकान, ब्रांड, बीमा कंपनी या वकील नहीं हैं। क्लेम का फ़ैसला हम नहीं करते, और ऐप के संदेश कानूनी सलाह नहीं हैं।',
        ],
      },
      {
        title: 'आपका खाता',
        text: [
          'आपकी उम्र 18 साल या उससे ज़्यादा होनी चाहिए। अपना ईमेल सुरक्षित रखें: जो उसे पढ़ सकता है, वह लॉग इन कर सकता है। अगर लगे कि किसी और ने आपका खाता इस्तेमाल किया है, तो हमें बताएँ।',
        ],
      },
      {
        title: 'जो आप जोड़ते हैं',
        text: [
          'वह आपका ही रहता है। आप हमें इसे सिर्फ़ इसलिए रखने और दिखाने देते हैं ताकि संभाल आपके और आपके परिवार के लिए चल सके। वही जोड़ें जिसे रखने का आपको अधिकार है, और कुछ भी गैरकानूनी नहीं।',
        ],
      },
      {
        title: 'परिवार वॉल्ट',
        text: [
          'परिवार वॉल्ट में रखी चीज़ें उसके सभी सदस्य देख सकते हैं और ज़्यादातर बदल भी सकते हैं। आपके जाने पर भी वे वहीं रहती हैं। कौन सदस्य होगा, यह ओनर और एडमिन तय करते हैं।',
        ],
      },
      {
        title: 'जो आपको खुद जाँचना है',
        text: [
          'बिल पढ़ने में गलती हो सकती है, और फ़ोन से रिमाइंडर छूट सकता है। तारीखें और रकम जाँचें, और बीमा जैसी चीज़ों के लिए सिर्फ़ संभाल पर निर्भर न रहें। असली बिल संभालकर रखें।',
        ],
      },
      {
        title: 'प्लान और कीमत',
        text: [
          'फ़्री प्लान का कोई पैसा नहीं लगता। पेड प्लान खरीदना या न खरीदना आपकी मर्ज़ी है; ये इस वेबसाइट पर मिलते हैं, और कीमत, रिन्यूअल और रद्द करने का तरीका पहले दिखाया जाता है।',
          'फ़्री प्लान में 5 चीज़ों का बैकअप, 5 रिन्यूअल, महीने में 3 फ़ॉरवर्ड किए बिल, 2 क्लेम किट और 1 अतिरिक्त निजी चीज़ मिलती है। साथ में AI बिल रीडिंग, AI शिकायत पत्र, बोलकर जोड़ना और WhatsApp रिमाइंडर 5-5 बार आज़मा सकते हैं। क्लेम किट और ये मुफ़्त बार एक ही बार मिलते हैं, हर महीने नहीं। सीमा बदलने से पहले सहेजी हुई चीज़ें बनी रहती हैं।',
          'Plus और फ़ैमिली में चीज़ों और रिन्यूअल की कोई सीमा नहीं है। बिलों के लिए Plus में 5 GB और फ़ैमिली में 20 GB जगह है, और AI महीने में 300 तक बिल पढ़ता है और 100 तक सवालों के जवाब या पत्र लिखता है। फ़ैमिली में ये सीमाएँ सबकी मिलाकर हैं।',
          'दिखाई गई कीमत ही पूरी कीमत है। विक्रेता GST में रजिस्टर्ड नहीं है, इसलिए कोई GST नहीं लिया जाता। आपकी रसीदें इस वेबसाइट पर, सेटिंग्स में आपका प्लान के नीचे मिलेंगी।',
          'भुगतान का तरीका आप चुनते हैं। अपने आप रिन्यू होने वाला प्लान हर महीने या हर साल रिन्यू होता है, जब तक आप रद्द न करें। एक बार के भुगतान वाला प्लान उतने ही महीने या साल चलता है और दोबारा पैसा नहीं कटता। भुगतान Razorpay लेता है; आपका कार्ड नंबर या UPI पिन हमें कभी नहीं दिखता। आप प्लान बदल सकते हैं: बड़ा प्लान तुरंत शुरू होता है और पुराने प्लान के बचे समय का पैसा उसकी कीमत से घट जाता है; बाकी बदलाव तब शुरू होते हैं जब भुगतान किया हुआ समय ख़त्म हो। कीमत बदलने पर आप पर लागू होने से पहले बताया जाएगा। रद्द करने और रिफ़ंड का अलग पेज है।',
        ],
      },
      {
        title: 'संभाल में बदलाव',
        text: [
          'संभाल नया है और हम इसे बेहतर बनाते रहते हैं, इसलिए चीज़ें बदल या बिगड़ सकती हैं। समय-समय पर अपना डेटा एक्सपोर्ट करें।',
        ],
      },
      {
        title: 'इसे ख़त्म करना',
        text: [
          'आप कभी भी अपना खाता हटा सकते हैं। जो खाता इन शर्तों या कानून को तोड़े, उसे हम बंद कर सकते हैं, और जहाँ संभव हो पहले बताएँगे ताकि आप अपना डेटा ले सकें।',
        ],
      },
      {
        title: 'हमारी ज़िम्मेदारी',
        text: [
          'हम संभाल को सुरक्षित और चालू रखने की कोशिश करते हैं, पर यह वादा नहीं कर सकते कि यह कभी बंद नहीं होगा। कानून जहाँ तक अनुमति देता है, हम अप्रत्यक्ष नुकसान की भरपाई नहीं करते, जैसे तारीख छूटने से क्लेम का खारिज होना। उपभोक्ता के रूप में कानून से मिले आपके अधिकार इससे कम नहीं होते।',
        ],
      },
      {
        title: 'कानून और बदलाव',
        text: [
          'भारतीय कानून लागू होता है। अगर इन शर्तों में कोई ज़रूरी बदलाव होता है, तो हम पहले आपको ऐप में बताएँगे।',
        ],
      },
    ],
  },
  refunds: {
    title: 'रद्द करना और रिफ़ंड',
    description: 'संभाल का पेड प्लान कैसे रद्द करें, और पैसा कब वापस मिलता है।',
    version: '2',
    updated: UPDATED,
    sections: [
      {
        title: 'रद्द करना',
        text: [
          'इस वेबसाइट पर लॉग इन करें, सेटिंग्स में आपका प्लान खोलें और प्लान रद्द करें चुनें। यह तुरंत लागू होता है और आगे कोई पैसा नहीं कटता। जितने समय का भुगतान किया है, प्लान तब तक चालू रहता है।',
          'एक बार के भुगतान वाला प्लान रिन्यू नहीं होता, इसलिए उसे रद्द करने की ज़रूरत नहीं।',
        ],
      },
      {
        title: 'पैसा वापस',
        list: [
          'आपका पहला प्लान, महीने का या साल का: संभाल के प्लान के पहले भुगतान के 7 दिन के अंदर हमें लिखें, हम पूरा पैसा लौटा देंगे, चाहे प्लान रिन्यू होने वाला हो या एक बार के भुगतान वाला। यह हर व्यक्ति को एक बार मिलता है। पैसा लौटाने पर प्लान ख़त्म हो जाता है।',
          'रिन्यूअल: महीने के रिन्यूअल का पैसा वापस नहीं होता। साल का प्लान रिन्यू हो जाए और आप उसे नहीं चाहते थे, तो उस भुगतान के 7 दिन के अंदर हमें लिखें, हम पूरा पैसा लौटा देंगे। फिर प्लान ख़त्म हो जाता है।',
          'बड़ा प्लान लेने पर: बदलने के 7 दिन के अंदर हमें लिखें। उसके लिए चुकाया पैसा हम लौटा देंगे और आपका पुराना प्लान, जितना समय बचा था उतने के लिए, फिर चालू कर देंगे।',
          'बाद में शुरू होने वाला प्लान: शुरू होने से पहले कभी भी रद्द करके पूरा पैसा वापस ले सकते हैं।',
          'हमेशा वापस: दो बार कटा पैसा, रद्द करने के बाद कटा पैसा, या ऐसे प्लान का पैसा जो बताए अनुसार नहीं चला और जिसे हम ठीक नहीं कर पाए।',
          'इसके अलावा, बचे हुए समय का पैसा वापस नहीं होता। रद्द करने का कोई शुल्क नहीं है। उपभोक्ता कानून से मिले आपके अधिकार इससे कम नहीं होते।',
        ],
      },
      {
        title: 'कैसे माँगें',
        text: [
          'अपने खाते के ईमेल पते से हमें भुगतान की तारीख और रकम लिखें। मिलने की पुष्टि हम 48 घंटे में करते हैं। मंज़ूरी के बाद पैसा उसी तरीके से लौटता है जिससे आपने चुकाया था, आमतौर पर 5 से 7 कामकाजी दिनों में।',
        ],
      },
      {
        title: 'आपकी चीज़ों का क्या होगा',
        text: [
          'प्लान ख़त्म होने पर आप फ़्री प्लान पर आ जाते हैं। आपका सेव किया हुआ सब कुछ फ़ोन पर रहता है, और जिसका बैकअप हो चुका है वह बना रहता है।',
        ],
      },
    ],
  },
  'fair-design': {
    title: 'कोई डार्क पैटर्न नहीं: हमारा सर्टिफ़िकेट',
    description: 'हर साल की हमारी जाँच कि संभाल आपको न फुसलाए, न मजबूर करे।',
    sections: [
      {
        title: 'सर्टिफ़िकेट',
        text: [
          `संभाल बनाने और बेचने वाले ${seller.business} ने Android के संभाल ऐप और वेबसाइट sambhal.roznio.com को भारत की डार्क पैटर्न गाइडलाइंस, 2023 के हिसाब से जाँचा है। हम प्रमाणित करते हैं कि दोनों में गाइडलाइंस में बताए 13 डार्क पैटर्न में से कोई नहीं है।`,
          `जाँच की तारीख: 26 दिसंबर 2026। अगली जाँच: दिसंबर 2027 तक। प्रमाणित करने वाले: ${seller.name}, प्रोपराइटर, ${seller.business}।`,
          'यह हमारा अपना सर्टिफ़िकेट है, जैसा उपभोक्ता संरक्षण (ई-कॉमर्स) नियम, 2020 का नियम 4(15) हर ऑनलाइन विक्रेता से कहता है। इसे सरकार या किसी बाहरी ऑडिटर ने जारी नहीं किया है।',
        ],
      },
      {
        title: 'यह क्या है',
        text: [
          'भारत के उपभोक्ता नियम 13 “डार्क पैटर्न” बताते हैं: ऐप या वेबसाइट की ऐसी चालें जो लोगों से वह करवाती हैं जो उन्होंने चुना नहीं। संभाल का विक्रेता साल में एक बार, और प्लान बेचने के तरीके में हर बदलाव के बाद, ऐप और इस वेबसाइट को इनके हिसाब से जाँचता है।',
        ],
      },
      {
        title: 'हमें क्या मिला',
        text: [
          'एक चीज़ मिली और हमने उसे हटा दिया: ऐप में एक प्लान पर “सबसे लोकप्रिय” जैसा लेबल, जिसके लिए हमारे पास आँकड़े नहीं थे।',
        ],
      },
      {
        title: 'हमने क्या जाँचा',
        list: [
          'झूठी जल्दी: न उल्टी गिनती, न “आख़िरी मौका”, न बनावटी माँग। दिखने वाली तारीखें आपकी अपनी वारंटी और रिन्यूअल की हैं।',
          'चुपके से जोड़ना: आपके भुगतान में कुछ और नहीं जोड़ा जाता।',
          'शर्मिंदा करना: मना करने का बटन सीधा है। बुरा महसूस कराने वाले शब्द नहीं।',
          'ज़बरदस्ती: सहेजी हुई चीज़ें इस्तेमाल करने के लिए पेड प्लान ज़रूरी नहीं, और AI, मासिक ईमेल या इस्तेमाल के आँकड़े कभी शर्त नहीं हैं।',
          'सब्सक्रिप्शन का जाल: सेटिंग्स में, आपका प्लान के नीचे, बिना फ़ोन किए या वजह बताए रद्द करें। ऐसा कोई ट्रायल नहीं जो पेड प्लान बन जाए: मुफ़्त बार अपने आप ख़त्म होते हैं, और कार्ड नहीं माँगते।',
          'स्क्रीन से उलझाना: सूची में एक साल का Plus पहले से चुना दिखता है, और आप उसे बदल सकते हैं। अपने आप रिन्यू होना आपके लिए कभी पहले से नहीं चुना जाता।',
          'दिखाना कुछ, देना कुछ: आपको वही प्लान और कीमत मिलती है जो आपने चुनी।',
          'धीरे-धीरे बढ़ती कीमत: पहली दिखी कीमत ही पूरी कीमत है।',
          'छिपा विज्ञापन: कोई विज्ञापन नहीं है।',
          'बार-बार टोकना: हम प्लान बेचने के लिए नोटिफ़िकेशन नहीं भेजते।',
          'घुमावदार सवाल: सहमति साफ़ बताती है कि क्या चालू होगा, और शुरू में बंद रहती है।',
          'बार-बार कटौती: रकम और कितनी बार कटेगी, यह भुगतान से पहले और बाद में आपके प्लान पर दिखता है।',
          'नुकसान करने वाला सॉफ़्टवेयर: नहीं है, और फ़ोन के बारे में झूठी चेतावनी भी नहीं।',
        ],
      },
      {
        title: 'कुछ गलत लगा?',
        text: [
          '“प्रतिक्रिया भेजें” से बताएँ, या नीचे दिए शिकायत अधिकारी को लिखें। आपको टिकट नंबर मिलता है, और हम एक महीने में हल करते हैं।',
        ],
      },
    ],
  },
  about: {
    title: 'हमारे बारे में',
    description: 'संभाल क्या है, और इसे कौन बनाता है।',
    sections: [
      {
        title: 'हम क्या करते हैं',
        text: [
          'संभाल पूरे परिवार के बिल, वारंटी और रिन्यूअल एक सुरक्षित जगह रखता है, ख़त्म होने से पहले याद दिलाता है, और क्लेम के समय कागज़ तैयार करता है। यह आपके फ़ोन का ऐप है, और बड़ी स्क्रीन के लिए यह वेबसाइट है।',
          'यहाँ कोई विज्ञापन नहीं है, और हम आपका डेटा कभी नहीं बेचते। फ़्री प्लान का कोई पैसा नहीं लगता; काम का खर्च पेड प्लान, Plus और फ़ैमिली, से चलता है।',
        ],
      },
      {
        title: 'हम कौन हैं',
        text: [
          'संभाल, Roznio का प्रोडक्ट है, जो भारत का एक छोटा स्वतंत्र बिज़नेस है। विक्रेता की जानकारी “संपर्क करें” पेज पर है।',
        ],
      },
    ],
  },
  contact: {
    title: 'संपर्क करें',
    description: 'संभाल से कैसे संपर्क करें, और शिकायत का क्या होता है।',
    sections: [
      {
        title: 'ग्राहक सेवा',
        text: ['मदद, रिफ़ंड या किसी और बात के लिए लिखें या फ़ोन करें।'],
        list: [
          `ईमेल: ${site.contact}`,
          `फ़ोन: ${seller.phone}`,
          `पता: ${seller.business} (${seller.name}), ${seller.address}`,
        ],
      },
      {
        title: 'शिकायत',
        text: [
          'नीचे दिए शिकायत अधिकारी को अपने खाते के ईमेल पते के साथ लिखें कि क्या गड़बड़ हुई। मिलने की पुष्टि हम 48 घंटे में करते हैं और एक महीने में उसका हल करते हैं।',
          'या “प्रतिक्रिया भेजें” से लिखें: टिकट नंबर तुरंत मिलता है, और पता देने पर ईमेल से भी। अगर आप ऐप में लॉग इन हैं और अपने खाते का ही ईमेल देते हैं, तो आपके लिखे की कॉपी भी साथ आती है।',
        ],
      },
    ],
  },
  support: {
    title: 'सहायता',
    description: 'संभाल के बारे में आम सवालों के जवाब, और हमसे संपर्क कैसे करें।',
    sections: [
      {
        title: 'मैं बिल कैसे जोड़ूँ?',
        text: [
          'ऐप में + पर टैप करें, फिर बिल स्कैन करें, फ़ोटो या PDF चुनें, या खुद लिखें। जो पढ़ा गया उसे जाँचें, फिर सेव करें।',
        ],
      },
      {
        title: 'मेरा फ़ोन नया है। क्या मेरी चीज़ें सुरक्षित हैं?',
        text: [
          'उसी ईमेल से लॉग इन करें और आपकी चीज़ें, वारंटी और रिन्यूअल वापस आ जाएँगे। बिल की फ़ोटो और PDF का बैकअप हुआ हो तो वे भी वापस आती हैं: पुराना फ़ोन छोड़ने से पहले उसमें सेटिंग्स, बैकअप देख लें।',
        ],
      },
      {
        title: 'मुझे रिमाइंडर नहीं मिला',
        text: [
          'देखें कि फ़ोन की सेटिंग्स में संभाल के नोटिफ़िकेशन चालू हैं, और रिमाइंडर शांत समय में नहीं है (सेटिंग्स, रिमाइंडर और शांत समय)। कुछ फ़ोन पर संभाल को बैकग्राउंड में चलने देना भी ज़रूरी है।',
        ],
      },
      {
        title: 'लॉग इन कोड नहीं आता',
        text: ['एक मिनट रुकें, फिर स्पैम में देखें। दूसरा कोड माँगने से पहले जाँचें कि ईमेल सही लिखा है।'],
      },
      {
        title: 'मैं परिवार के साथ कैसे शेयर करूँ?',
        text: [
          'ऐप में परिवार खोलें, वॉल्ट बनाएँ और निमंत्रण भेजें। हर निमंत्रण एक व्यक्ति के लिए है और 7 दिन चलता है।',
        ],
      },
      {
        title: 'मैं अपना डेटा कैसे निकालूँ?',
        text: ['सेटिंग्स, मेरा डेटा एक्सपोर्ट करें। आपको पढ़ने के लिए PDF या स्प्रेडशीट के लिए CSV मिलती है।'],
      },
      {
        title: 'क्या iPhone ऐप है?',
        text: ['अभी नहीं। हम जल्द iPhone पर आ रहे हैं।'],
      },
      {
        title: 'कुछ और?',
        text: ['इस वेबसाइट पर या ऐप की सेटिंग्स में “प्रतिक्रिया भेजें” इस्तेमाल करें, या नीचे दिए पते पर हमें लिखें।'],
      },
    ],
  },
};

export const legal: Record<Lang, Record<LegalPage, Doc>> = { en, hi };
