// The basic warranty (whole product, not one part) that brands give in India, by product, as written on
// their own websites. Read on 26 Dec 2026; check again once a year. Left out on purpose: offers that need
// registering, and brands whose pages disagree or couldn't be read. One period per brand is not enough:
// LG gives 2 years on a washing machine and 1 on a fridge.
//   Samsung  https://www.samsung.com/in/support/warranty/
//   LG       https://www.lg.com/in/support/warranty
//   Bosch    https://www.bosch-home.in/experience-bosch/warranty-terms-and-conditions
//   Daikin   https://www.daikinindia.com/node/34556

/** Words in a thing's name that say what it is. The first that fits counts. */
export const PRODUCT_WORDS = {
  dishwasher: ['dishwasher', 'dish washer', 'डिशवॉशर'],
  washingMachine: ['washing machine', 'वॉशिंग मशीन', 'वाशिंग मशीन'],
  fridge: ['refrigerator', 'fridge', 'फ़्रिज', 'फ्रिज', 'रेफ़्रिजरेटर', 'रेफ्रिजरेटर'],
  ac: ['ac', 'air conditioner', 'एसी', 'एयर कंडीशनर'],
  microwave: ['microwave', 'माइक्रोवेव'],
  tv: ['tv', 'television', 'टीवी'],
  monitor: ['monitor', 'मॉनिटर'],
  fan: ['fan', 'पंखा'],
  mixer: ['mixer', 'mixer grinder', 'मिक्सर'],
} as const;
export type Product = keyof typeof PRODUCT_WORDS;

/** Something for the product, not the product itself: "LG washing machine stand" */
export const EXTRA_WORDS = [
  'stand',
  'cover',
  'remote',
  'cable',
  'mount',
  'bracket',
  'stabilizer',
  'stabiliser',
  'filter',
  'pipe',
  'स्टैंड',
  'कवर',
  'रिमोट',
];

export const BRAND_WARRANTY: Readonly<Record<string, Partial<Record<Product, number>>>> = {
  Samsung: { washingMachine: 24, fridge: 12, ac: 12, microwave: 12, tv: 12, monitor: 36 },
  LG: { washingMachine: 24, dishwasher: 24, fridge: 12, ac: 12, microwave: 12, tv: 12, fan: 24 },
  Bosch: { washingMachine: 24, dishwasher: 24, fridge: 12, microwave: 24, mixer: 24 },
  Daikin: { ac: 12 },
};
