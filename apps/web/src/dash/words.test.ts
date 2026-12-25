import { kitPaper, paperInside, receiptPaper, warrantyLeft } from '@sambhal/shared';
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

it.each(['en', 'hi'] as const)('has every word of the receipt in %s', (lang) => {
  const say = translator(pickWords(lang).page, lang);
  const receipt = {
    payment_id: 'pay_1',
    paid_at: '2026-12-25T04:30:00Z',
    plan: 'family',
    period: 'month',
    amount_paise: 12900,
    credit_paise: 12000,
    refunded_paise: 100,
    from: '2026-12-25T04:30:00Z',
    until: '2027-01-24T18:30:00Z',
  } as const;
  const seller = { name: '<b>A</b>', address: 'Road 1', phone: '1', email: 'a@b' };
  const html = paperInside(receiptPaper(receipt, seller, { email: 'c@d' }, lang, say), say).replace(
    /<style>[^]*?<\/style>|sambhal\.roznio\.com/g,
    '',
  );
  expect(html.match(/\b[a-z]+[A-Za-z]*\.[a-z][A-Za-z_]+\b/g) ?? []).toEqual([]);
  expect(html).not.toContain('<b>A</b>');
  for (const x of ['₹129', '₹249', '₹120', 'pay_1', 'GST']) expect(html).toContain(x);
  // To the last day, not the day after it
  expect(html).toContain(lang === 'en' ? '24 Jan 2027' : '24');
});
