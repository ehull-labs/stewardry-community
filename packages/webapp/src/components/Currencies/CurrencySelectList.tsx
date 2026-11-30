// @ts-nocheck
import React from 'react';
import { FSelect } from '../Forms';
import { FormattedMessage as T } from '@/components';
import { UK_CURRENCY_CODE, ukFirst } from '@/utils/uk-first';

/**
 * Currency select field.
 * @returns {React.ReactNode}
 */
export function CurrencySelectList({
  // #ownProps
  items,
  name,
  placeholder = <T id={'select_currency_code'} />,
  ...props
}) {
  return (
    <FSelect
      name={name}
      items={ukFirst(items ?? [], (c) => c.currencyCode === UK_CURRENCY_CODE)}
      textAccessor={'currencyCode'}
      valueAccessor={'currencyCode'}
      placeholder={placeholder}
      popoverProps={{ minimal: true, usePortal: true, inline: false }}
      {...props}
    />
  );
}
