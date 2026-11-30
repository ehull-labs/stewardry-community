import { EditTaxRateService } from './EditTaxRate.service';
import { CommandTaxRatesValidators } from './CommandTaxRatesValidator.service';
import { ERRORS, OUTSIDE_THE_SCOPE_OF_VAT_CODE } from '../constants';

type Rate = {
  id: number;
  name: string;
  code: string;
  rate: number;
  active?: boolean;
};

/**
 * The edit service over an in-memory set of tax rates, with the real
 * validators. Returns the rates so a test can see what was written.
 */
const setup = (initial: Rate[]) => {
  let rates = initial.map((rate) => ({ ...rate }));
  let nextId = Math.max(...rates.map((r) => r.id)) + 1;
  const writes: string[] = [];

  const query = () => ({
    findById: (id: number) => {
      const found = () => rates.find((r) => r.id === id);
      return {
        then: (resolve: (v: unknown) => unknown) => resolve(found()),
        delete: async () => {
          writes.push(`delete ${id}`);
          rates = rates.filter((r) => r.id !== id);
        },
      };
    },
    findOne: async (where: Partial<Rate>) =>
      rates.find((r) => r.code === where.code),
    insertAndFetch: async (data: Rate) => {
      const rate = { ...data, id: nextId++ };
      writes.push(`insert ${rate.code}`);
      rates.push(rate);
      return rate;
    },
    patchAndFetchById: async (id: number, data: Partial<Rate>) => {
      writes.push(`patch ${id}`);
      const rate = rates.find((r) => r.id === id);
      Object.assign(rate, data);
      return rate;
    },
  });
  const model = () => ({ query });

  const service = new EditTaxRateService(
    { emitAsync: jest.fn().mockResolvedValue([]) } as any,
    { withTransaction: (work: (trx: unknown) => unknown) => work({}) } as any,
    new CommandTaxRatesValidators(model as any),
    model as any,
  );
  return { service, writes, rates: () => rates };
};

const OUTSIDE: Rate = {
  id: 1,
  name: 'Outside the scope of VAT',
  code: OUTSIDE_THE_SCOPE_OF_VAT_CODE,
  rate: 0,
};
const STANDARD: Rate = {
  id: 2,
  name: 'Standard rate',
  code: 'VAT-STANDARD',
  rate: 20,
};

const edit = (rate: Rate, changes: Partial<Rate>) => ({
  name: rate.name,
  code: rate.code,
  rate: rate.rate,
  description: '',
  isCompound: false,
  isNonRecoverable: false,
  active: true,
  ...changes,
});

describe('EditTaxRateService', () => {
  it('refuses to change the code of the outside-the-scope rate', async () => {
    const { service, writes } = setup([OUTSIDE, STANDARD]);

    await expect(
      service.editTaxRate(1, edit(OUTSIDE, { code: 'NO-VAT' }) as any),
    ).rejects.toMatchObject({ errorType: ERRORS.TAX_CODE_LOCKED });
    expect(writes).toEqual([]);
  });

  it('still lets the outside-the-scope rate be renamed, keeping its code', async () => {
    const { service, rates } = setup([OUTSIDE, STANDARD]);

    const edited = await service.editTaxRate(
      1,
      edit(OUTSIDE, { name: 'Out of scope' }) as any,
    );

    expect(edited).toMatchObject({
      name: 'Out of scope',
      code: OUTSIDE_THE_SCOPE_OF_VAT_CODE,
    });
    expect(
      rates().filter((r) => r.code === OUTSIDE_THE_SCOPE_OF_VAT_CODE),
    ).toHaveLength(1);
  });

  it('refuses to give another rate a code already in use', async () => {
    const { service, writes } = setup([OUTSIDE, STANDARD]);

    await expect(
      service.editTaxRate(
        2,
        edit(STANDARD, { code: OUTSIDE_THE_SCOPE_OF_VAT_CODE }) as any,
      ),
    ).rejects.toMatchObject({ errorType: ERRORS.TAX_CODE_NOT_UNIQUE });
    expect(writes).toEqual([]);
  });

  it('lets an ordinary rate change to a free code', async () => {
    const { service } = setup([OUTSIDE, STANDARD]);

    const edited = await service.editTaxRate(
      2,
      edit(STANDARD, { code: 'VAT-20' }) as any,
    );

    expect(edited).toMatchObject({ code: 'VAT-20', rate: 20 });
  });

  it('lets a rate be saved with its own code unchanged', async () => {
    const { service, writes } = setup([OUTSIDE, STANDARD]);

    await service.editTaxRate(2, edit(STANDARD, {}) as any);

    expect(writes).toEqual(['patch 2']);
  });
});
