// The claim kit (FR-CLM-3): the message to the brand, in English or Hindi whatever the app's
// language, and the kit PDF's first page.
import {
  brandOf as brandFrom,
  claimMessage as messageFor,
  type KitFacts,
  type KitMore,
  kitPaper,
  makerOf as makerFrom,
  paperHtml,
} from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import i18n from '@/lib/i18n';

import { knownBrands } from '@/features/serviceCentres/store';

export { brandContext, type KitFacts } from '@sambhal/shared';

type Named = { brand: string | null; name: string; store_name?: string | null };
/** The maker, also knowing the brands we hold service numbers for */
export const makerOf = (item: Named) => makerFrom(item, knownBrands());
/** Whom to write to: the maker, else the shop, else '' */
export const brandOf = (item: Named) => brandFrom(item, knownBrands());

export const claimMessage = (f: KitFacts, language: Language): string =>
  messageFor(f, language, i18n.getFixedT(language));

/** The first page of the claim PDF. The bills follow it. */
export const kitCoverHtml = (
  f: KitFacts,
  more: KitMore,
  message: string,
  language: Language,
): string => {
  const t = i18n.getFixedT(language);
  return paperHtml(kitPaper(f, more, message, language, t), language, t);
};
