// Words on the website. Hindi must have every key English has (the type checks it).
import type { Lang } from './site';

const en = {
  name: 'Sambhal',
  homeTitle: 'Sambhal: bills, warranties and renewals, safely kept',
  homeDescription:
    'Keep every bill and warranty in one place, get reminded before anything expires, and claim in minutes. Made for Indian families, in English and Hindi.',
  skip: 'Skip to content',
  nav: {
    label: 'Main',
    features: 'Features',
    pricing: 'Pricing',
    help: 'Help',
    getApp: 'Get the app',
  },
  language: 'Language',
  footer: {
    label: 'Legal and help',
    made: '© 2026 Sambhal · Made in India',
    privacy: 'Privacy policy',
    terms: 'Terms of use',
    support: 'Support',
    delete: 'Delete account',
  },
  hero: {
    title: 'Every bill, warranty and renewal. Safely kept.',
    body: 'Snap a photo of a bill or forward it. Sambhal tracks every warranty, reminds you before it ends, and packs what you need to claim.',
  },
  waitlist: {
    email: 'Your email',
    join: 'Join the waitlist',
    note: 'One email when Sambhal is ready. Nothing else.',
    done: 'You’re on the list. We’ll write when Sambhal is ready.',
    badEmail: 'Check the email address.',
    failed: 'That didn’t work. Please try again in a while.',
  },
  stores: {
    play: 'Google Play',
    apple: 'App Store',
    get: 'Get it on',
    soon: 'Coming soon to',
  },
  phone: {
    label: 'The Sambhal app showing 38 things, two of them with the days of warranty left',
    hello: 'Namaste, Amit',
    things: '38 things',
    summary: '29 covered · 3 expiring soon',
    washer: 'LG Washing Machine',
    washerLeft: 'Covered · 723 days',
    fridge: 'Samsung 253L Fridge',
    fridgeLeft: '20 days left',
  },
  features: {
    title: 'What it does',
    list: [
      {
        title: 'Scan or forward bills',
        body: 'Take a photo of a paper bill, add a PDF, or forward an order. Your phone reads the shop, date and price.',
      },
      {
        title: 'Reminders before expiry',
        body: 'Return windows, warranties, car insurance, PUC and servicing, on the days you choose.',
      },
      {
        title: 'Ready to claim',
        body: 'One PDF with the invoice, serial number and dates, and a message to send to the brand.',
      },
      {
        title: 'For the whole family',
        body: 'Share bills in a family vault. Simple Mode has big text and fewer buttons, for parents.',
      },
    ],
  },
  pricing: {
    title: 'Simple pricing',
    beta: 'Everything is free during the beta. Paid plans start later, and we’ll tell you before they do.',
    plans: [
      { name: 'Free', price: '₹0', about: '100 items backed up' },
      { name: 'Plus', price: '₹599 a year', about: 'Unlimited items and renewals' },
      { name: 'Family', price: '₹1,099 a year', about: 'Plus for up to 6 people' },
    ],
  },
  version: 'Version {v} · Last updated {date}',
  inShort: 'In short',
  contact: 'Grievance officer',
  reply: 'We reply within 7 days',
  remove: {
    title: 'Delete your Sambhal account',
    intro: 'You can also do this in the app: Settings, Delete account.',
    cantLogIn: 'Can’t log in? Write to us from your account’s email address:',
    steps: [
      'You’re signed out on every phone straight away.',
      'Your items, bills, reminders and files are erased within 30 days. Backups are gone within 35 days.',
      'You leave your family vault. What you shared there stays with the family.',
      'A paid plan isn’t cancelled for you. Cancel it in Google Play or the App Store first.',
    ],
    logIn: 'First, log in',
    email: 'Your account’s email',
    sendCode: 'Email me a code',
    code: '6-digit code',
    codeSent: 'We sent a code to {email}.',
    check: 'Continue',
    otherEmail: 'Use another email',
    signedInAs: 'Logged in as {email}',
    owner: 'You own {vault}. Choose who owns it next, so the family keeps its things.',
    newOwner: 'New owner',
    copyFirst: 'Want a copy first? In the app, open Settings, Export my data.',
    type: 'Type DELETE to confirm',
    understand: 'I understand this can’t be undone.',
    cancel: 'Cancel',
    confirm: 'Delete my account',
    doneTitle: 'Your account is being deleted',
    done: 'You’re signed out everywhere. Everything is erased by {date}.',
    errors: {
      email: 'Check the email address.',
      noAccount: 'There’s no account with this email.',
      code: 'That code isn’t right, or it’s too old.',
      tooMany: 'Too many tries. Wait a few minutes.',
      failed: 'That didn’t work. Check your internet and try again.',
    },
  },
  join: {
    title: 'Join a family vault',
    body: 'Someone invited you to share bills and warranties on Sambhal. Open the app to see the invite.',
    open: 'Open in the Sambhal app',
    code: 'Or type this code in the app: Family, Join with an invite',
    noCode: 'This link has no invite code. Ask for a new invite.',
    noApp: 'Don’t have the app yet?',
  },
  notFound: {
    title: 'Page not found',
    body: 'This page has moved or never existed.',
    home: 'Go to the home page',
  },
};

type Text = typeof en;

const hi: Text = {
  name: 'संभाल',
  homeTitle: 'संभाल: बिल, वारंटी और रिन्यूअल, सब सुरक्षित',
  homeDescription:
    'हर बिल और वारंटी एक जगह रखें, खत्म होने से पहले याद दिलाएँ और मिनटों में क्लेम करें। भारतीय परिवारों के लिए, हिंदी और अंग्रेज़ी में।',
  skip: 'सीधे मुख्य भाग पर जाएँ',
  nav: { label: 'मुख्य', features: 'फ़ीचर्स', pricing: 'कीमत', help: 'मदद', getApp: 'ऐप लें' },
  language: 'भाषा',
  footer: {
    label: 'कानूनी जानकारी और मदद',
    made: '© 2026 संभाल · भारत में निर्मित',
    privacy: 'प्राइवेसी पॉलिसी',
    terms: 'उपयोग की शर्तें',
    support: 'सहायता',
    delete: 'अकाउंट हटाएँ',
  },
  hero: {
    title: 'हर बिल, वारंटी और रिन्यूअल। सुरक्षित एक जगह।',
    body: 'बिल की फ़ोटो लें या फ़ॉरवर्ड करें। संभाल हर वारंटी याद रखता है, खत्म होने से पहले बताता है और क्लेम के लिए ज़रूरी सब कुछ तैयार करता है।',
  },
  waitlist: {
    email: 'आपका ईमेल',
    join: 'वेटलिस्ट में जुड़ें',
    note: 'संभाल तैयार होने पर एक ईमेल। और कुछ नहीं।',
    done: 'आप लिस्ट में हैं। संभाल तैयार होने पर हम लिखेंगे।',
    badEmail: 'ईमेल पता जाँचें।',
    failed: 'यह नहीं हो पाया। थोड़ी देर बाद फिर कोशिश करें।',
  },
  stores: { play: 'Google Play', apple: 'App Store', get: 'यहाँ से लें', soon: 'जल्द आ रहा है' },
  phone: {
    label: 'संभाल ऐप में 38 चीज़ें, जिनमें से दो की वारंटी के बचे हुए दिन दिख रहे हैं',
    hello: 'नमस्ते, अमित',
    things: '38 चीज़ें',
    summary: '29 सुरक्षित · 3 जल्द खत्म',
    washer: 'LG वॉशिंग मशीन',
    washerLeft: 'सुरक्षित · 723 दिन',
    fridge: 'Samsung 253L फ्रिज',
    fridgeLeft: '20 दिन बाकी',
  },
  features: {
    title: 'यह क्या करता है',
    list: [
      {
        title: 'बिल स्कैन या फ़ॉरवर्ड करें',
        body: 'कागज़ के बिल की फ़ोटो लें, PDF जोड़ें या ऑर्डर फ़ॉरवर्ड करें। आपका फ़ोन दुकान, तारीख और कीमत पढ़ लेता है।',
      },
      {
        title: 'खत्म होने से पहले रिमाइंडर',
        body: 'रिटर्न विंडो, वारंटी, कार बीमा, PUC और सर्विस, आपके चुने हुए दिनों पर।',
      },
      {
        title: 'क्लेम के लिए तैयार',
        body: 'बिल, सीरियल नंबर और तारीखों वाली एक PDF, और कंपनी को भेजने के लिए संदेश।',
      },
      {
        title: 'पूरे परिवार के लिए',
        body: 'परिवार वॉल्ट में बिल शेयर करें। माता-पिता के लिए सिंपल मोड में बड़े अक्षर और कम बटन हैं।',
      },
    ],
  },
  pricing: {
    title: 'आसान प्लान',
    beta: 'बीटा के दौरान सब कुछ मुफ़्त है। पेड प्लान बाद में शुरू होंगे, और उससे पहले हम आपको बताएँगे।',
    plans: [
      { name: 'फ़्री', price: '₹0', about: '100 चीज़ों का बैकअप' },
      { name: 'Plus', price: '₹599 प्रति साल', about: 'जितनी चाहें उतनी चीज़ें और रिन्यूअल' },
      { name: 'फ़ैमिली', price: '₹1,099 प्रति साल', about: '6 लोगों तक के लिए Plus' },
    ],
  },
  version: 'संस्करण {v} · अंतिम अपडेट {date}',
  inShort: 'संक्षेप में',
  contact: 'शिकायत अधिकारी',
  reply: 'हम 7 दिनों के भीतर जवाब देते हैं',
  remove: {
    title: 'अपना संभाल अकाउंट हटाएँ',
    intro: 'आप यह ऐप में भी कर सकते हैं: सेटिंग्स, अकाउंट हटाएँ।',
    cantLogIn: 'लॉग इन नहीं कर पा रहे? अपने अकाउंट के ईमेल से हमें लिखें:',
    steps: [
      'आप हर फ़ोन से तुरंत साइन आउट हो जाते हैं।',
      'आपकी चीज़ें, बिल, रिमाइंडर और फ़ाइलें 30 दिनों में मिटा दी जाती हैं। बैकअप 35 दिनों में हट जाते हैं।',
      'आप अपने परिवार वॉल्ट से बाहर हो जाते हैं। वहाँ साझा की गई चीज़ें परिवार के पास रहती हैं।',
      'पेड प्लान अपने आप रद्द नहीं होता। पहले इसे Google Play या App Store में रद्द करें।',
    ],
    logIn: 'पहले लॉग इन करें',
    email: 'आपके अकाउंट का ईमेल',
    sendCode: 'मुझे कोड भेजें',
    code: '6 अंकों का कोड',
    codeSent: 'हमने {email} पर कोड भेजा है।',
    check: 'आगे बढ़ें',
    otherEmail: 'दूसरा ईमेल इस्तेमाल करें',
    signedInAs: '{email} से लॉग इन',
    owner: 'आप {vault} के ओनर हैं। अगला ओनर चुनें, ताकि चीज़ें परिवार के पास रहें।',
    newOwner: 'नया ओनर',
    copyFirst: 'पहले एक कॉपी चाहिए? ऐप में सेटिंग्स, मेरा डेटा निर्यात करें खोलें।',
    type: 'पुष्टि के लिए DELETE लिखें',
    understand: 'मैं जानता/जानती हूँ कि इसे वापस नहीं लाया जा सकता।',
    cancel: 'रद्द करें',
    confirm: 'मेरा अकाउंट हटाएँ',
    doneTitle: 'आपका अकाउंट हटाया जा रहा है',
    done: 'आप हर जगह से साइन आउट हो गए हैं। {date} तक सब कुछ मिटा दिया जाएगा।',
    errors: {
      email: 'ईमेल पता जाँचें।',
      noAccount: 'इस ईमेल का कोई अकाउंट नहीं है।',
      code: 'यह कोड सही नहीं है या पुराना हो गया है।',
      tooMany: 'बहुत बार कोशिश हुई। कुछ मिनट रुकें।',
      failed: 'यह नहीं हो पाया। इंटरनेट जाँचें और फिर कोशिश करें।',
    },
  },
  join: {
    title: 'परिवार वॉल्ट से जुड़ें',
    body: 'किसी ने आपको संभाल पर बिल और वारंटी साझा करने के लिए आमंत्रित किया है। निमंत्रण देखने के लिए ऐप खोलें।',
    open: 'संभाल ऐप में खोलें',
    code: 'या ऐप में यह कोड लिखें: परिवार, निमंत्रण से जुड़ें',
    noCode: 'इस लिंक में निमंत्रण कोड नहीं है। नया निमंत्रण माँगें।',
    noApp: 'ऐप अभी नहीं है?',
  },
  notFound: {
    title: 'पेज नहीं मिला',
    body: 'यह पेज हट गया है या कभी था ही नहीं।',
    home: 'होम पेज पर जाएँ',
  },
};

export const text: Record<Lang, Text> = { en, hi };
export type { Text };

export const fill = (s: string, values: Record<string, string>) =>
  s.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
