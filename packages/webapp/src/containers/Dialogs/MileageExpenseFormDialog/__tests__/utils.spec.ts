import { describe, expect, it } from 'vitest';
import {
  defaultMileageExpense,
  transformExpenseToMileageForm,
  transformMileageFormToRequest,
} from '../utils';

describe('transformMileageFormToRequest', () => {
  it('sends numbers for the ids and miles and drops blank optional fields', () => {
    expect(
      transformMileageFormToRequest({
        ...defaultMileageExpense,
        paymentDate: '2026-11-17',
        vehicleType: 'car_van',
        miles: '120',
        expenseAccountId: '7',
        paymentAccountId: '3',
        description: '',
        referenceNo: '',
        branchId: '',
        publish: true,
      }),
    ).toEqual({
      paymentDate: '2026-11-17',
      vehicleType: 'car_van',
      miles: 120,
      expenseAccountId: 7,
      paymentAccountId: 3,
      publish: true,
    });
  });

  it('keeps a description, reference and branch when given', () => {
    expect(
      transformMileageFormToRequest({
        ...defaultMileageExpense,
        paymentDate: '2026-11-17',
        vehicleType: 'bicycle',
        miles: 12.5,
        expenseAccountId: 7,
        paymentAccountId: 3,
        description: 'Client visit, Leeds',
        referenceNo: 'TRIP-1',
        branchId: 2,
        publish: false,
      }),
    ).toEqual({
      paymentDate: '2026-11-17',
      vehicleType: 'bicycle',
      miles: 12.5,
      expenseAccountId: 7,
      paymentAccountId: 3,
      description: 'Client visit, Leeds',
      referenceNo: 'TRIP-1',
      branchId: 2,
      publish: false,
    });
  });
});

describe('transformExpenseToMileageForm', () => {
  it('fills the form from a stored claim, adding up the miles across its rate bands', () => {
    expect(
      transformExpenseToMileageForm({
        id: 4,
        paymentDate: '2026-11-17 00:00:00',
        paymentAccountId: 3,
        description: 'Client visit, Leeds',
        referenceNo: 'TRIP-1',
        branchId: 2,
        isPublished: false,
        categories: [
          {
            expenseAccountId: 7,
            allowanceType: 'car_van',
            quantity: 100,
            unitRate: 0.45,
          },
          {
            expenseAccountId: 7,
            allowanceType: 'car_van',
            quantity: 50.5,
            unitRate: 0.25,
          },
        ],
      }),
    ).toEqual({
      paymentDate: '2026-11-17',
      vehicleType: 'car_van',
      miles: 150.5,
      expenseAccountId: 7,
      paymentAccountId: 3,
      description: 'Client visit, Leeds',
      referenceNo: 'TRIP-1',
      branchId: 2,
      publish: false,
    });
  });

  it('drops the description the server wrote, so it is worked out again', () => {
    const form = transformExpenseToMileageForm({
      paymentDate: '2026-11-17',
      paymentAccountId: 3,
      description: 'Mileage: 100 miles by car or van',
      categories: [
        { expenseAccountId: 7, allowanceType: 'car_van', quantity: 100 },
      ],
    });
    expect(form.description).toBe('');
    expect(form.referenceNo).toBe('');
    expect(form.branchId).toBe('');
  });
});
