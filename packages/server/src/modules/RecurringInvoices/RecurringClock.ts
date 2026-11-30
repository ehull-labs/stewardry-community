import { Injectable } from '@nestjs/common';
import * as moment from 'moment-timezone';

/** The organisation's local date and hour. */
export interface LocalTime {
  today: string;
  hour: number;
}

/**
 * Tells the time in an organisation's time zone. One provider so a spec can
 * set the clock; nothing else in recurring invoices reads the time.
 */
@Injectable()
export class RecurringClock {
  public now(): Date {
    return new Date();
  }

  public localTime(timezone?: string | null): LocalTime {
    const zone =
      timezone && moment.tz.zone(timezone) ? timezone : 'Europe/London';
    const local = moment.tz(this.now(), zone);
    return { today: local.format('YYYY-MM-DD'), hour: local.hour() };
  }
}
