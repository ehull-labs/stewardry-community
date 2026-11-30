/*
 * The digital records behind a self-employment summary: how many source
 * transactions its figures come from, and a SHA-256 hash of them, so an
 * installed filing app can tell whether the books changed after it filed.
 *
 * A source transaction is the document or entry that posted to the ledger (an
 * invoice, a bill, an expense, a payment, a journal), named by its reference
 * type and ID. Ledger row IDs are deliberately not hashed: re-saving or
 * recalculating a transaction deletes and rewrites its ledger rows without
 * changing anything real, and the hash must not move when that happens.
 *
 * Each source transaction contributes one row per account and date, its
 * postings to that account on that date summed:
 *
 *   [referenceType, referenceId, date, accountId, amount]
 *
 * with the amount as a string with two decimals ("-3.10"). The rows are
 * sorted by reference type, reference ID, date and account ID, each is
 * serialised with JSON.stringify as the organisation archive serialises a
 * row's cells (RowDigest in OrganizationArchive/dump/DumpFormat.ts), followed
 * by a newline, and the hash is the hex SHA-256 of the UTF-8 concatenation.
 * Sorting rather than XOR-combining keeps two equal rows from cancelling out.
 *
 * After them comes one row per account the postings went to, sorted by
 * account ID, of what decides how its total is reported:
 *
 *   ["Account", accountId, taxCategory, businessUsePercent, disallowable]
 *
 * with the tax category null when it has none, so re-categorising an
 * account, or changing its business use or disallowable switch, changes the
 * hash even though no transaction changed.
 */
import * as crypto from 'crypto';

/** A posting behind the summary, as the record hash reads it. */
export interface DigitalRecordPosting {
  referenceType: string;
  referenceId: number;
  /** `YYYY-MM-DD` */
  date: string;
  accountId: number;
  amount: number;
}

/** An account behind the summary, as the record hash reads it. */
export interface DigitalRecordAccount {
  id: number;
  taxCategory: string | null;
  businessUsePercent: number;
  disallowable: boolean;
}

export interface DigitalRecords {
  /** The number of distinct source transactions behind the figures. */
  transactionCount: number;
  /** Hex SHA-256 over the source transactions, as described above. */
  digitalRecordHash: string;
}

type Row = [string, number, string, number, number];

const compareRows = (a: Row, b: Row): number => {
  for (let i = 0; i < 4; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
};

/**
 * Counts and hashes the source transactions behind the given postings, and
 * the accounts they went to.
 * @param {DigitalRecordPosting[]} postings
 * @param {DigitalRecordAccount[]} accounts - The organisation's accounts; only those posted to count.
 * @returns {DigitalRecords}
 */
export const digitalRecords = (
  postings: DigitalRecordPosting[],
  accounts: DigitalRecordAccount[],
): DigitalRecords => {
  const rows = new Map<string, Row>();
  const transactions = new Set<string>();

  for (const p of postings) {
    const reference = JSON.stringify([p.referenceType, p.referenceId]);
    const key = JSON.stringify([
      p.referenceType,
      p.referenceId,
      p.date,
      p.accountId,
    ]);
    const pence = Math.round((Number(p.amount) || 0) * 100);
    const row = rows.get(key);

    transactions.add(reference);
    if (row) {
      row[4] += pence;
    } else {
      rows.set(key, [
        p.referenceType,
        p.referenceId,
        p.date,
        p.accountId,
        pence,
      ]);
    }
  }

  const hash = crypto.createHash('sha256');
  for (const [type, id, date, accountId, pence] of [...rows.values()].sort(
    compareRows,
  )) {
    const amount = (pence / 100).toFixed(2);
    hash.update(
      `${JSON.stringify([type, id, date, accountId, amount])}\n`,
      'utf8',
    );
  }
  const postedTo = new Set(postings.map((p) => p.accountId));
  for (const account of [...accounts]
    .filter((a) => postedTo.has(a.id))
    .sort((a, b) => a.id - b.id)) {
    hash.update(
      `${JSON.stringify([
        'Account',
        account.id,
        account.taxCategory ?? null,
        Number(account.businessUsePercent),
        Boolean(account.disallowable),
      ])}\n`,
      'utf8',
    );
  }
  return {
    transactionCount: transactions.size,
    digitalRecordHash: hash.digest('hex'),
  };
};
