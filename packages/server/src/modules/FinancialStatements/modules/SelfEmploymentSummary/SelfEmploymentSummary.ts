/*
 * The self-employment summary (GLOSSARY.md, "Self-employment summary"): a sole
 * trader's or partnership's income and expenses, arranged in the boxes of
 * HMRC's full self-employment pages (SA103F).
 *
 * Worked out from ledger postings to income and expense accounts. Those
 * postings are already net of VAT for a VAT-registered business, which posts
 * its VAT to the VAT account, and gross for one that is not registered, so no
 * VAT arithmetic happens here. Credit notes, vendor credits and refunds post
 * against the same accounts, so they reduce their box; a box that comes out
 * negative stays negative.
 *
 * Every income and expense account without a tax category is reported as
 * uncategorised, with its total (0 when nothing posted to it), and left out
 * of every box.
 *
 * Each account's total splits into allowable and disallowable by its
 * business use percentage, or is all disallowable on a disallowable account
 * (SelfAssessment/BusinessUseSplit); a box's allowable and disallowable are
 * the sums of its accounts', so they always add up to the box's amount. The
 * split is of the account's total for the period, whatever posted to it.
 *
 * Each figure keeps what it was summed from: a box names its accounts and
 * their totals, and every posting behind the figures is returned with the box
 * it counted in. The short layout, the General Ledger drill-down and the
 * period summary API build on these.
 *
 * The General Ledger filtered to some accounts also lists their
 * sub-accounts, so a figure offers the drill-down only when every
 * sub-account with postings in the period is summed into that same figure;
 * otherwise the ledger's total would not match it.
 */
import {
  getTaxCategory,
  TAX_CATEGORY_BOXES,
  TaxCategory,
  TaxCategoryKind,
  taxCategoryKindForAccountType,
} from '@/modules/SelfAssessment/TaxCategories';
import { splitAllowable } from '@/modules/SelfAssessment/BusinessUseSplit';

/** An account as the summary reads it. */
export interface SelfEmploymentAccount {
  id: number;
  name: string;
  code: string;
  accountType: string;
  taxCategory: TaxCategory | null;
  /** All its costs are disallowable. */
  disallowable: boolean;
  /** 0 to 100; the share of its costs that is allowable. */
  businessUsePercent: number;
  /** The account it is a sub-account of, if any. */
  parentAccountId: number | null;
}

/** A ledger row as the summary reads it: one leg of a transaction. */
export interface SelfEmploymentLedgerRow {
  id: number;
  /** The source transaction that posted the row, e.g. `Expense`, `SaleInvoice`. */
  referenceType: string;
  referenceId: number;
  /** `YYYY-MM-DD` */
  date: string;
  accountId: number;
  debit: number;
  credit: number;
}

/**
 * A posting behind the summary: one ledger row to an income or expense
 * account, with its amount signed the way it counts in the summary (income
 * credit positive, expense debit positive).
 */
export interface SelfEmploymentPosting {
  /** The ledger row's ID. */
  id: number;
  /** The source transaction behind the row. Ledger rows are rewritten when it is re-saved; this stays. */
  referenceType: string;
  referenceId: number;
  /** `YYYY-MM-DD` */
  date: string;
  accountId: number;
  amount: number;
  /** The box it counts in, or null when its account is uncategorised. */
  box: TaxCategory | null;
}

/** One account's total within a box. */
export interface SelfEmploymentAccountTotal {
  accountId: number;
  taxCategory: TaxCategory;
  amount: number;
  /** The allowable part of the amount. */
  allowable: number;
  /** The rest of the amount. */
  disallowable: number;
}

/** One SA103F box. */
export interface SelfEmploymentBox {
  /** The box's key: a tax category key (use of home reports in premises costs). */
  key: TaxCategory;
  kind: TaxCategoryKind;
  amount: number;
  /** The allowable part of the amount: its accounts' allowable parts. */
  allowable: number;
  /** The rest of the amount: its accounts' disallowable parts. */
  disallowable: number;
  /** The accounts with postings in the box, by ID. */
  accountIds: number[];
  /** Those accounts' totals, in the same order. */
  accounts: SelfEmploymentAccountTotal[];
  /**
   * Whether the General Ledger filtered to `accountIds` totals the same as
   * the box: false when the box has no postings, or one of its accounts has
   * a sub-account with postings summed elsewhere.
   */
  drillDown: boolean;
}

/** An income or expense account with no tax category. */
export interface UncategorisedAccountTotal {
  accountId: number;
  name: string;
  code: string;
  accountType: string;
  kind: TaxCategoryKind;
  /** 0 when nothing posted to it in the period. */
  amount: number;
  /**
   * Whether the General Ledger filtered to the account totals the same:
   * false when nothing posted to it, or a sub-account of it has postings.
   */
  drillDown: boolean;
}

export interface SelfEmploymentFigures {
  /** Every SA103F box, in HMRC's order, including empty ones. */
  boxes: SelfEmploymentBox[];
  /** The turnover box's amount. */
  turnover: number;
  /** Every income and expense account with no tax category. */
  uncategorised: UncategorisedAccountTotal[];
  /** Every posting behind the boxes and the uncategorised totals. */
  postings: SelfEmploymentPosting[];
}

/**
 * The sub-accounts of each account, at any depth.
 * @param {SelfEmploymentAccount[]} accounts
 * @returns {(accountId: number) => number[]}
 */
const subAccountsOf = (accounts: SelfEmploymentAccount[]) => {
  const children = new Map<number, number[]>();
  for (const account of accounts) {
    if (account.parentAccountId) {
      children.set(account.parentAccountId, [
        ...(children.get(account.parentAccountId) ?? []),
        account.id,
      ]);
    }
  }
  return (accountId: number): number[] => {
    const found = new Set<number>();
    const visit = (id: number) =>
      (children.get(id) ?? []).forEach((child) => {
        if (!found.has(child)) {
          found.add(child);
          visit(child);
        }
      });
    visit(accountId);
    return [...found];
  };
};

const toPence = (amount: number) => Math.round((Number(amount) || 0) * 100);
const toPounds = (pence: number) => pence / 100;

/**
 * Sums ledger rows into the SA103F boxes.
 * @param {SelfEmploymentAccount[]} accounts - The organisation's accounts.
 * @param {SelfEmploymentLedgerRow[]} rows - Ledger rows for the period and basis.
 * @returns {SelfEmploymentFigures}
 */
export const summariseSelfEmployment = (
  accounts: SelfEmploymentAccount[],
  rows: SelfEmploymentLedgerRow[],
): SelfEmploymentFigures => {
  const accountsById = new Map(accounts.map((a) => [a.id, a]));
  const penceByAccount = new Map<number, number>();
  const postings: SelfEmploymentPosting[] = [];

  for (const row of rows) {
    const account = accountsById.get(row.accountId);
    if (!account) continue;

    const kind = taxCategoryKindForAccountType(account.accountType);
    if (!kind) continue;

    const pence =
      kind === 'income'
        ? toPence(row.credit) - toPence(row.debit)
        : toPence(row.debit) - toPence(row.credit);
    const box = account.taxCategory
      ? ((getTaxCategory(account.taxCategory)?.box as TaxCategory) ?? null)
      : null;

    penceByAccount.set(
      account.id,
      (penceByAccount.get(account.id) ?? 0) + pence,
    );
    postings.push({
      id: row.id,
      referenceType: row.referenceType,
      referenceId: row.referenceId,
      date: row.date,
      accountId: account.id,
      amount: toPounds(pence),
      box,
    });
  }

  const accountIds = [...penceByAccount.keys()].sort((a, b) => a - b);
  const subAccounts = subAccountsOf(accounts);
  /** Whether the General Ledger on these accounts lists only these postings. */
  const drillsDownTo = (ids: number[]) =>
    ids.length > 0 &&
    ids.every((id) =>
      subAccounts(id).every(
        (sub) => !penceByAccount.has(sub) || ids.includes(sub),
      ),
    );
  const boxes: SelfEmploymentBox[] = TAX_CATEGORY_BOXES.map((key) => {
    const totals = accountIds
      .map((id) => accountsById.get(id))
      .filter(
        (account) =>
          account.taxCategory &&
          getTaxCategory(account.taxCategory)?.box === key,
      )
      .map((account): SelfEmploymentAccountTotal => {
        const pence = penceByAccount.get(account.id);
        const split = splitAllowable(pence, account);

        return {
          accountId: account.id,
          taxCategory: account.taxCategory,
          amount: toPounds(pence),
          allowable: toPounds(split.allowable),
          disallowable: toPounds(split.disallowable),
        };
      });
    const sum = (part: 'amount' | 'allowable' | 'disallowable') =>
      toPounds(totals.reduce((pence, t) => pence + toPence(t[part]), 0));

    return {
      key,
      kind: getTaxCategory(key).kind,
      amount: sum('amount'),
      allowable: sum('allowable'),
      disallowable: sum('disallowable'),
      accountIds: totals.map((t) => t.accountId),
      accounts: totals,
      drillDown: drillsDownTo(totals.map((t) => t.accountId)),
    };
  });

  const uncategorised = accounts
    .filter(
      (account) =>
        !account.taxCategory &&
        taxCategoryKindForAccountType(account.accountType),
    )
    .sort((a, b) => a.id - b.id)
    .map(
      (account): UncategorisedAccountTotal => ({
        accountId: account.id,
        name: account.name,
        code: account.code,
        accountType: account.accountType,
        kind: taxCategoryKindForAccountType(account.accountType),
        amount: toPounds(penceByAccount.get(account.id) ?? 0),
        drillDown: penceByAccount.has(account.id) && drillsDownTo([account.id]),
      }),
    );

  return {
    boxes,
    turnover: boxes.find((b) => b.key === 'turnover')?.amount ?? 0,
    uncategorised,
    postings,
  };
};
