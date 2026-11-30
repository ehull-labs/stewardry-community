import { DateRange } from '@/modules/Organization/FinancialYearStart';

export const HtmlTableCustomCss = `
table tr.row-type--total td{
  font-weight: 600;
}
table tr td:not(:first-child) {
  border-left: 1px solid #ececec;
}
table tr:last-child td {
  border-bottom: 1px solid #ececec; 
}
table .cell--credit,
table .cell--debit,
table .column--credit,
table .column--debit{
  text-align: right;
}
`;

export const getJournalSheetDefaultQuery = (period: DateRange) => ({
  // The period asked for falls back to this financial year so far.
  fromDate: period.fromDate,
  toDate: period.toDate,
  fromRange: null,
  toRange: null,
  accountsIds: [],
  numberFormat: {
    precision: 2,
    divideOn1000: false,
    showZero: false,
    formatMoney: 'total',
    negativeFormat: 'mines',
  },
});
