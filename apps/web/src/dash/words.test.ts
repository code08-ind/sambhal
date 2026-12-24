import { kitPaper, paperInside, warrantyLeft } from '@sambhal/shared';
import { expect, it } from 'vitest';
import { pickWords, translator } from './words';

// The page carries only some of the app's words: a missing one would print as its key
it.each(['en', 'hi'] as const)('has every word of the claim document in %s', (lang) => {
  const say = translator(pickWords('en').claim[lang], lang);
  const today = '2026-12-23';
  for (const ends_on of ['2026-12-23', '2026-12-24', '2027-06-01', '2029-01-01']) {
    const html = paperInside(
      kitPaper(
        {
          brand: 'LG',
          name: 'LG Washing Machine',
          model: 'FHM1408BDL',
          serial: 'SN1',
          boughtOn: '2026-01-01',
          store: 'Croma',
          coveredUntil: ends_on,
          fault: 'No water',
        },
        {
          maker: 'LG',
          pricePaise: 3299000,
          warranty: {
            kind: say('coverageKind.warranty'),
            from: '2026-01-01',
            left: warrantyLeft({ ends_on, daysLeft: 1 }, today, say, true),
          },
          attached: [say('docs.kind.invoice')],
          reference: '261223-ABCD',
          today,
        },
        'Message',
        lang,
        say,
      ),
      say,
    );
    expect(
      html
        .replace(/<style>[^]*?<\/style>|sambhal\.roznio\.com/g, '')
        .match(/\b[a-z]+[A-Za-z]*\.[a-z][A-Za-z_]+\b/g) ?? [],
    ).toEqual([]);
  }
});
