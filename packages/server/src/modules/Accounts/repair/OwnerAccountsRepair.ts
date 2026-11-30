/**
 * Repairs the owner accounts the original chart seed got wrong, on an
 * organisation that already has them: a liability-typed "Owner A Drawings",
 * a Loan account carrying the `owner-drawings` slug, and a Drawings account
 * that shared Owner's Equity's code and was described as inventory.
 *
 * Decides only; the tenant migration applies the result.
 */
export interface SeededAccount {
  id: number;
  name: string;
  slug: string;
  code: string;
  accountType: string;
  description: string | null;
  seededAt: Date | string | null;
}

export type RepairOperation =
  | { type: 'delete'; id: number }
  | {
      type: 'update';
      id: number;
      changes: Partial<Pick<SeededAccount, 'slug' | 'code' | 'description'>>;
    };

export const OLD_DRAWINGS_DESCRIPTION =
  'Goods purchased with the intention of selling these to customers';
export const DRAWINGS_DESCRIPTION =
  'Money and goods the owner takes out of the business for personal use.';

export const planOwnerAccountsRepair = (
  accounts: SeededAccount[],
  accountIdsInUse: Set<number>,
): RepairOperation[] => {
  const operations: RepairOperation[] = [];
  // Only the rows the seed wrote; an account the organisation made is theirs.
  const seeded = accounts.filter((a) => Boolean(a.seededAt));
  const isTaken = (field: 'slug' | 'code', value: string) =>
    accounts.some((a) => a[field] === value);

  // Matched on its seeded name too: a renamed account has been put to use.
  const ownerA = seeded.find(
    (a) =>
      a.name === 'Owner A Drawings' &&
      a.slug === 'owner-drawings' &&
      a.code === '20002' &&
      a.accountType === 'other-current-liability',
  );
  // An account with history keeps it: moving balances is the owner's call.
  if (ownerA && !accountIdsInUse.has(ownerA.id)) {
    operations.push({ type: 'delete', id: ownerA.id });
  }
  const loan = seeded.find(
    (a) => a.slug === 'owner-drawings' && a.code === '20003',
  );
  if (loan && !isTaken('slug', 'loan')) {
    operations.push({ type: 'update', id: loan.id, changes: { slug: 'loan' } });
  }
  const drawings = seeded.find(
    (a) => a.slug === 'drawings' && a.accountType === 'equity',
  );
  if (drawings) {
    const changes: Partial<SeededAccount> = {};
    if (drawings.code === '30003' && !isTaken('code', '30004')) {
      changes.code = '30004';
    }
    if (drawings.description === OLD_DRAWINGS_DESCRIPTION) {
      changes.description = DRAWINGS_DESCRIPTION;
    }
    if (Object.keys(changes).length > 0) {
      operations.push({ type: 'update', id: drawings.id, changes });
    }
  }
  return operations;
};
