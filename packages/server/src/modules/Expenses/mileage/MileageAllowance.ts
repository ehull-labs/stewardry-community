import type { CreateExpenseDto } from '../dtos/Expense.dto';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ERRORS } from '../constants';

/**
 * HMRC approved mileage allowance payments (AMAP), unchanged since 2011-12.
 * Cars and vans drop to the lower rate once 10,000 business miles have been
 * claimed in a tax year. Motorcycles and bicycles have a single rate.
 */
export const MILEAGE_VEHICLE_TYPES = [
  'car_van',
  'motorcycle',
  'bicycle',
] as const;
export type MileageVehicleType = (typeof MILEAGE_VEHICLE_TYPES)[number];

type RateBand = { upToMiles: number; rate: number };

export const HMRC_MILEAGE_RATES: Record<MileageVehicleType, RateBand[]> = {
  car_van: [
    { upToMiles: 10000, rate: 0.45 },
    { upToMiles: Infinity, rate: 0.25 },
  ],
  motorcycle: [{ upToMiles: Infinity, rate: 0.24 }],
  bicycle: [{ upToMiles: Infinity, rate: 0.2 }],
};

export const MILEAGE_VEHICLE_LABELS: Record<MileageVehicleType, string> = {
  car_van: 'car or van',
  motorcycle: 'motorcycle',
  bicycle: 'bicycle',
};

export interface MileageAllowanceBand {
  miles: number;
  rate: number;
  amount: number;
}

export interface MileageAllowance {
  vehicleType: MileageVehicleType;
  miles: number;
  milesAlreadyClaimed: number;
  bands: MileageAllowanceBand[];
  amount: number;
}

export interface MileageExpenseInput {
  paymentDate: string;
  vehicleType: MileageVehicleType;
  miles: number;
  expenseAccountId: number;
  paymentAccountId: number;
  description?: string;
  referenceNo?: string;
  branchId?: number;
  projectId?: number;
  publish?: boolean;
}

const toPence = (amount: number) => Math.round(amount * 100) / 100;

/**
 * Works out the allowance for a journey, splitting it across the HMRC rate
 * bands where the miles already claimed this tax year make it straddle one.
 */
export const calculateMileageAllowance = ({
  vehicleType,
  miles,
  milesAlreadyClaimed,
}: {
  vehicleType: MileageVehicleType;
  miles: number;
  milesAlreadyClaimed: number;
}): MileageAllowance => {
  if (!(miles > 0)) {
    throw new ServiceError(ERRORS.MILEAGE_MUST_BE_POSITIVE);
  }
  const rateBands = HMRC_MILEAGE_RATES[vehicleType];
  if (!rateBands) {
    throw new ServiceError(ERRORS.MILEAGE_VEHICLE_TYPE_INVALID);
  }
  const bands: MileageAllowanceBand[] = [];
  let position = Math.max(milesAlreadyClaimed || 0, 0);
  let remaining = miles;

  for (const band of rateBands) {
    if (remaining <= 0) break;
    const roomInBand = band.upToMiles - position;
    if (roomInBand <= 0) continue;

    const bandMiles = Math.min(remaining, roomInBand);
    bands.push({
      miles: bandMiles,
      rate: band.rate,
      amount: toPence(bandMiles * band.rate),
    });
    position += bandMiles;
    remaining -= bandMiles;
  }
  const amount = toPence(bands.reduce((sum, b) => sum + b.amount, 0));

  return { vehicleType, miles, milesAlreadyClaimed, bands, amount };
};

const formatMiles = (miles: number) =>
  Number.isInteger(miles) ? String(miles) : miles.toFixed(1);

const formatRate = (rate: number) => `${Math.round(rate * 100)}p`;

/**
 * The expense the allowance posts: one line per rate band, each recording
 * the miles it covers and the rate it was paid at.
 */
export const buildMileageExpenseDto = (
  input: MileageExpenseInput,
  allowance: MileageAllowance,
): CreateExpenseDto => {
  const vehicleLabel = MILEAGE_VEHICLE_LABELS[input.vehicleType];

  const categories = allowance.bands.map((band, i) => ({
    index: i + 1,
    expenseAccountId: input.expenseAccountId,
    amount: band.amount,
    description: `${formatMiles(band.miles)} miles at ${formatRate(band.rate)} (${vehicleLabel})`,
    allowanceType: input.vehicleType,
    quantity: band.miles,
    unitRate: band.rate,
    ...(input.projectId ? { projectId: input.projectId } : {}),
  }));

  return {
    paymentDate: input.paymentDate as unknown as Date,
    paymentAccountId: input.paymentAccountId,
    description:
      input.description ||
      `Mileage: ${formatMiles(input.miles)} miles by ${vehicleLabel}`,
    referenceNo: input.referenceNo,
    branchId: input.branchId,
    publish: Boolean(input.publish),
    categories,
  } as CreateExpenseDto;
};
