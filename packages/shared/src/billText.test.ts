import { describe, expect, it } from 'vitest';
import { amountsIn, datesIn, gstinValid, paperKind, readBill, readBillPages } from './billText';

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
      brand: { value: 'LG', confidence: 'low' },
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
    expect(f.date?.value).toBe('2025-01-03');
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
});
