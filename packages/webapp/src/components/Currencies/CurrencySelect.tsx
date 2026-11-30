// @ts-nocheck
import React from 'react';
import intl from 'react-intl-universal';
import { FSelect } from '../Forms';
import { UK_CURRENCY_CODE, ukFirst } from '@/utils/uk-first';

/**
 *
 * @param {*} query
 * @param {*} currency
 * @param {*} _index
 * @param {*} exactMatch
 * @returns
 */
const currencyItemPredicate = (query, currency, _index, exactMatch) => {
  const normalizedTitle = currency.currencyCode.toLowerCase();
  const normalizedQuery = query.toLowerCase();

  if (exactMatch) {
    return normalizedTitle === normalizedQuery;
  } else {
    return (
      `${currency.currencyCode}. ${normalizedTitle}`.indexOf(normalizedQuery) >=
      0
    );
  }
};

/**
 *
 * @param {*} currencies
 * @returns
 */
export function CurrencySelect({ currencies, ...rest }) {
  return (
    <FSelect
      itemPredicate={currencyItemPredicate}
      valueAccessor={'currencyCode'}
      textAccessor={'currencyName'}
      labelAccessor={'currencyCode'}
      {...rest}
      items={ukFirst(
        currencies ?? [],
        (c) => c.currencyCode === UK_CURRENCY_CODE,
      )}
      placeholder={intl.get('select_currency_code')}
    />
  );
}
