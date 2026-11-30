import { Inject, Injectable } from '@nestjs/common';
import { SETTINGS_PROVIDER } from '@/modules/Settings/Settings.types';
import { SettingsStore } from '@/modules/Settings/SettingsStore';
import {
  AccountingBasis,
  parseAccountingBasis,
} from '@/common/types/AccountingBasis';

/**
 * Decides which basis a report reads: the one the report asked for, else the
 * organisation's `accounting_basis` setting, else accrual. Kept apart from the
 * report date defaults on purpose: the basis is the organisation's choice, the
 * period is the reader's.
 */
@Injectable()
export class AccountingBasisService {
  constructor(
    @Inject(SETTINGS_PROVIDER)
    private readonly settingsStore: () => SettingsStore,
  ) {}

  /**
   * The organisation's accounting basis.
   * @returns {Promise<AccountingBasis>}
   */
  public async getOrganizationBasis(): Promise<AccountingBasis> {
    const store = await this.settingsStore();
    const basis = store.get({
      group: 'organization',
      key: 'accounting_basis',
    });
    return parseAccountingBasis(basis) ?? AccountingBasis.Accrual;
  }

  /**
   * The basis a report reads.
   * @param {unknown} basis - The basis the report query asked for, if any.
   * @returns {Promise<AccountingBasis>}
   */
  public async resolve(basis?: unknown): Promise<AccountingBasis> {
    return parseAccountingBasis(basis) ?? this.getOrganizationBasis();
  }
}
