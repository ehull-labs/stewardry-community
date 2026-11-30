import intl from 'react-intl-universal';
import * as Yup from 'yup';
import { isUtrForUpdate } from '@/components/Organization/businessType';

/**
 * The Preferences - General form schema.
 * @param {string} storedUtr - The organisation's UTR when the form opened: it
 *   is checked only once it is changed, as the server does.
 */
export const createPreferencesGeneralSchema = (storedUtr?: string | null) =>
  Yup.object().shape({
    name: Yup.string().required().label(intl.get('organization_name_')),
    taxNumber: Yup.string()
      .nullable()
      .label(intl.get('organization_tax_number_')),
    industry: Yup.string().nullable().label(intl.get('organization_industry_')),
    location: Yup.string().nullable().label(intl.get('location')),
    baseCurrency: Yup.string().required().label(intl.get('base_currency_')),
    fiscalYear: Yup.string().required().label(intl.get('fiscal_year_')),
    fiscalYearStartDay: Yup.number()
      .required()
      .min(1)
      .max(31)
      .label(intl.get('organization.financial_year_start_day')),
    language: Yup.string().required().label(intl.get('language')),
    timezone: Yup.string().required().label(intl.get('time_zone_')),
    dateFormat: Yup.string().required().label(intl.get('date_format_')),
    replyToEmail: Yup.string()
      .nullable()
      .trim()
      .email(intl.get('organization.reply_to_email.invalid'))
      .label(intl.get('organization.reply_to_email')),
    tradingName: Yup.string()
      .nullable()
      .max(255)
      .label(intl.get('organization.trading_name')),
    // Checked as the server stores it: spaces dropped, and only once changed.
    utr: Yup.string()
      .nullable()
      .test('utr', intl.get('organization.utr.invalid'), (value) =>
        isUtrForUpdate(value, storedUtr),
      )
      .label(intl.get('organization.utr')),
    // Checked as the server stores it: spaces dropped, uppercased.
    vatNumber: Yup.string()
      .nullable()
      .test(
        'gb-vat-number',
        intl.get('organization.vat_number.invalid'),
        (value) =>
          !value ||
          /^(GB)?\d{9}(\d{3})?$|^GB(GD|HA)\d{3}$/.test(
            value.replace(/\s+/g, '').toUpperCase(),
          ),
      )
      .label(intl.get('organization.vat_number')),
  });
