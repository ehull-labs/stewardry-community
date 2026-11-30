import { round, sumBy } from 'lodash';

export type VatReturnBasis = 'accrual' | 'cash';

/**
 * One sales or purchase document, reduced to what the VAT return needs.
 *
 * `net` and `vat` are in the base currency and carry the document's sign: a
 * credit note or vendor credit is negative. `total` and the settlements are
 * in the document's own currency, and are only used for their ratio, which
 * apportions the document on cash basis.
 */
export interface VatReturnDocument {
  side: 'sales' | 'purchases';
  /** Tax point on invoice basis, as YYYY-MM-DD. */
  date: string;
  net: number;
  vat: number;
  total: number;
  /** What settled the document: payments, refunds, credits applied, or the day it was paid. */
  settlements: Array<{ date: string; amount: number }>;
}

export interface VatReturnPeriod {
  fromDate: string;
  toDate: string;
  basis: VatReturnBasis;
}

/**
 * The nine boxes of a UK VAT return. Boxes 1 to 5 are pounds and pence;
 * boxes 6 to 9 are whole pounds.
 */
export interface VatReturnBoxes {
  /** VAT due on sales and other outputs. */
  box1: number;
  /** VAT due on acquisitions of goods from the EU. */
  box2: number;
  /** Total VAT due: box 1 plus box 2. */
  box3: number;
  /** VAT reclaimed on purchases and other inputs. */
  box4: number;
  /** Net VAT to pay or reclaim: the difference between box 3 and box 4. */
  box5: number;
  /** Total value of sales and other outputs, excluding VAT. */
  box6: number;
  /** Total value of purchases and other inputs, excluding VAT. */
  box7: number;
  /** Total value of supplies of goods to the EU, excluding VAT. */
  box8: number;
  /** Total value of acquisitions of goods from the EU, excluding VAT. */
  box9: number;
}

/**
 * The code of the tax rate that marks a line as outside the scope of VAT.
 * Tax rate codes are unique in an organisation and this one cannot be changed
 * once a rate carries it, so one rate at most is outside the scope.
 */
export { OUTSIDE_THE_SCOPE_OF_VAT_CODE } from '@/modules/TaxRates/constants';

/** One line of a document: its net amount, and whether it is outside the scope of VAT. */
export interface VatReturnLine {
  net: number;
  outsideTheScope: boolean;
}

/**
 * The part of a document's net that belongs on the VAT return. Lines outside
 * the scope of VAT are left out of boxes 6 and 7; zero-rated and exempt lines
 * stay in. Whatever the document adds or takes off as a whole, a discount or
 * an adjustment, is shared across its lines by their net amounts.
 * @param {number} net - The document's net, discounts and adjustments included.
 * @param {VatReturnLine[]} lines
 * @returns {number}
 */
export const netInScopeOfVat = (net: number, lines: VatReturnLine[]) => {
  const linesNet = sumBy(lines, 'net');
  const outsideNet = sumBy(
    lines.filter((line) => line.outsideTheScope),
    'net',
  );
  if (!linesNet || !outsideNet) return net;

  return net * (1 - outsideNet / linesNet);
};

const inPeriod = (date: string, period: VatReturnPeriod) =>
  date >= period.fromDate && date <= period.toDate;

/**
 * The share of a document that falls in the period: all or nothing on
 * invoice basis, the settled fraction on cash basis. Never more than the whole
 * document, however much settled it: older books allowed a bill to be paid and
 * credited in full.
 */
const shareInPeriod = (
  document: VatReturnDocument,
  period: VatReturnPeriod,
): number => {
  if (period.basis === 'accrual') {
    return inPeriod(document.date, period) ? 1 : 0;
  }
  if (!document.total) return 0;

  const settled = sumBy(
    document.settlements.filter((s) => inPeriod(s.date, period)),
    'amount',
  );
  return Math.min(settled / document.total, 1);
};

const wholePounds = (value: number) => Math.trunc(round(value, 2));

/**
 * Works out the VAT return boxes for a period from the documents in the books.
 *
 * EU acquisitions and dispatches are not modelled, so boxes 2, 8 and 9 are
 * always zero.
 * @param {VatReturnDocument[]} documents
 * @param {VatReturnPeriod} period
 * @returns {VatReturnBoxes}
 */
export const calculateVatReturnBoxes = (
  documents: VatReturnDocument[],
  period: VatReturnPeriod,
): VatReturnBoxes => {
  const totals = {
    sales: { net: 0, vat: 0 },
    purchases: { net: 0, vat: 0 },
  };
  for (const document of documents) {
    const share = shareInPeriod(document, period);
    if (!share) continue;

    totals[document.side].net += document.net * share;
    totals[document.side].vat += document.vat * share;
  }
  const box1 = round(totals.sales.vat, 2);
  const box2 = 0;
  const box3 = round(box1 + box2, 2);
  const box4 = round(totals.purchases.vat, 2);

  return {
    box1,
    box2,
    box3,
    box4,
    // Always positive: whether it is paid or reclaimed follows from boxes 3 and 4.
    box5: round(Math.abs(box3 - box4), 2),
    box6: wholePounds(totals.sales.net),
    box7: wholePounds(totals.purchases.net),
    box8: 0,
    box9: 0,
  };
};
