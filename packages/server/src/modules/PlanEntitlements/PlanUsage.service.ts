import * as moment from 'moment';
import { Knex } from 'knex';
import { Inject, Injectable } from '@nestjs/common';
import { ACCOUNT_TYPE } from '@/constants/accounts';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { TenantUser } from '@/modules/Tenancy/TenancyModels/models/TenantUser.model';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { Bill } from '@/modules/Bills/models/Bill';
import { Account } from '@/modules/Accounts/models/Account.model';
import { Role } from '@/modules/Roles/models/Role.model';
import { Contact } from '@/modules/Contacts/models/Contact';
import { SaleReceipt } from '@/modules/SaleReceipts/models/SaleReceipt';
import { Expense } from '@/modules/Expenses/models/Expense.model';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { PlanEntitlementsService } from './PlanEntitlements.service';

/**
 * The names of the counters, which are also the names of the limits they
 * are measured against.
 */
export const PLAN_USAGE_COUNTERS = {
  Members: 'members',
  InvoicesPerMonth: 'invoices_per_month',
  BillsPerMonth: 'bills_per_month',
  BankAccounts: 'bank_accounts',
} as const;

/** The account types the `bank_accounts` counter looks at. */
export const COUNTED_ACCOUNT_TYPES: string[] = [
  ACCOUNT_TYPE.BANK,
  ACCOUNT_TYPE.CASH,
];

export type PlanUsageCounter =
  (typeof PLAN_USAGE_COUNTERS)[keyof typeof PLAN_USAGE_COUNTERS];

export interface PlanUsage {
  /** Start of the period the monthly counters cover (UTC calendar month). */
  periodStart: string;
  /** End of that period, exclusive. */
  periodEnd: string;
  counters: Record<PlanUsageCounter, number>;
}

/**
 * Counts what the current organisation is using, on demand, from its own
 * database. Nothing is cached or stored: every answer is a fresh count.
 *
 * - `members`: active users who have accepted their invite, except those
 *   whose role the plan record lists as uncounted. Pending invites are not
 *   counted; a limit check at invite time can count them separately.
 * - `invoices_per_month`: sale invoices and sales receipts, and
 *   `bills_per_month`: bills and expenses, created in the current UTC calendar
 *   month, whatever their status.
 * - `bank_accounts`: bank and cash accounts the customer added, not the ones
 *   every organisation is seeded with.
 */
@Injectable()
export class PlanUsageService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly planEntitlements: PlanEntitlementsService,
    @Inject(TenantUser.name)
    private readonly tenantUserModel: TenantModelProxy<typeof TenantUser>,
    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,
    @Inject(Bill.name)
    private readonly billModel: TenantModelProxy<typeof Bill>,
    @Inject(Account.name)
    private readonly accountModel: TenantModelProxy<typeof Account>,
    @Inject(Role.name)
    private readonly roleModel: TenantModelProxy<typeof Role>,
    @Inject(Contact.name)
    private readonly contactModel: TenantModelProxy<typeof Contact>,
    @Inject(SaleReceipt.name)
    private readonly saleReceiptModel: TenantModelProxy<typeof SaleReceipt>,
    @Inject(Expense.name)
    private readonly expenseModel: TenantModelProxy<typeof Expense>,
  ) {}

  /** Every counter, for the current organisation. */
  public async usage(now: Date = new Date()): Promise<PlanUsage> {
    const { start, end } = currentMonth(now);
    const [members, invoices, bills, bankAccounts] = await Promise.all([
      this.count(PLAN_USAGE_COUNTERS.Members, now),
      this.count(PLAN_USAGE_COUNTERS.InvoicesPerMonth, now),
      this.count(PLAN_USAGE_COUNTERS.BillsPerMonth, now),
      this.count(PLAN_USAGE_COUNTERS.BankAccounts, now),
    ]);
    return {
      periodStart: start.toISOString(),
      periodEnd: end.toISOString(),
      counters: {
        members,
        invoices_per_month: invoices,
        bills_per_month: bills,
        bank_accounts: bankAccounts,
      },
    };
  }

  /**
   * One counter, for the current organisation. Pass the transaction a batch is
   * running in, or the count won't see the rows that batch already wrote.
   */
  public async count(
    counter: PlanUsageCounter,
    now: Date = new Date(),
    trx?: Knex.Transaction,
  ): Promise<number> {
    const { start, end } = currentMonth(now);

    switch (counter) {
      case PLAN_USAGE_COUNTERS.Members:
        return this.countMembers();
      case PLAN_USAGE_COUNTERS.InvoicesPerMonth:
        return sumOf([
          countRows(inMonth(this.saleInvoiceModel().query(trx), start, end)),
          countRows(inMonth(this.saleReceiptModel().query(trx), start, end)),
        ]);
      case PLAN_USAGE_COUNTERS.BillsPerMonth:
        return sumOf([
          countRows(inMonth(this.billModel().query(trx), start, end)),
          countRows(inMonth(this.expenseModel().query(trx), start, end)),
        ]);
      case PLAN_USAGE_COUNTERS.BankAccounts:
        return countRows(
          this.accountModel()
            .query(trx)
            .whereIn('accountType', COUNTED_ACCOUNT_TYPES)
            .whereNull('seededAt'),
        );
      default:
        throw new Error(`Unknown usage counter: ${counter}`);
    }
  }

  /** Invites still waiting to be accepted, for a role that counts. */
  public async countPendingMembers(): Promise<number> {
    const invited = await this.tenantUserModel()
      .query()
      .where('active', true)
      .whereNull('inviteAcceptedAt')
      .withGraphFetched('role');

    return this.countedOnly(invited);
  }

  /** Whether members of the given role count towards `members`. */
  public async roleCounts(roleId: number): Promise<boolean> {
    const role = await this.roleModel().query().findById(roleId);
    const { uncountedRoles } = await this.uncountedRoles();

    return !isUncounted(uncountedRoles, roleId, role?.slug);
  }

  /** The currency a customer or vendor deals in, if the contact exists. */
  public async contactCurrency(
    contactId: number,
    trx?: Knex.Transaction,
  ): Promise<string | null> {
    const contact = await this.contactModel().query(trx).findById(contactId);
    return contact?.currencyCode ?? null;
  }

  /** The role of the member with the given user account, if any. */
  public async memberRoleId(systemUserId: number): Promise<number | null> {
    const member = await this.tenantUserModel()
      .query()
      .findOne({ systemUserId });

    return member?.roleId ?? null;
  }

  private async countMembers(): Promise<number> {
    const users = await this.tenantUserModel()
      .query()
      .where('active', true)
      .whereNotNull('inviteAcceptedAt')
      .withGraphFetched('role');

    return this.countedOnly(users);
  }

  private async countedOnly(users: TenantUser[]): Promise<number> {
    const { uncountedRoles } = await this.uncountedRoles();

    return users.filter(
      (user) => !isUncounted(uncountedRoles, user.roleId, user.role?.slug),
    ).length;
  }

  private async uncountedRoles() {
    const tenant = await this.tenancyContext.getTenant();
    return this.planEntitlements.entitlements(tenant.id);
  }
}

const isUncounted = (
  uncountedRoles: Array<number | string>,
  roleId: number,
  slug?: string,
): boolean =>
  uncountedRoles.some(
    (ref) => ref === Number(roleId) || (!!slug && ref === slug),
  );

const currentMonth = (now: Date) => {
  const start = moment.utc(now).startOf('month');
  return { start: start.toDate(), end: start.clone().add(1, 'month').toDate() };
};

const inMonth = (query: any, start: Date, end: Date) =>
  query.where('createdAt', '>=', start).where('createdAt', '<', end);

const sumOf = async (counts: Array<Promise<number>>): Promise<number> =>
  (await Promise.all(counts)).reduce((total, n) => total + n, 0);

const countRows = async (query: any): Promise<number> => {
  const result = await query.count('* as count').first();
  return Number(result?.count ?? 0);
};
