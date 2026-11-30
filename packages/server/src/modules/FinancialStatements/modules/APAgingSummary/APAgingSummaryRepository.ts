import { Inject, Injectable, Scope } from '@nestjs/common';
import { isEmpty, groupBy } from 'lodash';
import { ModelObject } from 'objection';
import { Bill } from '@/modules/Bills/models/Bill';
import { Vendor } from '@/modules/Vendors/models/Vendor';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { BillPaymentEntry } from '@/modules/BillPayments/models/BillPaymentEntry';
import { VendorCreditAppliedBill } from '@/modules/VendorCreditsApplyBills/models/VendorCreditAppliedBill';
import { APAgingSummaryQueryDto } from './APAgingSummaryQuery.dto';
import {
  balancesAsOf,
  SettledAsOf,
  toAmountMap,
} from '../AgingSummary/BalancesAsOf';

@Injectable({ scope: Scope.REQUEST })
export class APAgingSummaryRepository {
  @Inject(Vendor.name)
  private readonly vendorModel: TenantModelProxy<typeof Vendor>;

  @Inject(Bill.name)
  private readonly billModel: TenantModelProxy<typeof Bill>;

  @Inject(BillPaymentEntry.name)
  private readonly billPaymentEntryModel: TenantModelProxy<
    typeof BillPaymentEntry
  >;

  @Inject(VendorCreditAppliedBill.name)
  private readonly vendorCreditAppliedBillModel: TenantModelProxy<
    typeof VendorCreditAppliedBill
  >;

  @Inject(TenancyContext)
  private readonly tenancyContext: TenancyContext;

  /**
   * A/P aging filter.
   * @param {APAgingSummaryQueryDto} filter
   */
  filter: APAgingSummaryQueryDto;

  /**
   * Due bills.
   * @param {Bill[]} dueBills
   */
  dueBills: Bill[];

  /**
   * Due bills by vendor id.
   * @param {Record<string, Bill[]>} dueBillsByVendorId
   */
  dueBillsByVendorId: Record<string, Bill[]>;

  /**
   * Overdue bills.
   * @param {Bill[]} overdueBills - overdue bills.
   */
  overdueBills: ModelObject<Bill>[];

  /**
   * Overdue bills by vendor id.
   * @param {Record<string, Bill[]>} overdueBillsByVendorId - Overdue bills by vendor id.
   */
  overdueBillsByVendorId: Record<string, Array<ModelObject<Bill>>>;

  /**
   * Vendors.
   * @param {Vendor[]} vendors
   */
  vendors: Vendor[];

  /**
   * Base currency.
   * @param {string} baseCurrency
   */
  baseCurrency: string;

  /**
   * Set the filter.
   * @param {APAgingSummaryQueryDto} filter
   */
  setFilter(filter: APAgingSummaryQueryDto) {
    this.filter = filter;
  }

  /**
   * Load the data.
   */
  async load() {
    await this.asyncBaseCurrency();
    await this.asyncVendors();

    const settled = await this.settledAsOf();

    await this.asyncDueBills(settled);
    await this.asyncOverdueBills(settled);
  }

  /**
   * Payments and vendor credits applied to each bill on or before the
   * report date.
   */
  async settledAsOf(): Promise<SettledAsOf> {
    const asDate = this.filter.asDate;

    const payments = await this.billPaymentEntryModel()
      .query()
      .join(
        'bills_payments',
        'bills_payments.id',
        'bills_payments_entries.bill_payment_id',
      )
      .where('bills_payments.payment_date', '<=', asDate)
      .groupBy('bills_payments_entries.bill_id')
      .select('bills_payments_entries.bill_id as id')
      .sum('bills_payments_entries.payment_amount as amount');

    const credits = await this.vendorCreditAppliedBillModel()
      .query()
      .where('date', '<=', asDate)
      .groupBy('bill_id')
      .select('bill_id as id')
      .sum('amount as amount');

    return {
      payments: toAmountMap(payments),
      credits: toAmountMap(credits),
    };
  }

  /**
   * Retrieve the base currency.
   * @returns {Promise<string>}
   */
  async asyncBaseCurrency() {
    const metadata = await this.tenancyContext.getTenantMetadata();

    this.baseCurrency = metadata.baseCurrency;
  }

  /**
   * Retrieve all vendors from the storage.
   */
  async asyncVendors() {
    // Retrieve all vendors from the storage.
    const vendors =
      this.filter.vendorsIds.length > 0
        ? await this.vendorModel().query().whereIn('id', this.filter.vendorsIds)
        : await this.vendorModel().query();

    this.vendors = vendors;
  }

  /**
   * Retrieve all overdue bills from the storage.
   */
  async asyncOverdueBills(settled: SettledAsOf) {
    const commonQuery = (query) => {
      if (!isEmpty(this.filter.branchesIds)) {
        query.modify('filterByBranches', this.filter.branchesIds);
      }
    };
    const overdueBills = await this.billModel()
      .query()
      .modify('overdueBillsFromDate', this.filter.asDate)
      .onBuild(commonQuery)
      .then((bills) => balancesAsOf(bills, settled, this.filter.asDate));

    this.overdueBills = overdueBills;
    this.overdueBillsByVendorId = groupBy(overdueBills, 'vendorId');
  }

  /**
   * Retrieve all due bills from the storage.
   */
  async asyncDueBills(settled: SettledAsOf) {
    const commonQuery = (query) => {
      if (!isEmpty(this.filter.branchesIds)) {
        query.modify('filterByBranches', this.filter.branchesIds);
      }
    };
    // Retrieve all due vendors bills.
    const dueBills = await this.billModel()
      .query()
      .modify('dueBillsFromDate', this.filter.asDate)
      .onBuild(commonQuery)
      .then((bills) => balancesAsOf(bills, settled, this.filter.asDate));

    this.dueBills = dueBills;
    this.dueBillsByVendorId = groupBy(dueBills, 'vendorId');
  }
}
