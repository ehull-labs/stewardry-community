import currencies from 'js-money/lib/currency';
import { sortBy } from 'lodash';
import intl from 'react-intl-universal';
import { UK_CURRENCY_CODE, ukFirst } from '@/utils/uk-first';

export interface CurrencyOption {
  name: string;
  code: string;
}

export const getCurrencies = (): CurrencyOption[] => [
  { name: intl.get('us_dollar'), code: 'USD' },
  { name: intl.get('euro'), code: 'EUR' },
  { name: intl.get('libyan_diner'), code: 'LYD' },
];

export const getAllCurrenciesOptions = (): Array<{
  key: string;
  name: string;
}> => {
  const codes = Object.keys(currencies);
  const sortedCodes = ukFirst(
    sortBy(codes),
    (code) => code === UK_CURRENCY_CODE,
  );

  return sortedCodes.map((code) => {
    const currency = currencies[code];

    return {
      key: code,
      name: `${code} - ${currency.name}`,
    };
  });
};
