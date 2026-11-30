import {
  calculateVatReturnBoxes,
  netInScopeOfVat,
  VatReturnDocument,
} from './VatReturnBoxes';

/*
 * One quarter, January to March 2026, worked by hand.
 *
 *   Sales
 *     A  invoice   10 Jan   net 1000.00  VAT 200.00  paid 600 on 1 Feb, 600 on 5 Apr
 *     B  invoice   20 Dec   net  500.00  VAT 100.00  paid 600 on 15 Jan
 *     C  credit    10 Feb   net -100.00  VAT   0.00  refunded 100 on 1 Mar
 *     D  invoice   15 Mar   net  300.00  VAT   0.00  (zero-rated) unpaid
 *   Purchases
 *     E  bill      20 Jan   net  400.00  VAT  80.00  paid 240 on 25 Jan
 *     F  expense   14 Feb   net   50.50  VAT  10.10  paid on the day
 *     G  bill       2 Apr   net 1000.00  VAT 200.00  unpaid
 */
const documents: VatReturnDocument[] = [
  {
    side: 'sales',
    date: '2026-01-10',
    net: 1000,
    vat: 200,
    total: 1200,
    settlements: [
      { date: '2026-02-01', amount: 600 },
      { date: '2026-04-05', amount: 600 },
    ],
  },
  {
    side: 'sales',
    date: '2025-12-20',
    net: 500,
    vat: 100,
    total: 600,
    settlements: [{ date: '2026-01-15', amount: 600 }],
  },
  {
    side: 'sales',
    date: '2026-02-10',
    net: -100,
    vat: 0,
    total: 100,
    settlements: [{ date: '2026-03-01', amount: 100 }],
  },
  {
    side: 'sales',
    date: '2026-03-15',
    net: 300,
    vat: 0,
    total: 300,
    settlements: [],
  },
  {
    side: 'purchases',
    date: '2026-01-20',
    net: 400,
    vat: 80,
    total: 480,
    settlements: [{ date: '2026-01-25', amount: 240 }],
  },
  {
    side: 'purchases',
    date: '2026-02-14',
    net: 50.5,
    vat: 10.1,
    total: 60.6,
    settlements: [{ date: '2026-02-14', amount: 60.6 }],
  },
  {
    side: 'purchases',
    date: '2026-04-02',
    net: 1000,
    vat: 200,
    total: 1200,
    settlements: [],
  },
];

const quarter = { fromDate: '2026-01-01', toDate: '2026-03-31' };

describe('calculateVatReturnBoxes', () => {
  it('on invoice (accrual) basis counts documents dated in the period', () => {
    expect(
      calculateVatReturnBoxes(documents, { ...quarter, basis: 'accrual' }),
    ).toEqual({
      box1: 200,
      box2: 0,
      box3: 200,
      box4: 90.1,
      box5: 109.9,
      box6: 1200,
      box7: 450,
      box8: 0,
      box9: 0,
    });
  });

  it('on cash basis counts the share of each document settled in the period', () => {
    // Sales: A half (500/100), B whole (500/100), C whole (-100/0), D none.
    // Purchases: E half (200/40), F whole (50.50/10.10), G none.
    expect(
      calculateVatReturnBoxes(documents, { ...quarter, basis: 'cash' }),
    ).toEqual({
      box1: 200,
      box2: 0,
      box3: 200,
      box4: 50.1,
      box5: 149.9,
      box6: 900,
      box7: 250,
      box8: 0,
      box9: 0,
    });
  });

  it('reports box 5 as a positive figure when VAT is to be reclaimed', () => {
    const boxes = calculateVatReturnBoxes(
      [
        {
          side: 'sales',
          date: '2026-01-05',
          net: 100,
          vat: 20,
          total: 120,
          settlements: [],
        },
        {
          side: 'purchases',
          date: '2026-01-06',
          net: 1000,
          vat: 200,
          total: 1200,
          settlements: [],
        },
      ],
      { ...quarter, basis: 'accrual' },
    );

    expect(boxes.box3).toBe(20);
    expect(boxes.box4).toBe(200);
    expect(boxes.box5).toBe(180);
  });

  it('counts a document no more than once on cash basis', () => {
    // Paid in full, and credited in full as well: settled twice over.
    const boxes = calculateVatReturnBoxes(
      [
        {
          side: 'purchases',
          date: '2026-01-05',
          net: 500,
          vat: 100,
          total: 600,
          settlements: [
            { date: '2026-01-10', amount: 600 },
            { date: '2026-01-11', amount: 120 },
          ],
        },
      ],
      { ...quarter, basis: 'cash' },
    );

    expect(boxes.box4).toBe(100);
    expect(boxes.box7).toBe(500);
  });

  it('rounds VAT to pence and leaves the pence out of the value boxes', () => {
    const boxes = calculateVatReturnBoxes(
      [
        {
          side: 'sales',
          date: '2026-01-05',
          net: 99.99,
          vat: 16.665,
          total: 116.655,
          settlements: [],
        },
      ],
      { ...quarter, basis: 'accrual' },
    );

    expect(boxes.box1).toBe(16.67);
    expect(boxes.box6).toBe(99);
  });
});

describe('netInScopeOfVat', () => {
  it('leaves out the lines outside the scope of VAT', () => {
    // Lines of 300 and 100, the 100 outside the scope: 300 of 400 counts.
    expect(
      netInScopeOfVat(400, [
        { net: 300, outsideTheScope: false },
        { net: 100, outsideTheScope: true },
      ]),
    ).toBe(300);
  });

  it('shares a document discount across its lines', () => {
    // The same lines with 40 off the document: net 360, three quarters in scope.
    expect(
      netInScopeOfVat(360, [
        { net: 300, outsideTheScope: false },
        { net: 100, outsideTheScope: true },
      ]),
    ).toBe(270);
  });

  it('is nothing when every line is outside the scope', () => {
    expect(netInScopeOfVat(100, [{ net: 100, outsideTheScope: true }])).toBe(0);
  });

  it('keeps the whole net when no line is outside the scope', () => {
    expect(
      netInScopeOfVat(250, [
        { net: 200, outsideTheScope: false },
        { net: 0, outsideTheScope: false },
      ]),
    ).toBe(250);
  });
});
