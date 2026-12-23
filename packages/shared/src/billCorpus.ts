// Bills as the phone's text recogniser gives them (cells of a row two spaces apart), with what is on
// them. Made up, after the layouts Indian shops use, with the recogniser's usual slips. No real person's
// bill is here. billCorpus.test.ts reads every one: a new kind of bill that is read wrongly goes in too.
export interface Expected {
  store?: string;
  date?: string;
  /** Rupees */
  price?: number;
  gstin?: string;
  brand?: string;
  /** A part the name must have */
  name?: string;
  model?: string;
  serial?: string;
  months?: number;
  parts?: [string, number][];
  /** How many more things are on it */
  more?: number;
}
export const corpus: { about: string; text: string; is: Expected }[] = [
  {
    about: 'a chain store, with model, serial and warranty in the item row',
    text: `Reliance Digital
Reliance Retail Limited, Phoenix Mall, Pune
GSTIN : 27AABCR1718E1ZP
TAX INVOICE
Invoice No : 7012300456  Invoice Date : 14-Aug-2026
Bill To : Amit Garg  Mobile : 9876543210
S.No  Description  HSN  Qty  MRP  Amount
1  Samsung 253L Double Door Refrigerator  84182100  1  35,990.00  26,490.00
RT28C3053S8/HL
Serial No : 0B2E4PBW500123K
1 Year Comprehensive Warranty and 20 Years Warranty on Digital Inverter Compressor
Sub Total  22,449.15
CGST 9%  2,020.42
SGST 9%  2,020.43
Net Payable  26,490.00
You have saved Rs. 9,500.00`,
    is: {
      store: 'Reliance Digital',
      date: '2026-08-14',
      price: 26490,
      gstin: '27AABCR1718E1ZP',
      brand: 'Samsung',
      name: 'Refrigerator',
      model: 'RT28C3053S8/HL',
      serial: '0B2E4PBW500123K',
      months: 12,
      parts: [['Compressor', 240]],
      more: 0,
    },
  },
  {
    about: 'a phone, with two IMEI numbers',
    text: `POORVIKA MOBILES PVT LTD
No 12, Usman Road, T Nagar, Chennai
GSTIN: 33AAECP2310Q1ZZ
Tax Invoice
Bill No: TN01-23456  Bill Date: 03/11/2026 18:42
Customer: Priya R  Ph: 9840012345
Item  Qty  Rate  Amount
OnePlus Nord CE4 5G 8GB 256GB Celadon Marble  1  24,999.00  24,999.00
IMEI 1: 356938035643809
IMEI 2: 356938035643817
Grand Total  Rs. 24,999.00
Paid by UPI`,
    is: {
      store: 'Poorvika',
      date: '2026-11-03',
      price: 24999,
      brand: 'OnePlus',
      name: 'Nord CE4',
      serial: '356938035643809',
      more: 0,
    },
  },
  {
    about: 'an online order with order and invoice dates, and delivery charges',
    text: `Tax Invoice/Bill of Supply/Cash Memo
(Original for Recipient)
Sold By :  Billing Address :
Appario Retail Private Ltd  Amit Garg
Plot 10, Bengaluru  Pune, 411001
PAN No: AALCA0171E
GST Registration No: 29AALCA0171E1ZZ
Order Number: 408-1234567-8901234  Invoice Number : BLR7-123456
Order Date: 28.10.2026  Invoice Date : 30.10.2026
Sl. No  Description  Unit Price  Qty  Net Amount  Tax Rate  Tax Amount  Total Amount
1  boAt Rockerz 450 Bluetooth On Ear Headphones  ₹1,270.34  1  ₹1,270.34  18%  ₹228.66  ₹1,499.00
Shipping Charges  ₹33.90  ₹33.90  18%  ₹6.10  ₹40.00
TOTAL:  ₹234.76  ₹1,539.00
Amount in Words:
One Thousand Five Hundred Thirty-nine only
www.amazon.in`,
    is: {
      store: 'Amazon',
      date: '2026-10-30',
      price: 1539,
      brand: 'boAt',
      name: 'Rockerz 450',
      more: 0,
    },
  },
  {
    about: 'digits read as letters',
    text: `VIJAY SALES
Prabhadevi, Mumbai
GSTlN : 27AAACI5524J1ZK
lnvoice Date : O5/O9/2O26
Particulars  Qty  Amount
IFB Front Load Washing Machine SENORITA WSS 7010  1  28,99O.OO
Grand Total  Rs. 28,99O.OO`,
    is: {
      store: 'Vijay Sales',
      date: '2026-09-05',
      price: 28990,
      gstin: '27AAACI5524J1ZK',
      brand: 'IFB',
      name: 'Washing Machine',
      more: 0,
    },
  },
  {
    about: 'a GSTIN with letters read as digits',
    text: `Sharma Electronics
Station Road, Karnal
GSTIN 27AAAC15524J1ZK
Date 12-07-2026
Bajaj Mixer Grinder GX1  1  2,850
Total  2,850.00`,
    is: {
      store: 'Sharma Electronics',
      date: '2026-07-12',
      price: 2850,
      gstin: '27AAACI5524J1ZK',
      brand: 'Bajaj',
      name: 'Mixer Grinder',
    },
  },
  {
    about: 'several things on one bill, prices with tax',
    text: `CROMA
Infiniti Retail Ltd
Tax Invoice
Date: 21 Jun 2026
Item Description  Qty  Rate  Amount
LG 1.5 Ton 5 Star Split AC RS-Q19YNZE  1  45,990.00  45,990.00
V-Guard Stabilizer VG 400  1  2,490.00  2,490.00
Installation Charges  1  1,499.00  1,499.00
Grand Total  49,979.00`,
    is: {
      store: 'Croma',
      date: '2026-06-21',
      price: 45990,
      brand: 'LG',
      name: 'Split AC',
      model: 'RS-Q19YNZE',
      more: 1,
    },
  },
  {
    about: 'the customer section above the shop’s table, labels under one another',
    text: `TAX INVOICE
GUPTA HOME APPLIANCES
Shop No 4, Model Town, Ludhiana
M: 98140 12345
Bill to: Harpreet Singh
Invoice No.
GHA/26-27/0342
Dated
19-Mar-2026
Description of Goods  HSN/SAC  Qty  Rate  per  Amount
Whirlpool Microwave Oven Magicook 20L  8516  1 Nos  6,350.00  Nos  6,350.00
Model No: MAGICOOK 20L
Sr. No.: WHM2603118842
CGST  571.50
SGST  571.50
Total  1 Nos  ₹ 7,493.00
Amount Chargeable (in words)
INR Seven Thousand Four Hundred Ninety Three Only`,
    is: {
      store: 'GUPTA HOME APPLIANCES',
      date: '2026-03-19',
      price: 7493,
      brand: 'Whirlpool',
      name: 'Microwave Oven',
      model: 'MAGICOOK 20L',
      serial: 'WHM2603118842',
      more: 0,
    },
  },
  {
    about: 'a due date and an old date before the bill’s own',
    text: `KHOSLA ELECTRONICS
GST Regd. since 01/07/2017
Due Date: 25/12/2026
Bill Date: 25/11/2026
Sony Bravia 55 inch 4K Smart TV KD-55X74L  1  57,990.00
S/N: 5012345
Warranty : 12 Months
Net Amount  57,990.00
Balance Due  0.00`,
    is: {
      store: 'KHOSLA ELECTRONICS',
      date: '2026-11-25',
      price: 57990,
      brand: 'Sony',
      name: 'Bravia 55',
      model: 'KD-55X74L',
      serial: '5012345',
      months: 12,
    },
  },
  {
    about: 'the month first in words',
    text: `Flipkart
Tax Invoice
Sold By: SuperComNet
Invoice Date: Nov 08, 2026
Product  Qty  Gross Amount  Discount  Total
realme NARZO 70x 5G (Ice Blue, 128 GB)  1  14,999.00  -3,000.00  11,999.00
IMEI/SrNo: 862345061234562
Grand Total  ₹ 11,999.00
Total Savings ₹3,000.00`,
    is: {
      store: 'Flipkart',
      date: '2026-11-08',
      price: 11999,
      brand: 'Realme',
      name: 'NARZO 70x',
      serial: '862345061234562',
      more: 0,
    },
  },
  {
    about: 'a small till receipt',
    text: `NEW LIGHT ELECTRICALS
Karol Bagh New Delhi
Ph 011-25721234
CASH MEMO
No. 442  Dt. 7/4/26
Havells Ceiling Fan  2  1850  3700
TOTAL  3700/-
Goods once sold will not be taken back`,
    is: {
      store: 'NEW LIGHT ELECTRICALS',
      date: '2026-04-07',
      price: 3700,
      brand: 'Havells',
      name: 'Ceiling Fan',
    },
  },
  {
    about: 'a scooter, with chassis and engine numbers',
    text: `SAI MOTORS
Authorised Dealer : Honda Motorcycle & Scooter India
TAX INVOICE
Invoice Dt : 02-Oct-2026
Customer Name : Ravi Kumar
Vehicle Description  Honda Activa 6G DLX
Chassis No : ME4JF914KRG123456
Engine No : JF91EG1234567
Ex-Showroom Price  78,234.00
Insurance  6,512.00
Registration  8,120.00
Grand Total  92,866.00`,
    is: {
      store: 'SAI MOTORS',
      date: '2026-10-02',
      price: 92866,
      brand: 'Honda',
      name: 'Activa 6G',
      serial: 'ME4JF914KRG123456',
    },
  },
  {
    about: 'words of other brands and shops in the terms',
    text: `ADITYA VISION LTD
Boring Road, Patna
Invoice Date: 09/08/2026
Particulars  Qty  Amount
Voltas 1.5T Inverter Window AC 183V Vectra  1  33,500.00
Total Amount Payable  33,500.00
Easy EMI with Bajaj Finserv, HDFC
Pay with Amazon Pay and win a Samsung TV worth Rs 60,000`,
    is: {
      store: 'ADITYA VISION LTD',
      date: '2026-08-09',
      price: 33500,
      brand: 'Voltas',
      name: 'Window AC',
      more: 0,
    },
  },
  {
    about: 'an exchange and money already paid',
    text: `Sangeetha Mobiles
Date : 15/01/2026
Item  Qty  Amount
Vivo Y200e 5G 8/128 Saffron Delight  1  20,999.00
Exchange Value  -4,000.00
Total Payable  16,999.00
Advance Paid  5,000.00
Balance  11,999.00
IMEI No  867890051234567`,
    is: {
      store: 'Sangeetha',
      date: '2026-01-15',
      price: 16999,
      brand: 'Vivo',
      name: 'Y200e',
      serial: '867890051234567',
      more: 0,
    },
  },
  {
    about: 'warranty in words, on two parts',
    text: `Pai International Electronics
Bill Date 18-Feb-2026
Description  Qty  Price  Amount
Bosch 8 kg Fully Automatic Front Load WAJ2846WIN  1  34,490.00  34,490.00
Warranty: Two years on product, 12 years on motor
Total  34,490.00`,
    is: {
      store: 'Pai International',
      date: '2026-02-18',
      price: 34490,
      brand: 'Bosch',
      name: 'Front Load',
      model: 'WAJ2846WIN',
      months: 24,
      parts: [['Motor', 144]],
      more: 0,
    },
  },
  {
    about: 'spaces inside amounts, and points for commas',
    text: `Lotus Electronics
Invoice Date: 30/06/2026
Product  Qty  Amount
Dell Inspiron 15 3520 Laptop  1  52, 990.00
Service Tag: 7GH4K93
Grand Total  Rs 52.990.00`,
    is: {
      store: 'Lotus Electronics',
      date: '2026-06-30',
      price: 52990,
      brand: 'Dell',
      name: 'Inspiron 15',
      serial: '7GH4K93',
    },
  },
  {
    about: 'the serial number in its own column',
    text: `Kohinoor Electronics
Date: 11/05/2026
Description  Model  Serial No  Qty  Amount
Haier 325L Refrigerator  HRF-3454PIS-E  BB0A6E00N00AAN1C0021  1  31,490.00
Total  31,490.00`,
    is: {
      store: 'Kohinoor Electronics',
      date: '2026-05-11',
      price: 31490,
      brand: 'Haier',
      name: 'Refrigerator',
      model: 'HRF-3454PIS-E',
      serial: 'BB0A6E00N00AAN1C0021',
      more: 0,
    },
  },
  {
    about: 'jewellery, with weight and making charges',
    text: `TANISHQ
Titan Company Limited
Tax Invoice
Date 27-10-2026
Product Description  Purity  Gross Wt  Making  Amount
22KT Gold Chain  22K  8.120 g  6,240.00  71,560.00
CGST 1.5%  1,073.40
SGST 1.5%  1,073.40
Total Amount  73,706.80
Rupees Seventy Three Thousand Seven Hundred Six and Eighty Paise Only`,
    is: { store: 'Tanishq', date: '2026-10-27', price: 73706.8, name: 'Gold Chain', more: 0 },
  },
  {
    about: 'an inverter battery with its months written small',
    text: `POWER ZONE BATTERIES
15, Ring Road Surat
Inv Date: 22.09.2026
Luminous RC18000 150Ah Tubular Battery  1  14,200.00
Batt Sl No: L6H2C0912345
36 Months Warranty (24 Free + 12 Pro-rata)
G. Total  14,200.00`,
    is: {
      store: 'POWER ZONE BATTERIES',
      date: '2026-09-22',
      price: 14200,
      brand: 'Luminous',
      name: 'Tubular Battery',
      model: 'RC18000',
      serial: 'L6H2C0912345',
      months: 36,
    },
  },
  {
    about: 'a date with the month and day the other way round',
    text: `Apple Store
Invoice Date 11/28/2026
Description  Qty  Amount
iPhone 16 128GB Black  1  79,900.00
Serial Number: F2LXK1ABCD
Total  79,900.00`,
    is: {
      store: 'Apple',
      date: '2026-11-28',
      price: 79900,
      brand: 'Apple',
      name: 'iPhone 16',
      serial: 'F2LXK1ABCD',
    },
  },
  {
    about: 'the thing’s name on two lines',
    text: `DECATHLON SPORTS INDIA PVT LTD
Invoice Date : 05-Dec-2026
Description of Goods  Qty  Rate  Total
1  Atomberg Renesa Smart BLDC Ceiling  1  3,890.00  3,890.00
Fan with Remote
Invoice Total  3,890.00`,
    is: {
      store: 'Decathlon',
      date: '2026-12-05',
      price: 3890,
      brand: 'Atomberg',
      name: 'Ceiling Fan',
      more: 0,
    },
  },
  {
    about: 'totals before and after tax, and a quantity total',
    text: `SATHYA AGENCIES
Bill Dt: 17-07-2026
Item  Qty  Taxable  GST  Amount
Preethi Zodiac Mixer Grinder MG218  1  8,474.58  1,525.42  10,000.00
Total Qty  1
Total Before Tax  8,474.58
Total Tax  1,525.42
Total After Tax  10,000.00`,
    is: {
      store: 'SATHYA AGENCIES',
      date: '2026-07-17',
      price: 10000,
      brand: 'Preethi',
      name: 'Mixer Grinder',
      model: 'MG218',
      more: 0,
    },
  },
  {
    about: 'the buyer has a GSTIN too',
    text: `GREAT EASTERN RETAIL
Bill To: ABC Traders
Buyer GSTIN: 27AAPFU0939F1ZV
Seller GSTIN: 27AAACI5524J1ZK
Invoice Date: 01/04/2026
Description  Qty  Amount
Blue Star Water Cooler SDLX240B  1  41,300.00
Total  41,300.00`,
    is: {
      store: 'GREAT EASTERN RETAIL',
      date: '2026-04-01',
      price: 41300,
      gstin: '27AAACI5524J1ZK',
      brand: 'Blue Star',
      name: 'Water Cooler',
      model: 'SDLX240B',
    },
  },
  {
    about: 'a Tally bill with two things and tax added below',
    text: `Tax Invoice  (ORIGINAL FOR RECIPIENT)
M/s Verma Radio House  Invoice No.  Dated
Civil Lines, Jaipur  VRH/1182  4-Oct-26
GSTIN/UIN: 08AAACI5524J1ZK  Delivery Note  Mode/Terms of Payment
Consignee (Ship to)
Rakesh Jain
Buyer (Bill to)
Rakesh Jain
Sl No.  Description of Goods  HSN/SAC  Quantity  Rate  per  Amount
1  Panasonic 1.5T AC CU-SU18ZKYWA  8415  1 PCS  31,250.00  PCS  31,250.00
Batch : 4G1290077
2  Copper Pipe Kit 3 Mtr  7411  1 SET  1,694.92  SET  1,694.92
CGST  2,965.04
SGST  2,965.04
Total  2 PCS  ₹ 38,875.00
Amount Chargeable (in words)  E. & O.E
INR Thirty Eight Thousand Eight Hundred Seventy Five Only`,
    is: {
      store: 'Verma Radio House',
      date: '2026-10-04',
      price: 36875,
      brand: 'Panasonic',
      name: '1.5T AC',
      model: 'CU-SU18ZKYWA',
      more: 1,
    },
  },
  {
    about: 'a computer shop, quantity first',
    text: `COMPUTER WORLD
Nehru Place, New Delhi - 110019
Mob: 9811012345  Email: sales@example.com
RETAIL INVOICE
Bill No. 5521  Date : 23/02/2026
Name: S. Mehta
Qty  Particulars  Rate  Amount
1  HP Laptop 15s-fq5007TU i3 12th Gen 8GB/512GB  36,500  36,500
S/No. 5CD2381XYZ
1  Logitech Wireless Mouse M185  650  650
TOTAL  37,150
1 yr onsite warranty by HP`,
    is: {
      store: 'COMPUTER WORLD',
      date: '2026-02-23',
      price: 36500,
      brand: 'HP',
      name: 'Laptop 15s',
      serial: '5CD2381XYZ',
      months: 12,
      more: 1,
    },
  },
  {
    about: 'an online bill with the seller’s own code',
    text: `Tax Invoice/Bill of Supply/Cash Memo
Sold By :
Cloudtail India Private Limited
Billing Address :
Neha Shah
Order Number: 171-9876543-1234567
Order Date: 02.01.2026
Invoice Number : IN-DEL5-1234
Invoice Date : 03.01.2026
Sl. No  Description  Unit Price  Qty  Net Amount  Tax Rate  Tax Type  Tax Amount  Total Amount
1  Philips HL7756/00 750 Watt Mixer Grinder, 3 Jars (Black) | B01GZSQJPA  ₹2,965.25  1  ₹2,965.25  18%  IGST  ₹533.75  ₹3,499.00
TOTAL:  ₹533.75  ₹3,499.00
Amount in Words:
Three Thousand Four Hundred Ninety-nine only
For Cloudtail India Private Limited:
Please note that this invoice is not a demand for payment. amazon.in`,
    is: {
      store: 'Amazon',
      date: '2026-01-03',
      price: 3499,
      brand: 'Philips',
      name: 'Mixer Grinder',
      model: 'HL7756/00',
      more: 0,
    },
  },
  {
    about: 'a till roll with a discount and change',
    text: `JAI AMBE ELECTRONICS
Ring Road, Indore
GSTIN:23AAACI5524J1ZK
Bill No:1092  15-05-26 19:21
Item  Qty  Amt
USHA MIST AIR ICY FAN  1  2,199.00
--------------
Items: 1
Gross Amt  2,199.00
Disc  -199.00
Net Amt  2,000.00
Cash  2,000.00
Change  0.00
THANK YOU VISIT AGAIN`,
    is: {
      store: 'JAI AMBE ELECTRONICS',
      date: '2026-05-15',
      price: 2000,
      brand: 'Usha',
      name: 'ICY FAN',
      more: 0,
    },
  },
  {
    about: 'furniture, the date as 9th March',
    text: `Nilkamal Furniture Gallery
Hosur Road, Bengaluru
Date of Invoice : 9th March 2026
Item Name  Color  Qty  Price
Sofa 3 Seater Arthur  Brown  1  24,900.00
Delivery Charges  500.00
Total Amount  25,400.00
Warranty 36 months against manufacturing defects`,
    is: {
      store: 'Nilkamal Furniture Gallery',
      date: '2026-03-09',
      price: 25400,
      name: 'Sofa 3 Seater',
      months: 36,
      more: 0,
    },
  },
  {
    about: 'headings and values in two rows, the IMEI in a column',
    text: `BIG C MOBILES PVT LTD
Ameerpet, Hyderabad
Invoice Date  Invoice No
12-Sep-2026  BC/2026/8812
Product Name  IMEI Number  Qty  Total Amount
Redmi Note 14 5G 6GB+128GB  864512078899001  1  17,999.00
Grand Total  17,999.00`,
    is: {
      store: 'BIG C MOBILES PVT LTD',
      date: '2026-09-12',
      price: 17999,
      brand: 'Redmi',
      name: 'Note 14',
      serial: '864512078899001',
      more: 0,
    },
  },
  {
    about: 'a geyser with a guarantee for each part',
    text: `Shree Ganesh Traders
Tax Invoice
Inv. No: 88  Dt: 11.11.2026
Description  HSN  Qty  Rate  Disc%  Amount
Racold Eterno Pro 25L Geyser  8516  1  9,800.00  10  8,820.00
Round Off  0.40
Total  10,408.00
Guarantee: Tank 7 years, Element 2 years, Product 2 years`,
    is: {
      store: 'Shree Ganesh Traders',
      date: '2026-11-11',
      price: 10408,
      brand: 'Racold',
      name: 'Geyser',
      months: 24,
      parts: [['Tank', 84]],
      more: 0,
    },
  },
  {
    about: 'a chain store with item codes',
    text: `Infiniti Retail Limited
A TATA Enterprise
Croma - Andheri West
TAX INVOICE
Invoice Number: S0912345678
Invoice Date: 26-JAN-2026 13:05
Customer Details
Place of Supply: Maharashtra (27)
Sr  Item Code  Item Description  HSN  Qty  Gross Value  Net Value
1  300412  Sony WH-CH720N Headphones Black  851830  1  9,990.00  7,990.00
Serial No: 4512887
Total Invoice Value  7,990.00
Payment: HDFC CREDIT CARD  7,990.00`,
    is: {
      store: 'Croma',
      date: '2026-01-26',
      price: 7990,
      brand: 'Sony',
      name: 'Headphones',
      model: 'WH-CH720N',
      serial: '4512887',
      more: 0,
    },
  },
  {
    about: 'a next service date',
    text: `AQUA CARE SERVICES
Model: KENT GRAND PLUS
Kent RO Water Purifier  16,500/-
Purchase date: 08-06-2026
Next service date: 08-09-2026
Machine Sr No: KG24110988
Total Rs. 16,500/-
Received with thanks`,
    is: {
      store: 'AQUA CARE SERVICES',
      date: '2026-06-08',
      price: 16500,
      brand: 'Kent',
      name: 'RO Water Purifier',
      serial: 'KG24110988',
    },
  },
  {
    about: 'a scooter in one row, chassis in a column',
    text: `SHAKTI AUTOMOBILES
TVS Authorised Main Dealer
Tax Invoice No: SA/26/771   Date: 13/04/2026
Model  Colour  Chassis No.  Engine No.  Amount
TVS Jupiter 125 Disc  Blue  MD626CK28R1B01234  CK2BR1234567  91,500.00
Total Rs. 91,500.00
Rupees Ninety One Thousand Five Hundred Only`,
    is: {
      store: 'SHAKTI AUTOMOBILES',
      date: '2026-04-13',
      price: 91500,
      brand: 'TVS',
      name: 'Jupiter 125',
      serial: 'MD626CK28R1B01234',
      more: 0,
    },
  },
  {
    about: 'letters for digits in the date and price',
    text: `Titan Eye+
Tax lnvoice
Date : l8/O3/2026
Description  Qty  Amount
Fastrack Sunglasses P357BK1  1  l,295.00
Total  1,295.00`,
    is: {
      store: 'Titan Eye+',
      date: '2026-03-18',
      price: 1295,
      brand: 'Fastrack',
      name: 'Sunglasses',
      model: 'P357BK1',
      more: 0,
    },
  },
  {
    about: 'an order message',
    text: `Hi Aman, your order is confirmed!
realme Buds T310 (Blue)
Order placed on 5 Dec 2026
Amount paid: ₹2,199
Delivery by 9 Dec 2026
Track on flipkart.com`,
    is: { store: 'Flipkart', date: '2026-12-05', price: 2199, brand: 'Realme', name: 'Buds T310' },
  },
  {
    about: 'a table with a model and a serial column, two things',
    text: `Bajaj Electronics
Electronics Mart India Limited
Kukatpally Hyderabad
GSTIN 36AAACI5524J1ZK
Bill No KKP/2026/11092  Date 18.10.2026
Customer Name  Sunitha
Mobile No  9900112233
SNo  Product  Model  Serial No  Qty  Price
1  TCL 55 inch QLED TV  55C655  2408TC550099  1  38,990.00
2  Zebronics Soundbar  ZEB-JUKE BAR 200A  ZB88121  1  4,999.00
Total  43,989.00
Rupees Forty Three Thousand Nine Hundred Eighty Nine Only`,
    is: {
      store: 'Bajaj Electronics',
      date: '2026-10-18',
      price: 38990,
      brand: 'TCL',
      name: 'QLED TV',
      model: '55C655',
      serial: '2408TC550099',
      more: 1,
    },
  },
  {
    about: 'a sewing machine, handwritten style memo',
    text: `M/S. LAXMI SEWING & HOME NEEDS
Main Road, Ranchi
CASH/CREDIT MEMO
No 778
Date 3-1-26
To Smt. Geeta Devi
Particulars  Qty  Rate  Amount
Usha Janome Dream Stitch  1  11,200  11,200.00
Machine No. UJ8812345
Less Discount  700.00
Total  10,500.00
2 years guarantee`,
    is: {
      store: 'LAXMI SEWING & HOME NEEDS',
      date: '2026-01-03',
      price: 10500,
      brand: 'Usha',
      name: 'Dream Stitch',
      serial: 'UJ8812345',
      months: 24,
      more: 0,
    },
  },
  {
    about: 'a protection plan with its own price',
    text: `Imagine Tresor
Apple Premium Reseller
Tax Invoice
Invoice No. IM/2026/443  Invoice Date 07-Nov-2026
Description of Goods  HSN  Qty  Unit Price  Total
MacBook Air 13 M4 16GB 256GB Midnight MW123HN/A  8471  1  84,661.02  99,900.00
SN: C02XK1ABJG5J
AppleCare+ Protection Plan  9987  1  9,406.78  11,100.00
Invoice Total  1,11,000.00`,
    is: {
      store: 'Imagine Tresor',
      date: '2026-11-07',
      price: 99900,
      brand: 'Apple',
      name: 'MacBook Air',
      model: 'MW123HN/A',
      serial: 'C02XK1ABJG5J',
      more: 0,
    },
  },
  {
    about: 'an online bill, the amounts under the name',
    text: `FLIPKART INTERNET
Tax Invoice
Order Id: OD334455667788990011
Order Date: 11-07-2026, 10:21 PM
Invoice Date: 12-07-2026, 09:02 AM
Invoice Number # FAK12345678
Sold By: Tech-Connect Retail Private Limited
Product Title  Qty  Gross Amount  Discount  Taxable Value  IGST  Total
Motorola Edge 60 Fusion (Pantone Slipstream, 256 GB)
Warranty: 1 Year Manufacturer Warranty for Phone and 6 Months Warranty for In the Box Accessories
IMEI/Serial No: 351234567890123
1  24,999.00  -2,000.00  19,490.68  3,508.32  22,999.00
Handling Fee  1  49.00  0  41.53  7.47  49.00
Grand Total  ₹ 23,048.00`,
    is: {
      store: 'Flipkart',
      date: '2026-07-12',
      price: 23048,
      brand: 'Motorola',
      name: 'Edge 60 Fusion',
      serial: '351234567890123',
      months: 12,
      more: 0,
    },
  },
  {
    about: 'a car battery with the old one returned',
    text: `SURYA BATTERY HOUSE
Authorised Exide Dealer
Mob 9431012345
Bill Date: 28/02/2026
Item  Qty  Amount
Exide Mileage MLDIN44LH  1  5,150.00
Old battery return  -650.00
Net Payable  4,500.00
Warranty 30+30 months
Battery Sr.No. E5H6K112233`,
    is: {
      store: 'SURYA BATTERY HOUSE',
      date: '2026-02-28',
      price: 4500,
      brand: 'Exide',
      name: 'Mileage',
      model: 'MLDIN44LH',
      serial: 'E5H6K112233',
      more: 0,
    },
  },
  {
    about: 'two things, each with its discount',
    text: `Prestige Xclusive
Shop No.2, Anna Nagar
INVOICE
Inv.Date:19/06/2026
S.No  Item  Qty  MRP  Disc  Net
1  PRESTIGE IRIS PLUS 750W MIXER GRINDER  1  6,195.00  2,196.00  3,999.00
2  SVACHH PRESSURE COOKER 5L  1  2,600.00  601.00  1,999.00
Net Amount  5,998.00
You Saved  2,797.00`,
    is: {
      store: 'Prestige Xclusive',
      date: '2026-06-19',
      price: 3999,
      brand: 'Prestige',
      name: 'MIXER GRINDER',
      more: 1,
    },
  },
  {
    about: 'a total with rounding below it',
    text: `METRO SALES CORPORATION
Tax Invoice
Invoice No: MSC-1902
Dated: 6 August 2026
Description  Quantity  Rate  Amount
Hitachi 1.5 Ton Split AC RAS.G518PCAISF  1  43,750.00  43,750.00
Taxable Value  34,179.69
CGST 14%  4,785.16
SGST 14%  4,785.16
TOTAL  43,750.01
R/O  -0.01
Payable  43,750.00
Compressor warranty 10 years, PCB warranty 5 years`,
    is: {
      store: 'METRO SALES CORPORATION',
      date: '2026-08-06',
      price: 43750,
      brand: 'Hitachi',
      name: 'Split AC',
      model: 'RAS.G518PCAISF',
      parts: [
        ['Compressor', 120],
        ['PCB', 60],
      ],
      more: 0,
    },
  },
  {
    about: 'a camera, no headings',
    text: `DIGITAL PLANET
Camera & Lenses
Bill of Supply
DATE: 2026-05-02
Canon EOS R50 Kit RF-S18-45  1  Rs.68,995
Serial 052021004455
TOTAL Rs.68,995
SBI Card EMI available on Nikon`,
    is: {
      store: 'DIGITAL PLANET',
      date: '2026-05-02',
      price: 68995,
      brand: 'Canon',
      name: 'EOS R50',
      serial: '052021004455',
    },
  },
];
