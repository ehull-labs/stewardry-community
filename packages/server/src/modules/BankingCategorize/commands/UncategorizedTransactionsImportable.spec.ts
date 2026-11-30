import { ServiceError } from '@/modules/Items/ServiceError';
import { ImportRowSkipped } from '@/modules/Import/ImportRowSkipped';
import { OFX_COLUMNS } from '@/modules/Import/parsers/ofx.utils';
import { UncategorizedTransactionsImportable } from './UncategorizedTransactionsImportable';

/**
 * A UK bank CSV with separate Paid in / Paid out columns and day-first dates
 * must import through the generic wizard with the right signs. Positive
 * amount is money in, negative is money out: amount = paidIn - paidOut.
 */
describe('UncategorizedTransactionsImportable', () => {
  const context = {
    rowIndex: 0,
    import: { paramsParsed: { accountId: 12, batch: 'batch-1' } },
  } as any;

  let created: { dto: Record<string, unknown>; trx: unknown }[];
  /** FITIDs already stored for the account, as `${accountId}:${fitId}`. */
  let existingFitIds: Set<string>;
  let lookups: { where: Record<string, unknown>; trx: unknown }[];
  /** The bank account's currency, and the organisation's base currency. */
  let accountCurrency: string | null;
  let baseCurrency: string;

  const makeImportable = () => {
    created = [];
    existingFitIds = new Set();
    lookups = [];
    accountCurrency = 'GBP';
    baseCurrency = 'GBP';
    const createService = {
      create: async (dto: Record<string, unknown>, trx: unknown) => {
        created.push({ dto, trx });
        if (dto.fitId) existingFitIds.add(`${dto.accountId}:${dto.fitId}`);
        return { id: 1, ...dto };
      },
    } as any;
    const accountModel = (() => ({
      query: () => ({
        findById: async (id: number) => ({ id, currencyCode: accountCurrency }),
      }),
    })) as any;
    const tenancyContext = {
      getTenantMetadata: async () => ({ baseCurrency }),
    } as any;
    const transactionModel = (() => ({
      query: (trx: unknown) => ({
        findOne: async (where: { accountId: number; fitId: string }) => {
          lookups.push({ where, trx });
          return existingFitIds.has(`${where.accountId}:${where.fitId}`)
            ? { id: 99 }
            : undefined;
        },
      }),
    })) as any;

    return new UncategorizedTransactionsImportable(
      createService,
      accountModel,
      transactionModel,
      tenancyContext,
    );
  };

  describe('transform', () => {
    it('derives a signed amount from Paid in / Paid out columns (Lloyds)', () => {
      const importable = makeImportable();

      const moneyOut = importable.transform(
        { date: '26/03/2024', paidOut: '45.00', paidIn: '' } as any,
        context,
      );
      const moneyIn = importable.transform(
        { date: '27/03/2024', paidIn: '£1,200.00' } as any,
        context,
      );

      expect(moneyOut).toEqual({
        date: '2024-03-26',
        amount: -45,
        accountId: 12,
        batch: 'batch-1',
      });
      expect(moneyIn).toEqual({
        date: '2024-03-27',
        amount: 1200,
        accountId: 12,
        batch: 'batch-1',
      });
    });

    it('reads a single signed Amount with a dd/MM/yyyy date (Barclays)', () => {
      const importable = makeImportable();

      const row = importable.transform(
        { date: '05/01/2024', amount: '-£12.50', description: 'Coffee' } as any,
        context,
      );

      expect(row).toMatchObject({
        date: '2024-01-05',
        amount: -12.5,
        description: 'Coffee',
      });
    });

    it('reads a signed Value with a dd MMM yyyy date (NatWest)', () => {
      const importable = makeImportable();

      const row = importable.transform(
        { date: '17 Feb 2024', amount: '-1,234.56' } as any,
        context,
      );

      expect(row).toMatchObject({ date: '2024-02-17', amount: -1234.56 });
    });

    it('keeps an existing ISO date and numeric amount as they are', () => {
      const importable = makeImportable();

      const row = importable.transform(
        { date: '2024-03-26', amount: 6410.19 } as any,
        context,
      );

      expect(row).toMatchObject({ date: '2024-03-26', amount: 6410.19 });
    });

    it('treats a negative Paid out as money out of its absolute size', () => {
      const importable = makeImportable();

      const row = importable.transform(
        { date: '2024-03-26', paidOut: '-45.00' } as any,
        context,
      );

      expect(row.amount).toBe(-45);
    });

    it('never passes Paid in / Paid out through to the insert', () => {
      const importable = makeImportable();

      const row = importable.transform(
        { date: '2024-03-26', amount: '10', paidIn: '', paidOut: '' } as any,
        context,
      );

      expect(row).not.toHaveProperty('paidIn');
      expect(row).not.toHaveProperty('paidOut');
    });

    it('throws when neither Amount nor Paid in / Paid out is given', () => {
      const importable = makeImportable();

      expect(() =>
        importable.transform(
          { date: '26/03/2024', description: 'Blank' } as any,
          context,
        ),
      ).toThrow(
        new ServiceError(
          'BANK_TRANSACTION_AMOUNT_MISSING',
          'Map either Amount or Paid in / Paid out and give the row a value.',
        ),
      );
    });

    it('throws when Amount and a Paid column are both given', () => {
      const importable = makeImportable();

      expect(() =>
        importable.transform(
          { date: '26/03/2024', amount: '10', paidOut: '10' } as any,
          context,
        ),
      ).toThrow(
        new ServiceError(
          'BANK_TRANSACTION_AMOUNT_AMBIGUOUS',
          'Use either Amount or Paid in / Paid out, not both.',
        ),
      );
    });

    it('throws when an amount is not a number', () => {
      const importable = makeImportable();

      expect(() =>
        importable.transform(
          { date: '26/03/2024', paidIn: 'ten pounds' } as any,
          context,
        ),
      ).toThrow(
        new ServiceError(
          'BANK_TRANSACTION_AMOUNT_INVALID',
          'Amount, Paid in and Paid out must be numbers.',
        ),
      );
    });
  });

  describe('statement type and balance (#8)', () => {
    it('keeps the type as the bank wrote it and never stores the balance', () => {
      const row = makeImportable().transform(
        {
          date: '26/03/2026',
          amount: '-45.00',
          statementType: '  DD ',
          balance: '954.80',
        } as any,
        context,
      );
      expect(row).toMatchObject({ amount: -45, statementType: 'DD' });
      expect(row).not.toHaveProperty('balance');
    });

    it('leaves out an empty type', () => {
      const row = makeImportable().transform(
        { date: '26/03/2026', amount: '1', statementType: '  ' } as any,
        context,
      );
      expect(row).not.toHaveProperty('statementType');
    });

    // A newest-first export (NatWest style) with the 2 Mar salary missing.
    const statement = [
      { date: '05/03/2026', paidOut: '154.70', balance: '2,000.00' },
      { date: '02/03/2026', paidOut: '0.10', balance: '2,154.70' },
      { date: '01/03/2026', paidOut: '45.20', balance: '954.80' },
    ];

    it('warns about the line after a gap in the running balance', () => {
      const check = makeImportable().checkFile(statement as any, {} as any);
      expect(check.warnings).toEqual([
        {
          rowNumber: 2,
          message:
            "The balance on this line is 2,154.70, but line 3's balance plus " +
            "this line's amount comes to 954.70. A line may be missing or " +
            'repeated between them.',
        },
      ]);
      expect(check.notes).toEqual([
        'Opening balance 1,000.00, closing balance 2,000.00 (lines read newest first).',
        "The running balance doesn't add up on 1 line.",
      ]);
    });

    it('says the balance adds up when it does', () => {
      const whole = [
        statement[0],
        statement[1],
        { date: '02/03/2026', paidIn: '1,200.00', balance: '2,154.80' },
        statement[2],
      ];
      const check = makeImportable().checkFile(whole as any, {} as any);
      expect(check.warnings).toEqual([]);
      expect(check.notes[1]).toBe('The running balance adds up on every line.');
    });

    it('checks nothing without a Balance column', () => {
      const noBalance = statement.map(({ balance: _b, ...row }) => row);
      expect(makeImportable().checkFile(noBalance as any, {} as any)).toEqual({
        warnings: [],
        notes: [],
      });
    });
  });

  it('imports rows one at a time so in-file duplicates are seen', () => {
    expect(makeImportable().concurrency).toBe(1);
  });

  describe('autoMapping', () => {
    it('maps the OFX columns straight onto the fields', () => {
      expect(makeImportable().autoMapping([...OFX_COLUMNS])).toEqual([
        { from: 'Date', to: 'date' },
        { from: 'Payee', to: 'payee' },
        { from: 'Description', to: 'description' },
        { from: 'Reference No.', to: 'referenceNo' },
        { from: 'Amount', to: 'amount' },
        { from: 'FITID', to: 'fitId' },
        { from: 'Currency', to: 'currencyCode' },
      ]);
    });

    it('leaves a CSV with its own headings to the mapping step', () => {
      expect(
        makeImportable().autoMapping(['Date', 'Description', 'Paid out']),
      ).toBeUndefined();
    });
  });

  describe('importable', () => {
    const trx = { id: 'trx' } as any;

    it('creates the transaction from a well-formed row', async () => {
      const importable = makeImportable();
      const row = importable.transform(
        { date: '26/03/2024', paidIn: '100' } as any,
        context,
      );

      await importable.importable(row, trx);

      expect(created).toEqual([
        {
          dto: {
            date: '2024-03-26',
            amount: 100,
            accountId: 12,
            batch: 'batch-1',
            currencyCode: 'GBP',
          },
          trx,
        },
      ]);
    });

    it('skips a row whose FITID is already stored for the account', async () => {
      const importable = makeImportable();
      existingFitIds.add('12:2024032600001');
      const row = importable.transform(
        { date: '2024-03-26', amount: '-45.00', fitId: '2024032600001' } as any,
        context,
      );

      await expect(importable.importable(row, trx)).rejects.toThrow(
        ImportRowSkipped,
      );
      expect(created).toEqual([]);
      expect(lookups).toEqual([
        { where: { accountId: 12, fitId: '2024032600001' }, trx },
      ]);
    });

    it('does not skip the same FITID held by a different account', async () => {
      const importable = makeImportable();
      existingFitIds.add('7:2024032600001');
      const row = importable.transform(
        { date: '2024-03-26', amount: '-45.00', fitId: '2024032600001' } as any,
        context,
      );

      await importable.importable(row, trx);

      expect(created).toHaveLength(1);
      expect(created[0].dto).toMatchObject({
        accountId: 12,
        fitId: '2024032600001',
      });
    });

    it('creates once when the same FITID appears twice in one file', async () => {
      const importable = makeImportable();
      const first = importable.transform(
        { date: '2024-03-26', amount: '-45.00', fitId: 'F1' } as any,
        context,
      );
      const second = importable.transform(
        { date: '2024-03-26', amount: '-45.00', fitId: 'F1' } as any,
        context,
      );

      await importable.importable(first, trx);
      await expect(importable.importable(second, trx)).rejects.toThrow(
        ImportRowSkipped,
      );
      expect(created).toHaveLength(1);
    });

    it("stores the statement's currency when it matches the account", async () => {
      const importable = makeImportable();
      const row = importable.transform(
        { date: '2024-03-26', amount: '-45.00', currencyCode: ' gbp ' } as any,
        context,
      );

      await importable.importable(row, trx);

      expect(created[0].dto).toMatchObject({ currencyCode: 'GBP' });
    });

    it("stores the account's currency when the row has none", async () => {
      const importable = makeImportable();
      accountCurrency = 'EUR';
      baseCurrency = 'GBP';
      const row = importable.transform(
        { date: '2024-03-26', amount: '-45.00', currencyCode: '' } as any,
        context,
      );

      await importable.importable(row, trx);

      expect(created[0].dto).toMatchObject({ currencyCode: 'EUR' });
    });

    it("falls back to the organisation's base currency", async () => {
      const importable = makeImportable();
      accountCurrency = null;
      baseCurrency = 'GBP';
      const row = importable.transform(
        { date: '2024-03-26', amount: '-45.00' } as any,
        context,
      );

      await importable.importable(row, trx);

      expect(created[0].dto).toMatchObject({ currencyCode: 'GBP' });
    });

    it('refuses a row in a different currency from the account', async () => {
      const importable = makeImportable();
      const row = importable.transform(
        { date: '2024-03-26', amount: '-45.00', currencyCode: 'USD' } as any,
        context,
      );

      await expect(importable.importable(row, trx)).rejects.toThrow(
        new ServiceError(
          'BANK_TRANSACTION_CURRENCY_MISMATCH',
          'This line is in USD but the bank account is in GBP.',
        ),
      );
      expect(created).toEqual([]);
    });

    it('never looks up rows without a FITID', async () => {
      const importable = makeImportable();
      const row = importable.transform(
        { date: '26/03/2024', paidIn: '100', fitId: '' } as any,
        context,
      );

      await importable.importable(row, trx);

      expect(lookups).toEqual([]);
      expect(created[0].dto).not.toHaveProperty('fitId', '');
    });
  });
});
