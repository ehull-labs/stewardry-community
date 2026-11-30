import { planOwnerAccountsRepair, SeededAccount } from './OwnerAccountsRepair';

const SEEDED = new Date('2025-01-01');

/** The owner accounts exactly as the old seed wrote them. */
const oldSeed = (): SeededAccount[] => [
  {
    id: 1,
    name: 'Owner A Drawings',
    slug: 'owner-drawings',
    code: '20002',
    accountType: 'other-current-liability',
    description: 'Withdrawals by the owners.',
    seededAt: SEEDED,
  },
  {
    id: 2,
    name: 'Loan',
    slug: 'owner-drawings',
    code: '20003',
    accountType: 'other-current-liability',
    description: 'Money that has been borrowed from a creditor.',
    seededAt: SEEDED,
  },
  {
    id: 3,
    name: "Owner's Equity",
    slug: 'owner-equity',
    code: '30003',
    accountType: 'equity',
    description: '',
    seededAt: SEEDED,
  },
  {
    id: 4,
    name: 'Drawings',
    slug: 'drawings',
    code: '30003',
    accountType: 'equity',
    description:
      'Goods purchased with the intention of selling these to customers',
    seededAt: SEEDED,
  },
];

describe('planOwnerAccountsRepair', () => {
  it('repairs an organisation whose owner accounts were never touched', () => {
    expect(planOwnerAccountsRepair(oldSeed(), new Set())).toEqual([
      { type: 'delete', id: 1 },
      { type: 'update', id: 2, changes: { slug: 'loan' } },
      {
        type: 'update',
        id: 4,
        changes: {
          code: '30004',
          description:
            'Money and goods the owner takes out of the business for personal use.',
        },
      },
    ]);
  });

  it('keeps an Owner A Drawings account that has transactions, children or other references', () => {
    const operations = planOwnerAccountsRepair(oldSeed(), new Set([1]));
    expect(operations).not.toContainEqual({ type: 'delete', id: 1 });
    expect(operations).toHaveLength(2);
  });

  it('leaves alone accounts the organisation created itself', () => {
    const accounts = oldSeed().map((a) => ({ ...a, seededAt: null }));
    expect(planOwnerAccountsRepair(accounts, new Set())).toEqual([]);
  });

  it('does nothing on an organisation that is already repaired', () => {
    const first = planOwnerAccountsRepair(oldSeed(), new Set());
    const repaired = oldSeed()
      .filter(
        (a) => !first.some((op) => op.type === 'delete' && op.id === a.id),
      )
      .map((a) => {
        const op = first.find((o) => o.type === 'update' && o.id === a.id);
        return op && op.type === 'update' ? { ...a, ...op.changes } : a;
      });
    expect(planOwnerAccountsRepair(repaired, new Set())).toEqual([]);
  });

  it('keeps Drawings on its old code when another account already uses 30004', () => {
    const accounts = [
      ...oldSeed(),
      {
        id: 9,
        name: 'Capital Introduced',
        slug: 'capital-introduced',
        code: '30004',
        accountType: 'equity',
        description: '',
        seededAt: null,
      },
    ];
    const drawings = planOwnerAccountsRepair(accounts, new Set()).find(
      (op) => op.id === 4,
    );
    expect(drawings).toEqual({
      type: 'update',
      id: 4,
      changes: {
        description:
          'Money and goods the owner takes out of the business for personal use.',
      },
    });
  });

  it('keeps the Loan slug when another account already has the slug loan', () => {
    const accounts = [
      ...oldSeed(),
      {
        id: 9,
        name: 'Bank Loan',
        slug: 'loan',
        code: '20050',
        accountType: 'long-term-liability',
        description: '',
        seededAt: null,
      },
    ];
    expect(
      planOwnerAccountsRepair(accounts, new Set()).find((op) => op.id === 2),
    ).toBeUndefined();
  });

  it('keeps an Owner A Drawings account the organisation renamed for its own use', () => {
    const accounts = oldSeed().map((a) =>
      a.id === 1 ? { ...a, name: 'HMRC PAYE owed' } : a,
    );
    expect(planOwnerAccountsRepair(accounts, new Set())).not.toContainEqual({
      type: 'delete',
      id: 1,
    });
  });
});
