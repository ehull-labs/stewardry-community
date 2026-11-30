import { describe, expect, it } from 'vitest';
import {
  addPeriod,
  contentFromInvoice,
  describeEnd,
  describeSchedule,
  dueDaysBetween,
  frequencyToSchedule,
  scheduleOfProfile,
  scheduleToFrequency,
  suggestedStartDate,
} from '../schedule';

describe('recurring invoice schedule helpers', () => {
  it('maps the frequency choices to a unit and interval and back', () => {
    const custom = { unit: 'week' as const, interval: 2 };
    expect(frequencyToSchedule('quarterly', custom)).toEqual({
      unit: 'month',
      interval: 3,
    });
    expect(frequencyToSchedule('custom', custom)).toEqual(custom);
    expect(scheduleToFrequency('month', 3)).toBe('quarterly');
    expect(scheduleToFrequency('year', 1)).toBe('yearly');
    expect(scheduleToFrequency('week', 2)).toBe('custom');
  });

  it('describes a schedule and its end', () => {
    expect(describeSchedule('month', 1)).toBe('Every month');
    expect(describeSchedule('month', 3)).toBe('Every 3 months (quarterly)');
    expect(describeSchedule('week', 2)).toBe('Every 2 weeks');
    expect(describeEnd(null, 12)).toBe('After 12 invoices');
    expect(describeEnd(null, 1)).toBe('After 1 invoice');
    expect(describeEnd('2027-11-30', 4)).toBe('Until 2027-11-30');
    expect(describeEnd(null, null)).toBe('No end date');
  });

  it('adds a period, keeping month ends at the last day', () => {
    expect(addPeriod('2027-01-31', 'month', 1)).toBe('2027-02-28');
    expect(addPeriod('2028-01-31', 'month', 1)).toBe('2028-02-29');
    expect(addPeriod('2027-11-30', 'month', 3)).toBe('2028-02-29');
    expect(addPeriod('2027-12-29', 'week', 1)).toBe('2028-01-05');
    expect(addPeriod('2028-02-29', 'year', 1)).toBe('2029-02-28');
  });

  it('suggests one period after the invoice date, never before today', () => {
    expect(suggestedStartDate('2027-03-15', 'month', 1, '2027-03-20')).toBe(
      '2027-04-15',
    );
    expect(suggestedStartDate('2026-01-15', 'month', 1, '2027-03-20')).toBe(
      '2027-03-20',
    );
    expect(suggestedStartDate(null, 'month', 1, '2027-03-20')).toBe(
      '2027-03-20',
    );
  });

  it('works out due days from an invoice’s dates', () => {
    expect(dueDaysBetween('2027-03-01', '2027-03-31')).toBe(30);
    expect(dueDaysBetween('2027-03-01', '2027-03-01')).toBe(0);
    expect(dueDaysBetween('2027-03-10', '2027-03-01')).toBe(0);
    expect(dueDaysBetween(null, '2027-03-01')).toBe(0);
  });

  it('copies an invoice form into recurring content, dropping empty lines', () => {
    const content = contentFromInvoice({
      customerId: '7',
      branchId: '',
      referenceNo: '',
      invoiceMessage: 'Thanks',
      isInclusiveTax: false,
      discount: '10',
      discountType: 'percentage',
      adjustment: '',
      entries: [
        {
          itemId: '3',
          quantity: '2',
          rate: '125.50',
          description: 'Retainer',
          discount: '',
          discountType: 'amount',
          taxRateId: '',
        },
        { itemId: '', quantity: '', rate: '' },
      ],
    });
    expect(content).toEqual({
      customerId: 7,
      entries: [
        {
          index: 1,
          itemId: 3,
          quantity: 2,
          rate: 125.5,
          description: 'Retainer',
          discount: undefined,
          discountType: 'amount',
          taxRateId: undefined,
          warehouseId: undefined,
          projectId: undefined,
        },
      ],
      branchId: undefined,
      warehouseId: undefined,
      projectId: undefined,
      pdfTemplateId: undefined,
      referenceNo: undefined,
      invoiceMessage: 'Thanks',
      termsConditions: undefined,
      isInclusiveTax: false,
      discount: 10,
      discountType: 'percentage',
      adjustment: undefined,
    });
  });

  it('keeps a saved schedule as it is when only the lines change', () => {
    const profile = {
      unit: 'month',
      interval: 3,
      startDate: '2027-01-31',
      endDate: null,
      invoicesLimit: 8,
      action: 'post',
      dueDays: 30,
      customerId: 7,
      entries: [],
    } as unknown as Parameters<typeof scheduleOfProfile>[0];
    expect(scheduleOfProfile(profile)).toEqual({
      unit: 'month',
      interval: 3,
      startDate: '2027-01-31',
      endDate: null,
      invoicesLimit: 8,
      action: 'post',
      dueDays: 30,
    });
  });
});
