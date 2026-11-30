import { InventoryValuationSheet } from './InventoryValuationSheet';
import { InventoryValuationSheetRepository } from './InventoryValuationSheetRepository';
import { IInventoryValuationReportQuery } from './InventoryValuationSheet.types';

const query = (
  overrides: Partial<IInventoryValuationReportQuery> = {},
): IInventoryValuationReportQuery =>
  ({
    asDate: '2026-06-30',
    itemsIds: [],
    branchesIds: [],
    warehousesIds: [],
    noneTransactions: false,
    noneZero: false,
    onlyActive: false,
    numberFormat: {},
    ...overrides,
  }) as IInventoryValuationReportQuery;

/**
 * A repository holding two inventory items: one with stock, one never moved.
 */
const repository = () =>
  ({
    inventoryItems: [
      { id: 1, name: 'Stocked', code: 'S' },
      { id: 2, name: 'Never moved', code: 'N' },
    ],
    INInventoryCostLots: new Map([[1, { cost: 100, quantity: 10 }]]),
    OUTInventoryCostLots: new Map([[1, { cost: 40, quantity: 4 }]]),
  }) as unknown as InventoryValuationSheetRepository;

const itemNames = (filter: Partial<IInventoryValuationReportQuery>) =>
  new InventoryValuationSheet(query(filter), repository(), {
    baseCurrency: 'GBP',
  } as any)
    .reportData()
    .items.map((item) => item.name);

describe('InventoryValuationSheet filters', () => {
  it('lists every inventory item with no filter', () => {
    expect(itemNames({})).toEqual(['Stocked', 'Never moved']);
  });

  it('hides items without transactions without an items filter', () => {
    expect(itemNames({ noneTransactions: true })).toEqual(['Stocked']);
  });

  it('hides zero-valued items without an items filter', () => {
    expect(itemNames({ noneZero: true })).toEqual(['Stocked']);
  });

  it('hides inactive items without an items filter', () => {
    expect(itemNames({ onlyActive: true })).toEqual(['Stocked']);
  });
});

describe('InventoryValuationSheetRepository', () => {
  it('values the cost lots as of the report date', async () => {
    const builders: any[] = [];
    const costLotsQuery = () => {
      const builder: any = {
        modify: jest.fn(() => builder),
        whereIn: jest.fn(() => builder),
        sum: jest.fn(() => builder),
        select: jest.fn(() => builder),
        groupBy: jest.fn(() => builder),
      };
      builders.push(builder);
      const query: any = {
        onBuild: (build) => {
          build(builder);
          return query;
        },
        where: () => Promise.resolve([]),
      };
      return query;
    };
    const repo = new InventoryValuationSheetRepository();
    Object.assign(repo, {
      inventoryCostLotTracker: () => ({ query: costLotsQuery }),
      inventoryItems: [{ id: 1 }],
    });
    repo.setFilter(query({ asDate: '2026-06-30' }));

    await repo.asyncCostLotsTransactions();

    expect(builders).toHaveLength(2);
    builders.forEach((builder) =>
      expect(builder.modify).toHaveBeenCalledWith(
        'filterDateRange',
        null,
        '2026-06-30',
      ),
    );
  });
});
