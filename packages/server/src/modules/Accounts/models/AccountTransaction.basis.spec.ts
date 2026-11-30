import Knex from 'knex';
import { AccountTransaction } from './AccountTransaction.model';

describe('AccountTransaction filterByBasis', () => {
  const knex = Knex({ client: 'mysql2' });
  const sql = (basis: any) =>
    AccountTransaction.query(knex as any)
      .modify('filterByBasis', basis)
      .toKnexQuery()
      .toString();

  afterAll(() => knex.destroy());

  it('reads the rows of the basis and the rows on both', () => {
    expect(sql('cash')).toContain(
      "(`accounts_transactions`.`basis` = 'cash' or `accounts_transactions`.`basis` is null)",
    );
    expect(sql('accrual')).toContain(
      "(`accounts_transactions`.`basis` = 'accrual' or `accounts_transactions`.`basis` is null)",
    );
  });

  it('reads accrual when no basis is given', () => {
    expect(sql(undefined)).toContain(
      "`accounts_transactions`.`basis` = 'accrual'",
    );
  });
});
