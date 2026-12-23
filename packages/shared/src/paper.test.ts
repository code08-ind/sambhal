import { describe, expect, it } from 'vitest';
import { kitPaper } from './claimKit';
import type { Translate } from './items';
import { esc, paperFacts, paperHtml, paperSection, paperTable } from './paper';

const t = ((k: string) => k) as Translate;

describe('paper', () => {
  it('escapes what people typed, and leaves out what is not known', () => {
    expect(esc('<b>"A" & B</b>')).toBe('&lt;b&gt;&quot;A&quot; &amp; B&lt;/b&gt;');
    expect(
      paperFacts([
        ['Model', null],
        ['Shop', ' '],
        ['Name', '<i>'],
      ]),
    ).toBe('<table class="facts"><tr><td>Name</td><td>&lt;i&gt;</td></tr></table>');
    expect(paperSection('Service', paperTable(['Date'], []))).toBe('');
  });

  it('makes a claim with the customer, product, warranty, problem and papers', () => {
    const html = paperHtml(
      kitPaper(
        {
          brand: 'LG',
          name: 'Washer <x>',
          model: 'FHM',
          serial: null,
          boughtOn: '2025-11-28',
          store: 'Croma',
          coveredUntil: '2027-11-27',
          fault: 'Leaking <b>',
        },
        {
          customer: { name: 'Asha Verma', phone: null, email: 'a@example.com' },
          maker: 'LG',
          pricePaise: 3299000,
          warranty: { kind: 'Warranty', from: '2025-11-28', left: '11 months' },
          attached: ['Invoice'],
          reference: '261223-7F3A',
          today: '2026-12-23',
        },
        'Hello LG',
        'en',
        t,
      ),
      'en',
      t,
    );
    for (const s of [
      'Asha Verma',
      'Washer &lt;x&gt;',
      '₹32,990',
      '27 Nov 2027',
      '11 months',
      'Leaking &lt;b&gt;',
      'Hello LG',
      '<li>Invoice</li>',
      '261223-7F3A',
    ])
      expect(html).toContain(s);
    expect(html).not.toContain('claim.serial');
    expect(html).not.toContain('claim.pdf.phone');
  });
});
