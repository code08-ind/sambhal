import { describe, expect, it } from 'vitest';
import {
  amountInWords,
  amountsIn,
  datesIn,
  gstinValid,
  paperKind,
  readBill,
  readBillPages,
  rowsOf,
} from './billText';

// What the phone's text recogniser returns for the Croma bill in the designs
const CROMA = `croma
CROMA - Infiniti Retail Ltd, Mumbai
GSTIN: 27AAACI5524J1ZK
Tax Invoice
Receipt No: 912487
Date: 28 Nov 2026 14:23:45
Customer Name: Amit Garg
Item Qty Rate Amount
LG Washing Machine FHM1408BDL 1 27,957.62 27,957.62
CGST @ 9% Rs 2,516.19
SGST @ 9% Rs 2,516.19
Sub Total 27,957.62
Grand Total: Rs. 32,990.00
Rupees Thirty Two Thousand Nine Hundred Ninety Only
Thank you for shopping`;

describe('readBill', () => {
  it('reads the Croma bill from the designs', () => {
    expect(readBill(CROMA)).toEqual({
      store: { value: 'Croma', confidence: 'high' },
      date: { value: '2026-11-28', confidence: 'high' },
      total: { value: 3299000, confidence: 'high' },
      gstin: { value: '27AAACI5524J1ZK', confidence: 'high' },
      brand: { value: 'LG', confidence: 'high' },
      name: { value: 'LG Washing Machine FHM1408BDL', confidence: 'low' },
      model: { value: 'FHM1408BDL', confidence: 'low' },
      things: {
        value: [{ name: 'LG Washing Machine FHM1408BDL', paise: 3299000, model: 'FHM1408BDL' }],
        confidence: 'low',
      },
    });
  });

  it('reads an online order with dd/mm/yyyy and the total on the next line', () => {
    const f = readBill(`Tax Invoice/Bill of Supply
Sold By: Appario Retail Private Ltd
Order Date: 03/01/2025
Invoice Date : 04.01.2025
Prestige Mixer Grinder 750W
TOTAL:
₹3,499.00
amazon.in`);
    expect(f.store).toEqual({ value: 'Amazon', confidence: 'high' });
    expect(f.date?.value).toBe('2025-01-04'); // the invoice's, not the order's
    expect(f.total).toEqual({ value: 349900, confidence: 'high' });
    expect(f.brand?.value).toBe('Prestige');
  });

  it('marks guesses as low confidence when nothing is labelled', () => {
    const f = readBill(`Sharma Electronics
Shop 12, MG Road
Havells heater 1
12-12-2026
Rs 2,150`);
    expect(f.store).toEqual({ value: 'Sharma Electronics', confidence: 'low' });
    expect(f.date).toEqual({ value: '2026-12-12', confidence: 'low' });
    expect(f.total).toEqual({ value: 215000, confidence: 'low' });
  });

  it('ignores subtotals and tax lines', () => {
    const f = readBill(`Store
Sub Total 1,000.00
Total GST 180.00
Net Payable 1,180.00`);
    expect(f.total?.value).toBe(118000);
  });

  it('returns nothing for text that is not a bill', () => {
    expect(readBill('')).toEqual({});
    expect(readBill('a\nb')).toEqual({});
  });
});

describe('field rules', () => {
  it('reads Indian date styles, day first', () => {
    expect(datesIn('28 Nov 2026')).toEqual(['2026-11-28']);
    expect(datesIn('Date: 05/12/26')).toEqual(['2026-12-05']);
    expect(datesIn('2026-11-28 and 1-Sept-2025')).toEqual(['2026-11-28', '2025-09-01']);
    expect(datesIn('31/02/2026 or 99/99/99')).toEqual([]);
  });

  it('reads amounts with Indian grouping', () => {
    expect(amountsIn('Rs. 1,23,456.78')).toEqual([12345678]);
    expect(amountsIn('₹32,990')).toEqual([3299000]);
  });

  it('never takes a phone or order number for the total', () => {
    expect(readBill('Total Amount 32,990.00  Ph 9876543210').total?.value).toBe(3299000);
    expect(readBill('Grand Total 45000\nCustomer care 18001234567').total?.value).toBe(4500000);
  });

  it('checks the GSTIN check character', () => {
    expect(gstinValid('27AAPFU0939F1ZV')).toBe(true); // a real, published GSTIN
    expect(gstinValid('27AAACI5524J1ZK')).toBe(true);
    expect(gstinValid('27AAACI5524J1ZG')).toBe(false);
  });
});

describe('paperKind', () => {
  it.each([
    ['Tax Invoice\nWarranty card inside the box\nGrand Total 32,990', 'invoice'],
    ['LG Electronics\nWARRANTY CARD\nModel FHM1408BDL', 'warranty_card'],
    ['वारंटी कार्ड', 'warranty_card'],
    ["Owner's Manual\nWashing machine", 'manual'],
    ['Certificate of insurance\nPolicy No. 123', 'policy'],
    ['Hello', null],
  ])('%s', (text, kind) => expect(paperKind(text)).toBe(kind));
});

describe('readBillPages', () => {
  it('takes the shop from the first page and the total from the last', () => {
    const pages = [
      'Croma\nInvoice Date: 28 Nov 2026\nLG Washing Machine 27,957.62',
      'Amazon delivery terms\nGrand Total: Rs. 32,990.00',
    ];
    expect(readBillPages(pages)).toMatchObject({
      store: { value: 'Croma' },
      date: { value: '2026-11-28' },
      total: { value: 3299000, confidence: 'high' },
    });
    expect(readBillPages([])).toEqual({});
  });
  it('takes the things from every page', () => {
    const head = 'Description  Qty  Amount';
    const f = readBillPages([
      `Croma\n${head}\nLG Microwave Oven  1  9,000.00`,
      `${head}\nUsha Table Fan  1  2,000.00\nGrand Total  11,000.00`,
    ]);
    expect(f.things?.value.map((t) => t.name)).toEqual(['LG Microwave Oven', 'Usha Table Fan']);
  });
});

// A shop's bill made in Tally, as one that was read wrongly on a real phone: the taxable value was
// taken for the total with a digit misread, and the shop's name kept its accounting year
const TALLY = `Tax Invoice
M/s RAM LAL & COMPANY 24-25  Involce No.  Dated
Main Bazaar, Karnal  1234/24-25  8-Mar-25
Buyer (Bill to)
Gupta Traders
Sl  Description of Goods  HSN/SAC  Quantity  Rate  Amount
1  Crompton Ceiling Fan 48"  8414  4 PCS  1,440.68  5,762.72
CGST  518.64
SGST  518.64
Total  4 PCS  In₹ 6,800.00
Amount Chargeable (in words)
Indian Rupees Six Thousand Eight Hundred Only
HSN/SAC  Taxable Value  CGST  SGST/UTGST  Total Tax Amount
Total  6,762.72  518.64  518.64  1,037.28
Tax Amount (in words) : Indian Rupees One Thousand Thirty Seven and Twenty Eight paise Only`;

describe('a Tally bill', () => {
  const f = readBill(TALLY);
  it('takes the total from the words, not from the tax table', () =>
    expect(f.total).toEqual({ value: 680000, confidence: 'high' }));
  it('names the shop without M/s and the year, and not the buyer', () =>
    expect(f.store?.value).toBe('RAM LAL & COMPANY'));
  it('finds the date under its label', () =>
    expect(f.date).toEqual({ value: '2025-03-08', confidence: 'high' }));
  it('finds what was bought', () => expect(f.name?.value).toBe('Crompton Ceiling Fan 48"'));
});

it('knows a rupee sign read as a digit', () => {
  const bill = 'Description  Qty  Amount\nUsha Table Fan  1  3,499.00\nTotal  73,499.00';
  expect(readBill(bill).total).toEqual({ value: 349900, confidence: 'low' });
});

it('never takes an invoice number for the shop', () => {
  expect(readBill('Involce No. : UEC1000421334\nTitan watch\nRs 5,131').store?.value).not.toMatch(
    /UEC/,
  );
});

it('asks to check a large number with no rupee sign or paise', () => {
  expect(readBill('Total 17,68,504').total?.confidence).toBe('low');
});

describe('amountInWords', () => {
  it.each([
    ['Rupees Thirty Two Thousand Nine Hundred Ninety Only', 3299000],
    ['INR One Lakh Twenty Three Thousand Four Hundred Fifty Six Only', 12345600],
    ['Rupees Six Thousand Eight Hundrcd Only', 680000],
    ['Rupees Five Hundred and Fifty Paise Only', 50050],
    ['Rupees only for goods', null],
    ['Tax Amount : Rupees One Thousand Only', null],
  ])('%s', (line, paise) => expect(amountInWords([line])).toBe(paise));
  it('reads on to the next line', () =>
    expect(amountInWords(['Rupees Six Thousand', 'Eight Hundred Only'])).toBe(680000));
});

it('puts a slanted table back into rows', () => {
  const at = (text: string, left: number, top: number, width = 80) => ({
    text,
    frame: { left, top, right: left + width, bottom: top + 20 },
  });
  expect(
    rowsOf([
      at('Description', 0, 0),
      at('Fan', 0, 30),
      at('Total', 0, 60),
      at('Amount', 300, 8),
      at('5,762.72', 300, 38),
      at('6,800.00', 300, 68),
    ]),
  ).toBe('Description  Amount\nFan  5,762.72\nTotal  6,800.00');
});

it.each([
  'Goods insured up to Rupees One Lakh Only',
  'Scratch card worth Rs Fifty Thousand Only',
  'Balance Rupees Nineteen Thousand Only',
])('leaves out a sum in words that is not the price: %s', (line) =>
  expect(readBill(`Grand Total  ₹18,990.00\n${line}`).total).toEqual({
    value: 1899000,
    confidence: 'high',
  }),
);

it('takes the thing itself, not the kind of goods beside it', () => {
  const bill = readBill(
    'Product  Description  Qty  Amount\nMobiles  realme C55 (Rainforest)  1  10,999.00',
  );
  expect(bill.name?.value).toBe('realme C55 (Rainforest)');
  expect(bill.store?.value).not.toBe('Mobiles');
});
