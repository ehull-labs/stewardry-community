import { describe, expect, it } from 'vitest';
import {
  claimMonthOptions,
  transformExpenseToUseOfHomeForm,
  transformUseOfHomeFormToRequest,
} from '../utils';

describe('claimMonthOptions', () => {
  it('lists the current month and the months before it, newest first', () => {
    const options = claimMonthOptions('2026-11-20', 3);
    expect(options.map((o) => o.key)).toEqual([
      '2026-11',
      '2026-10',
      '2026-09',
    ]);
  });

  it('crosses into the previous year', () => {
    expect(claimMonthOptions('2026-02-01', 3).map((o) => o.key)).toEqual([
      '2026-02',
      '2026-01',
      '2025-12',
    ]);
  });

  it('keeps an older claim month being edited in the list', () => {
    const keys = claimMonthOptions('2026-11-20', 2, '2024-03').map(
      (o) => o.key,
    );
    expect(keys).toEqual(['2026-11', '2026-10', '2024-03']);
  });

  it('does not list the edited month twice', () => {
    expect(
      claimMonthOptions('2026-11-20', 2, '2026-10').map((o) => o.key),
    ).toEqual(['2026-11', '2026-10']);
  });
});

describe('transformUseOfHomeFormToRequest', () => {
  it('sends the month, whole hours and the payment details', () => {
    expect(
      transformUseOfHomeFormToRequest({
        month: '2026-11',
        hours: '60',
        paymentAccountId: '3',
        description: '',
        referenceNo: 'HOME-11',
        branchId: '',
        publish: true,
      }),
    ).toEqual({
      month: '2026-11',
      hours: 60,
      paymentAccountId: 3,
      referenceNo: 'HOME-11',
      publish: true,
    });
  });
});

describe('transformExpenseToUseOfHomeForm', () => {
  it('fills the form from a stored claim', () => {
    expect(
      transformExpenseToUseOfHomeForm({
        id: 9,
        useOfHomeMonth: '2026-10',
        useOfHomeHours: 80,
        paymentAccountId: 3,
        description: 'Use of home: 80 hours in October 2026',
        referenceNo: null,
        branchId: 2,
        isPublished: true,
      }),
    ).toEqual({
      month: '2026-10',
      hours: 80,
      paymentAccountId: 3,
      // The description the server wrote is worked out again on save.
      description: '',
      referenceNo: '',
      branchId: 2,
      publish: true,
    });
  });

  it('keeps a description the user wrote', () => {
    expect(
      transformExpenseToUseOfHomeForm({
        useOfHomeMonth: '2026-10',
        useOfHomeHours: 80,
        paymentAccountId: 3,
        description: 'Spare room office',
      }).description,
    ).toBe('Spare room office');
  });
});
