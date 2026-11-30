/*
 * ItemsEntriesService and free-text lines (#117): item checks skip a line with
 * no item, a free-text line needs a description and an income account, and
 * its account defaults to the organisation's default income account.
 */
import { ItemsEntriesService } from './ItemsEntries.service';
import { ServiceError } from './ServiceError';

const SALES = 400;

/** A query builder that resolves to the given rows, whatever is asked. */
const queryOf = (rows: unknown[]) => {
  const builder: any = {
    whereIn: jest.fn(() => builder),
    where: jest.fn(() => builder),
    then: (resolve, reject) => Promise.resolve(rows).then(resolve, reject),
  };
  return builder;
};

const serviceWith = ({
  items = [] as any[],
  accounts = [] as any[],
  defaultIncomeAccount = SALES as unknown,
} = {}) => {
  const itemQuery = jest.fn(() => queryOf(items));
  const accountQuery = jest.fn(() => queryOf(accounts));
  const settings = { get: jest.fn(() => defaultIncomeAccount) };

  const service = new ItemsEntriesService(
    (() => ({ query: itemQuery })) as any,
    (() => ({ query: jest.fn() })) as any,
    (() => ({ query: accountQuery })) as any,
    (async () => settings) as any,
  );
  return { service, itemQuery, accountQuery, settings };
};

const incomeAccount = (id: number) => ({
  id,
  isParentType: (type: string) => type === 'income',
});
const bankAccount = (id: number) => ({ id, isParentType: () => false });

const errorTypeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return (error as ServiceError).errorType;
  }
  return null;
};

describe('ItemsEntriesService with free-text lines', () => {
  describe('item checks', () => {
    it('does not look for an item for a free-text line', async () => {
      const { service, itemQuery } = serviceWith({ items: [{ id: 1 }] });
      const entries: any[] = [
        { itemId: 1, quantity: 1, rate: 10 },
        { itemId: null, description: 'Call-out', quantity: 1, rate: 80 },
      ];

      await expect(
        service.validateItemsIdsExistance(entries),
      ).resolves.toHaveLength(1);
      await expect(
        service.validateNonSellableEntriesItems(entries),
      ).resolves.toBeUndefined();
      const whereIn = itemQuery.mock.results[0].value.whereIn;
      expect(whereIn).toHaveBeenCalledWith('id', [1]);
    });

    it('still refuses an item that does not exist', async () => {
      const { service } = serviceWith({ items: [] });

      expect(
        await errorTypeOf(service.validateItemsIdsExistance([{ itemId: 9 }])),
      ).toBe('ITEMS_NOT_FOUND');
    });
  });

  describe('validateFreeTextEntries', () => {
    it('accepts a free-text line with a description', async () => {
      const { service } = serviceWith();

      await expect(
        service.validateFreeTextEntries([{ description: 'Call-out charge' }]),
      ).resolves.toBeUndefined();
    });

    it.each([undefined, '', '   '])(
      'refuses a free-text line whose description is %p',
      async (description) => {
        const { service } = serviceWith();

        expect(
          await errorTypeOf(
            service.validateFreeTextEntries([{ itemId: null, description }]),
          ),
        ).toBe('FREE_TEXT_LINE_DESCRIPTION_REQUIRED');
      },
    );

    it('accepts an income account chosen for a line', async () => {
      const { service } = serviceWith({ accounts: [incomeAccount(410)] });

      await expect(
        service.validateFreeTextEntries([
          { description: 'Call-out', sellAccountId: 410 },
        ]),
      ).resolves.toBeUndefined();
    });

    it('refuses an account that does not exist', async () => {
      const { service } = serviceWith({ accounts: [] });

      expect(
        await errorTypeOf(
          service.validateFreeTextEntries([
            { description: 'Call-out', sellAccountId: 999 },
          ]),
        ),
      ).toBe('ENTRY_INCOME_ACCOUNT_NOT_FOUND');
    });

    it('refuses an account that is not an income account', async () => {
      const { service } = serviceWith({ accounts: [bankAccount(10)] });

      expect(
        await errorTypeOf(
          service.validateFreeTextEntries([
            { description: 'Call-out', sellAccountId: 10 },
          ]),
        ),
      ).toBe('ENTRY_INCOME_ACCOUNT_NOT_INCOME');
    });
  });

  describe('the default income account', () => {
    it('books a free-text line with no account of its own to it', async () => {
      const { service, settings } = serviceWith();

      const [line] = await service.assocFreeTextEntriesDefaultAccount([
        { itemId: null, sellAccountId: null },
      ]);

      expect(line.sellAccountId).toBe(SALES);
      expect(settings.get).toHaveBeenCalledWith({
        group: 'sales',
        key: 'default_income_account',
      });
    });

    it("keeps the account a free-text line names, and an item line's", async () => {
      const { service, settings } = serviceWith();

      const lines = await service.assocFreeTextEntriesDefaultAccount([
        { itemId: null, sellAccountId: 410 },
        { itemId: 1, sellAccountId: null },
      ]);

      expect(lines.map((l) => l.sellAccountId)).toEqual([410, null]);
      expect(settings.get).not.toHaveBeenCalled();
    });

    it('refuses a free-text line when no default is set', async () => {
      const { service } = serviceWith({ defaultIncomeAccount: null });

      expect(
        await errorTypeOf(
          service.assocFreeTextEntriesDefaultAccount([{ itemId: null }]),
        ),
      ).toBe('DEFAULT_INCOME_ACCOUNT_NOT_SET');
    });

    it("gives item lines their item's accounts and free-text lines the default", async () => {
      const { service } = serviceWith({
        items: [
          { id: 1, type: 'inventory', sellAccountId: 401, costAccountId: 501 },
        ],
      });

      const lines = await service.setItemsEntriesDefaultAccounts([
        { itemId: 1, quantity: 1, rate: 10 },
        { description: 'Call-out', quantity: 1, rate: 80 },
      ] as any[]);

      expect(lines[0]).toMatchObject({
        sellAccountId: 401,
        costAccountId: 501,
      });
      expect(lines[1]).toMatchObject({
        itemId: null,
        sellAccountId: SALES,
        costAccountId: null,
      });
    });
  });
});
