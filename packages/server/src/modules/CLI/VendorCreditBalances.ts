import { Knex } from 'knex';
import { round } from 'lodash';
import { Bill } from '@/modules/Bills/models/Bill';
import { VendorCredit } from '@/modules/VendorCredit/models/VendorCredit';

/** The counters are held to three decimal places. */
const money = (value: unknown) => round(Number(value ?? 0), 3);

export interface Change {
  old: number;
  new: number;
}

export interface VendorCreditBalance {
  id: number;
  number: string;
  creditable: number;
  refunded: Change;
  applied: Change;
  /** What was spent beyond the credit's value. */
  overUsed: number;
}

export interface BillBalance {
  id: number;
  number: string;
  total: number;
  paid: number;
  credited: Change;
  /** What was paid and credited beyond the bill's total. */
  overUsed: number;
}

export interface BalanceReport {
  vendorCredits: VendorCreditBalance[];
  bills: BillBalance[];
}

export interface BalanceSources {
  vendorCredits: Partial<VendorCredit>[];
  bills: Partial<Bill>[];
  refundedByCredit: Map<number, number>;
  appliedByCredit: Map<number, number>;
  creditedByBill: Map<number, number>;
}

const changed = ({ old, new: value }: Change) => old !== value;

/**
 * What the recompute in `add_tax_to_credits_and_receipts` does to each document,
 * from the movements actually recorded. A document is listed if a counter
 * would change or it is over-used. Over-use is worked out from the movements,
 * so it stays listed after the recompute, when nothing changes any more.
 *
 * Totals come from the models, so they are the ones the application shows.
 */
export const assessBalances = ({
  vendorCredits,
  bills,
  refundedByCredit,
  appliedByCredit,
  creditedByBill,
}: BalanceSources): BalanceReport => ({
  vendorCredits: vendorCredits
    .map((row) => {
      const credit = Object.assign(new VendorCredit(), row);
      const creditable = money(credit.creditableAmount);
      const refunded = {
        old: money(credit.refundedAmount),
        new: money(refundedByCredit.get(row.id)),
      };
      const applied = {
        old: money(credit.invoicedAmount),
        new: money(appliedByCredit.get(row.id)),
      };
      return {
        id: row.id,
        number: row.vendorCreditNumber,
        creditable,
        refunded,
        applied,
        overUsed: Math.max(money(refunded.new + applied.new - creditable), 0),
      };
    })
    .filter(
      (credit) =>
        changed(credit.refunded) ||
        changed(credit.applied) ||
        credit.overUsed > 0,
    ),
  bills: bills
    .map((row) => {
      const bill = Object.assign(new Bill(), row);
      const total = money(bill.total);
      const paid = money(bill.paymentAmount);
      const credited = {
        old: money(bill.creditedAmount),
        new: money(creditedByBill.get(row.id)),
      };
      return {
        id: row.id,
        number: row.billNumber,
        total,
        paid,
        credited,
        overUsed: Math.max(money(paid + credited.new - total), 0),
      };
    })
    .filter((bill) => changed(bill.credited) || bill.overUsed > 0),
});

/**
 * Reads a tenant database and assesses it, inside a read-only transaction, so
 * the server itself refuses any write made here.
 */
export const readBalances = async (knex: Knex): Promise<BalanceReport> => {
  const client = (knex as any).client;
  const connection = await client.acquireConnection();
  const sumBy = async (table: string, key: string) => {
    const rows: any[] = await knex(table)
      .connection(connection)
      .select(key)
      .sum('amount as total')
      .groupBy(key);

    return new Map<number, number>(
      rows.map((row) => [row[key], Number(row.total)]),
    );
  };
  try {
    await knex.raw('START TRANSACTION READ ONLY').connection(connection);

    return assessBalances({
      vendorCredits: await knex('vendor_credits').connection(connection),
      bills: await knex('bills').connection(connection),
      refundedByCredit: await sumBy(
        'refund_vendor_credit_transactions',
        'vendorCreditId',
      ),
      appliedByCredit: await sumBy(
        'vendor_credit_applied_bill',
        'vendorCreditId',
      ),
      creditedByBill: await sumBy('vendor_credit_applied_bill', 'billId'),
    });
  } finally {
    await knex.raw('ROLLBACK').connection(connection);
    await client.releaseConnection(connection);
  }
};
