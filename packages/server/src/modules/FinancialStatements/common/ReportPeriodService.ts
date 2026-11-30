import { Injectable } from '@nestjs/common';
import * as moment from 'moment-timezone';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import {
  DateRange,
  financialYearToDate,
} from '@/modules/Organization/FinancialYearStart';

/**
 * Decides the period a report covers when it is not asked for one: this
 * financial year so far, from the organisation's financial year start to
 * today. Kept apart from `AccountingBasisService` on purpose: the period is
 * the reader's, the basis the organisation's.
 */
@Injectable()
export class ReportPeriodService {
  constructor(private readonly tenancyContext: TenancyContext) {}

  /**
   * This financial year so far.
   * @returns {Promise<DateRange>}
   */
  public async defaultPeriod(): Promise<DateRange> {
    const metadata = await this.tenancyContext.getTenantMetadata();

    return financialYearToDate(metadata, this.today());
  }

  /**
   * Today's calendar date, the end of any period "so far": in the given
   * time zone (the organisation's), or the server's when none is given.
   * @param {string} [timezone] - An IANA time zone, e.g. `Europe/London`.
   * @returns {string} `YYYY-MM-DD`
   */
  public today(timezone?: string | null): string {
    const now =
      timezone && moment.tz.zone(timezone) ? moment.tz(timezone) : moment();
    return now.format('YYYY-MM-DD');
  }
}
