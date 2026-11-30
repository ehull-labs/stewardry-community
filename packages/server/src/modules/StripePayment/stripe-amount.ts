const ZERO_DECIMAL_CURRENCIES = new Set([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'JPY',
  'KMF',
  'KRW',
  'MGA',
  'PYG',
  'RWF',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);

const THREE_DECIMAL_CURRENCIES = new Set(['BHD', 'JOD', 'KWD', 'OMR', 'TND']);

function currencyDetails(currencyCode: string) {
  const currency = currencyCode?.toUpperCase();
  if (!currency || !/^[A-Z]{3}$/.test(currency)) {
    throw new Error('The payment currency is invalid.');
  }

  const digits = ZERO_DECIMAL_CURRENCIES.has(currency)
    ? 0
    : THREE_DECIMAL_CURRENCIES.has(currency)
      ? 3
      : 2;
  // Stripe represents ISK and UGX with two decimal places, but only accepts
  // amounts ending in 00. Three-decimal currencies must end in zero.
  const increment = ['ISK', 'UGX'].includes(currency)
    ? 100
    : digits === 3
      ? 10
      : 1;

  return { currency, digits, increment };
}

/** Converts an application money value into Stripe's smallest charge unit. */
export function toStripeMinorAmount(amount: number, currencyCode: string) {
  const { digits, increment } = currencyDetails(currencyCode);
  const scaledAmount = amount * 10 ** digits;
  const minorAmount = Math.round(scaledAmount);

  if (
    !Number.isFinite(amount) ||
    !Number.isSafeInteger(minorAmount) ||
    minorAmount <= 0 ||
    Math.abs(scaledAmount - minorAmount) > 0.000001 ||
    minorAmount % increment !== 0
  ) {
    throw new Error('The payment amount cannot be represented by Stripe.');
  }

  return minorAmount;
}

/** Converts a Stripe smallest-unit payment back into application currency. */
export function fromStripeMinorAmount(
  minorAmount: number,
  currencyCode: string,
) {
  const { digits, increment } = currencyDetails(currencyCode);
  if (
    !Number.isSafeInteger(minorAmount) ||
    minorAmount <= 0 ||
    minorAmount % increment !== 0
  ) {
    throw new Error('The Stripe payment amount is invalid.');
  }

  return minorAmount / 10 ** digits;
}
