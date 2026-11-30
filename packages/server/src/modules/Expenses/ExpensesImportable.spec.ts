import { ExpensesImportable } from './ExpensesImportable';
import { CreateExpense } from './commands/CreateExpense.service';
import { ServiceError } from '../Items/ServiceError';

const row = (line: Record<string, unknown> = {}) =>
  ({
    paymentDate: '2026-11-10',
    paymentAccountId: 1,
    categories: [{ index: 1, expenseAccountId: 2, amount: 45, ...line }],
  }) as any;

describe('ExpensesImportable', () => {
  const created = { id: 7 };
  const importable = new ExpensesImportable({
    newExpense: async () => created,
  } as unknown as CreateExpense);

  it('imports an ordinary expense row', async () => {
    await expect(importable.importable(row())).resolves.toBe(created);
  });

  it.each([
    { allowanceType: 'car_van' },
    { quantity: 9000 },
    { unitRate: 0.45 },
  ])('rejects a row carrying the mileage field %o', async (line) => {
    const result = importable.importable(row(line));
    await expect(result).rejects.toBeInstanceOf(ServiceError);
    await expect(result).rejects.toMatchObject({
      errorType: 'MILEAGE_FIELDS_NOT_ACCEPTED',
      message: expect.stringMatching(/mileage dialog/),
    });
  });

  it.each([{ useOfHomeMonth: '2026-11' }, { useOfHomeHours: 60 }])(
    'rejects a row carrying the use of home field %o',
    async (fields) => {
      const result = importable.importable({ ...row(), ...fields });
      await expect(result).rejects.toMatchObject({
        errorType: 'USE_OF_HOME_FIELDS_NOT_ACCEPTED',
        message: expect.stringMatching(/use of home dialog/),
      });
    },
  );
});
