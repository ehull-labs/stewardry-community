import { AccountingBasis } from '@/common/types/AccountingBasis';
import { AccountingBasisService } from './AccountingBasisService';

const serviceWith = (setting: unknown) =>
  new AccountingBasisService(
    () =>
      ({
        get: ({ group, key }: { group: string; key: string }) =>
          group === 'organization' && key === 'accounting_basis'
            ? setting
            : undefined,
      }) as any,
  );

describe('AccountingBasisService', () => {
  it('opens on the organisation basis when the report asks for none', async () => {
    await expect(serviceWith('cash').resolve(undefined)).resolves.toBe(
      AccountingBasis.Cash,
    );
    await expect(serviceWith('accrual').resolve('')).resolves.toBe(
      AccountingBasis.Accrual,
    );
  });

  it('lets the report switch to the other basis', async () => {
    await expect(serviceWith('cash').resolve('accrual')).resolves.toBe(
      AccountingBasis.Accrual,
    );
    await expect(serviceWith('accrual').resolve('cash')).resolves.toBe(
      AccountingBasis.Cash,
    );
  });

  it('keeps accrual for an organisation without the setting', async () => {
    await expect(serviceWith(undefined).resolve(undefined)).resolves.toBe(
      AccountingBasis.Accrual,
    );
    await expect(serviceWith('nonsense').resolve('nonsense')).resolves.toBe(
      AccountingBasis.Accrual,
    );
  });
});
