import { getAllCountries } from '@bigcapital/utils';
import intl from 'react-intl-universal';
import { UK_COUNTRY_CODE, ukFirst } from '@/utils/uk-first';

/** Every country, with the United Kingdom first. */
export const getCountryOptions = () =>
  ukFirst(getAllCountries(), (c) => c.countryCode === UK_COUNTRY_CODE);

export const getCountries = (): Array<{ name: string; value: string }> => [
  {
    name: intl.get('libya'),
    value: 'libya',
  },
];
