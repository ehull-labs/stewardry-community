import {
  buildMileageExpenseDto,
  calculateMileageAllowance,
} from './MileageAllowance';

describe('calculateMileageAllowance', () => {
  it('pays 45p a mile for a car when nothing has been claimed this tax year', () => {
    const allowance = calculateMileageAllowance({
      vehicleType: 'car_van',
      miles: 100,
      milesAlreadyClaimed: 0,
    });
    expect(allowance.amount).toBe(45);
    expect(allowance.bands).toEqual([{ miles: 100, rate: 0.45, amount: 45 }]);
  });

  it('splits a car journey that crosses the 10,000 mile threshold', () => {
    const allowance = calculateMileageAllowance({
      vehicleType: 'car_van',
      miles: 200,
      milesAlreadyClaimed: 9900,
    });
    expect(allowance.bands).toEqual([
      { miles: 100, rate: 0.45, amount: 45 },
      { miles: 100, rate: 0.25, amount: 25 },
    ]);
    expect(allowance.amount).toBe(70);
  });

  it('pays 25p a mile once the car threshold has already been passed', () => {
    const allowance = calculateMileageAllowance({
      vehicleType: 'car_van',
      miles: 500,
      milesAlreadyClaimed: 12000,
    });
    expect(allowance.bands).toEqual([{ miles: 500, rate: 0.25, amount: 125 }]);
  });

  it('pays motorcycles 24p and bicycles 20p with no threshold', () => {
    expect(
      calculateMileageAllowance({
        vehicleType: 'motorcycle',
        miles: 100,
        milesAlreadyClaimed: 20000,
      }).amount,
    ).toBe(24);
    expect(
      calculateMileageAllowance({
        vehicleType: 'bicycle',
        miles: 100,
        milesAlreadyClaimed: 20000,
      }).amount,
    ).toBe(20);
  });

  it('rounds each band to the penny', () => {
    const allowance = calculateMileageAllowance({
      vehicleType: 'car_van',
      miles: 12.5,
      milesAlreadyClaimed: 0,
    });
    expect(allowance.amount).toBe(5.63);
  });

  it('refuses zero or negative miles', () => {
    expect(() =>
      calculateMileageAllowance({
        vehicleType: 'car_van',
        miles: 0,
        milesAlreadyClaimed: 0,
      }),
    ).toThrow();
  });
});

describe('buildMileageExpenseDto', () => {
  it('posts one expense line per rate band and records the miles on each', () => {
    const dto = buildMileageExpenseDto(
      {
        paymentDate: '2026-11-17',
        vehicleType: 'car_van',
        miles: 200,
        expenseAccountId: 7,
        paymentAccountId: 3,
        publish: true,
      },
      calculateMileageAllowance({
        vehicleType: 'car_van',
        miles: 200,
        milesAlreadyClaimed: 9900,
      }),
    );
    expect(dto.paymentDate).toBe('2026-11-17');
    expect(dto.paymentAccountId).toBe(3);
    expect(dto.publish).toBe(true);
    expect(dto.description).toBe('Mileage: 200 miles by car or van');
    expect(dto.categories).toEqual([
      {
        index: 1,
        expenseAccountId: 7,
        amount: 45,
        description: '100 miles at 45p (car or van)',
        allowanceType: 'car_van',
        quantity: 100,
        unitRate: 0.45,
      },
      {
        index: 2,
        expenseAccountId: 7,
        amount: 25,
        description: '100 miles at 25p (car or van)',
        allowanceType: 'car_van',
        quantity: 100,
        unitRate: 0.25,
      },
    ]);
  });

  it('keeps a description the user wrote', () => {
    const dto = buildMileageExpenseDto(
      {
        paymentDate: '2026-11-17',
        vehicleType: 'bicycle',
        miles: 10,
        expenseAccountId: 7,
        paymentAccountId: 3,
        description: 'Client visit, Leeds',
      },
      calculateMileageAllowance({
        vehicleType: 'bicycle',
        miles: 10,
        milesAlreadyClaimed: 0,
      }),
    );
    expect(dto.description).toBe('Client visit, Leeds');
    expect(dto.publish).toBe(false);
    expect(dto.categories[0].description).toBe('10 miles at 20p (bicycle)');
  });
});
