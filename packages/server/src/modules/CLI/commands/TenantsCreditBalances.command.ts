import { Command, Option } from 'nest-commander';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BaseCommand } from './BaseCommand';
import {
  BalanceReport,
  BillBalance,
  Change,
  VendorCreditBalance,
  readBalances,
} from '../VendorCreditBalances';

interface CreditBalancesOptions {
  org?: string;
}

const arrow = ({ old, new: value }: Change) => `${old} -> ${value}`;

const describeCredit = (credit: VendorCreditBalance) =>
  `  vendor credit ${credit.number} (id ${credit.id}): ` +
  `refunded ${arrow(credit.refunded)}, applied ${arrow(credit.applied)}, ` +
  `creditable ${credit.creditable}, over-used ${credit.overUsed}`;

const describeBill = (bill: BillBalance) =>
  `  bill ${bill.number} (id ${bill.id}): ` +
  `credited ${arrow(bill.credited)}, paid ${bill.paid}, ` +
  `total ${bill.total}, over-used ${bill.overUsed}`;

/**
 * Shows what the credit balance recompute does to each document. Run it before
 * the tenant migration `add_tax_to_credits_and_receipts`, which overwrites the
 * old values. Only ever reads.
 */
@Injectable()
@Command({
  name: 'tenants:credit-balances',
  description:
    'List vendor credits and bills the credit balance recompute changes, and any spent past their total. Dry run: changes nothing.',
})
export class TenantsCreditBalancesCommand extends BaseCommand {
  constructor(configService: ConfigService) {
    super(configService);
  }

  @Option({
    flags: '-o, --org <organizationId>',
    description: 'One organisation. Without it, every built one.',
  })
  parseOrg(value: string): string {
    return value.trim();
  }

  async run(_: string[], options: CreditBalancesOptions): Promise<void> {
    const system = this.initSystemKnex();
    try {
      const tenants = await (options.org
        ? system('tenants').where('organizationId', options.org)
        : this.getAllInitializedTenants(system));

      if (options.org && tenants.length === 0) {
        throw new Error(`Organisation ${options.org} was not found.`);
      }
      await system.destroy();

      const reports: BalanceReport[] = [];
      const unread: string[] = [];

      for (const { organizationId } of tenants) {
        const tenantKnex = this.initTenantKnex(organizationId);
        try {
          const report = await readBalances(tenantKnex);
          reports.push(report);

          if (report.vendorCredits.length + report.bills.length > 0) {
            this.log(organizationId);
            report.vendorCredits.forEach((c) => this.log(describeCredit(c)));
            report.bills.forEach((b) => this.log(describeBill(b)));
          }
        } catch (error) {
          unread.push(`${organizationId}: ${error.message}`);
        } finally {
          await tenantKnex.destroy();
        }
      }
      unread.forEach((line) => this.log(`NOT READ ${line}`));

      if (options.org && unread.length > 0) {
        throw new Error(`Could not read ${options.org}.`);
      }
      this.success(summarize(reports, unread.length));
    } catch (error) {
      await system.destroy().catch(() => undefined);
      this.exit(error);
    }
  }
}

const summarize = (reports: BalanceReport[], unread: number) => {
  const credits = reports.flatMap((report) => report.vendorCredits);
  const bills = reports.flatMap((report) => report.bills);
  const moved = ({ old, new: value }: Change) => old !== value;
  const changing =
    credits.filter((c) => moved(c.refunded) || moved(c.applied)).length +
    bills.filter((b) => moved(b.credited)).length;
  const overUsed = [...credits, ...bills].filter((d) => d.overUsed > 0);
  const amount = overUsed.reduce((total, d) => total + d.overUsed, 0);

  return (
    `${reports.length} organisation(s) read, ${unread} not read. ` +
    `${changing} document(s) would change, ${overUsed.length} over-used by ` +
    `${Number(amount.toFixed(3))} in all. Nothing changed.`
  );
};
