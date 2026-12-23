// Words of the home page's demo and sections. The things and dates are the ones in the app's designs.
import type { Lang } from './site';

const en = {
  story: {
    label: 'How Sambhal works, in four steps',
    play: 'Play the demo',
    pause: 'Pause the demo',
    steps: [
      { title: 'Snap the bill', body: 'Paper, PDF or a forwarded order. Your phone reads it.' },
      { title: 'It’s filled in', body: 'Shop, date, price and warranty. You just check them.' },
      { title: 'Hear in time', body: 'A reminder comes before anything runs out.' },
      { title: 'Claim with proof', body: 'Bill, serial number and dates, in one PDF.' },
    ],
  },
  app: {
    hold: 'Hold steady',
    bill: { shop: 'Gupta Electronics', kind: 'Tax invoice', total: 'Total' },
    thing: 'LG Washing Machine',
    shop: 'Shop',
    bought: 'Bought',
    price: 'Price',
    warranty: 'Warranty',
    covered: 'Covered',
    days: 'days',
    until: 'Covered until {date}',
    today: 'Sat, 5 December',
    now: 'now',
    alert: 'Fridge warranty ends in 20 days',
    alertBody: 'Anything wrong with it? A repair is free until 25 Dec.',
    second: 'Car insurance renews in 11 days',
    secondBody: 'Honda City. Your last policy is saved here.',
    kit: 'Claim kit',
    kitReady: 'Ready to send',
    files: ['Invoice', 'Warranty card', 'Serial number', 'Photo of the fault'],
    send: 'Send to LG',
  },
  slider: {
    title: 'A warranty you can actually see',
    body: 'Two years go by quietly. Drag through them, and watch what Sambhal does on the day it matters.',
    drag: 'Move through the warranty',
    bought: 'Bought',
    ends: 'Ends',
    left: '{n} days left',
    lastDay: 'Last day',
    status: { covered: 'Covered', soon: 'Ending soon', over: 'Ended' },
    note: {
      covered: 'Nothing to do. Sambhal is keeping count.',
      soon: 'You’ve had a reminder. Time to check that everything works.',
      over: 'The warranty is over. The bill and repairs stay saved, handy if you sell it.',
    },
  },
  features: {
    title: 'Less looking for papers',
    forwards: ['Order confirmation.pdf', 'AC bill.jpg', 'Car insurance.pdf'],
    members: ['Amit', 'Sunita', 'Papa'],
    membersNote: '3 people, one set of bills',
  },
  simple: {
    title: 'Made for your parents too',
    body: 'Simple Mode has bigger text, fewer buttons and plain words. Try it.',
    toggle: 'Simple Mode',
    fridge: 'Fridge',
    fridgeFull: 'Samsung 253L Double Door',
    left: '20 days left',
    detail: 'Bought 26 Dec 2024 · Croma · ₹24,990',
    call: 'Call for repair',
  },
  privacy: {
    title: 'Your bills are your business',
    list: [
      { title: 'No ads, nothing sold', body: 'There are no ads, and we never sell your data.' },
      {
        title: 'AI only if you ask',
        body: 'AI reads your bills only if you turn it on. It starts off.',
      },
      {
        title: 'Leave when you like',
        body: 'Download your data, or delete your account. It’s erased within 30 days.',
      },
    ],
    more: 'Read the privacy policy',
  },
  faq: {
    title: 'Questions people ask',
    list: [
      {
        q: 'What does it cost?',
        a: 'Nothing during the beta. After that, the Free plan backs up 10 items, and Plus and Family have no limit. We’ll tell you before paid plans start.',
      },
      {
        q: 'Does it work without internet?',
        a: 'Yes. You can add and look up your things offline. They sync when you’re connected again.',
      },
      {
        q: 'Is it only for appliances?',
        a: 'No. Keep anything with a bill, a warranty or a renewal date: phones, vehicles, insurance, PUC and servicing.',
      },
      {
        q: 'Can I use it in Hindi?',
        a: 'Yes. The whole app is in English and Hindi, and you can switch at any time.',
      },
    ],
  },
  end: { title: 'The next bill you get, keep it here.', button: 'Get Sambhal' },
};

const hi: typeof en = {
  story: {
    label: 'संभाल कैसे काम करता है, चार कदमों में',
    play: 'डेमो चलाएँ',
    pause: 'डेमो रोकें',
    steps: [
      { title: 'बिल की फ़ोटो लें', body: 'कागज़, PDF या फ़ॉरवर्ड किया ऑर्डर। फ़ोन खुद पढ़ लेता है।' },
      { title: 'सब भरा हुआ मिलेगा', body: 'दुकान, तारीख, कीमत और वारंटी। आप बस जाँच लें।' },
      { title: 'समय पर याद दिलाए', body: 'कुछ भी खत्म होने से पहले रिमाइंडर आता है।' },
      { title: 'सबूत के साथ क्लेम', body: 'बिल, सीरियल नंबर और तारीखें, एक ही PDF में।' },
    ],
  },
  app: {
    hold: 'फ़ोन स्थिर रखें',
    bill: { shop: 'गुप्ता इलेक्ट्रॉनिक्स', kind: 'टैक्स इनवॉइस', total: 'कुल' },
    thing: 'LG वॉशिंग मशीन',
    shop: 'दुकान',
    bought: 'खरीदा',
    price: 'कीमत',
    warranty: 'वारंटी',
    covered: 'सुरक्षित',
    days: 'दिन',
    until: '{date} तक सुरक्षित',
    today: 'शनि, 5 दिसंबर',
    now: 'अभी',
    alert: 'फ्रिज की वारंटी 20 दिन में खत्म',
    alertBody: 'कोई खराबी है? 25 दिसंबर तक रिपेयर मुफ़्त है।',
    second: 'कार बीमा 11 दिन में रिन्यू',
    secondBody: 'Honda City. पिछली पॉलिसी यहीं सेव है।',
    kit: 'क्लेम किट',
    kitReady: 'भेजने के लिए तैयार',
    files: ['बिल', 'वारंटी कार्ड', 'सीरियल नंबर', 'खराबी की फ़ोटो'],
    send: 'LG को भेजें',
  },
  slider: {
    title: 'वारंटी, जो सच में दिखती है',
    body: 'दो साल चुपचाप निकल जाते हैं। इन्हें खींचकर देखें कि ज़रूरत के दिन संभाल क्या करता है।',
    drag: 'वारंटी के दिनों में आगे-पीछे जाएँ',
    bought: 'खरीदा',
    ends: 'खत्म',
    left: '{n} दिन बाकी',
    lastDay: 'आखिरी दिन',
    status: { covered: 'सुरक्षित', soon: 'जल्द खत्म', over: 'खत्म' },
    note: {
      covered: 'कुछ करने की ज़रूरत नहीं। संभाल गिनती रख रहा है।',
      soon: 'आपको रिमाइंडर मिल चुका है। देख लें कि सब ठीक चल रहा है।',
      over: 'वारंटी खत्म हो गई। बिल और रिपेयर सेव रहते हैं, बेचते समय काम आएँगे।',
    },
  },
  features: {
    title: 'कागज़ ढूँढना अब कम',
    forwards: ['ऑर्डर कन्फ़र्मेशन.pdf', 'AC का बिल.jpg', 'कार बीमा.pdf'],
    members: ['अमित', 'सुनीता', 'पापा'],
    membersNote: '3 लोग, बिल एक ही जगह',
  },
  simple: {
    title: 'माता-पिता के लिए भी आसान',
    body: 'सिंपल मोड में बड़े अक्षर, कम बटन और आसान शब्द हैं। चलाकर देखें।',
    toggle: 'सिंपल मोड',
    fridge: 'फ्रिज',
    fridgeFull: 'Samsung 253L डबल डोर',
    left: '20 दिन बाकी',
    detail: '26 दिसंबर 2024 को खरीदा · Croma · ₹24,990',
    call: 'रिपेयर के लिए कॉल करें',
  },
  privacy: {
    title: 'आपके बिल, सिर्फ़ आपके',
    list: [
      { title: 'न विज्ञापन, न बिक्री', body: 'यहाँ विज्ञापन नहीं हैं, और हम आपका डेटा कभी नहीं बेचते।' },
      {
        title: 'AI सिर्फ़ आपके कहने पर',
        body: 'AI आपके बिल तभी पढ़ता है जब आप इसे चालू करें। शुरू में यह बंद रहता है।',
      },
      {
        title: 'जब चाहें, छोड़ दें',
        body: 'अपना डेटा डाउनलोड करें या अकाउंट हटाएँ। 30 दिनों में सब मिटा दिया जाता है।',
      },
    ],
    more: 'प्राइवेसी पॉलिसी पढ़ें',
  },
  faq: {
    title: 'लोग अक्सर पूछते हैं',
    list: [
      {
        q: 'इसकी कीमत क्या है?',
        a: 'बीटा के दौरान कुछ नहीं। उसके बाद फ़्री प्लान में 10 चीज़ों का बैकअप है, और Plus व फ़ैमिली में कोई सीमा नहीं। पेड प्लान शुरू होने से पहले हम आपको बताएँगे।',
      },
      {
        q: 'क्या यह बिना इंटरनेट चलता है?',
        a: 'हाँ। आप ऑफ़लाइन भी चीज़ें जोड़ और देख सकते हैं। इंटरनेट आते ही वे सिंक हो जाती हैं।',
      },
      {
        q: 'क्या यह सिर्फ़ घर के उपकरणों के लिए है?',
        a: 'नहीं। जिसका भी बिल, वारंटी या रिन्यूअल की तारीख हो, उसे रखें: फ़ोन, गाड़ी, बीमा, PUC और सर्विस।',
      },
      {
        q: 'क्या इसे हिंदी में चला सकते हैं?',
        a: 'हाँ। पूरा ऐप हिंदी और अंग्रेज़ी में है, और आप कभी भी भाषा बदल सकते हैं।',
      },
    ],
  },
  end: { title: 'अगला बिल मिले, तो यहीं रखें।', button: 'संभाल लें' },
};

export const homeText: Record<Lang, typeof en> = { en, hi };
