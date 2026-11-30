import intl from 'react-intl-universal';
import * as Yup from 'yup';
import { isUtr, UNITED_KINGDOM } from '@/components/Organization/businessType';

/** Values for setup organization / create workspace forms (matches Yup schema fields). */
export interface SetupOrganizationFormValues {
  name: string;
  location: string;
  baseCurrency: string;
  language: string;
  fiscalYear: string;
  /** Day of the `fiscalYear` month the financial year starts on. */
  fiscalYearStartDay: number;
  timezone: string;
  /** GB only, and required there; `''` until chosen. */
  businessType?: string;
  tradingName?: string;
  companyNumber?: string;
  utr?: string;
  /** GB only: whether the business is VAT registered, with or without a number. */
  vatRegistered?: boolean;
}

// Retrieve the setup organization form validation.
export const getSetupOrganizationValidation = () =>
  Yup.object().shape({
    name: Yup.string().required().label(intl.get('organization_name_')),
    location: Yup.string()
      .required()
      .label(intl.get('setup.organization.location')),
    baseCurrency: Yup.string().required().label(intl.get('base_currency_')),
    language: Yup.string().required().label(intl.get('language')),
    fiscalYear: Yup.string().required().label(intl.get('fiscal_year_')),
    fiscalYearStartDay: Yup.number()
      .required()
      .min(1)
      .max(31)
      .label(intl.get('organization.financial_year_start_day')),
    timezone: Yup.string().required().label(intl.get('time_zone_')),
    businessType: Yup.string()
      .nullable()
      .when('location', {
        is: UNITED_KINGDOM,
        then: Yup.string().required(),
      })
      .label(intl.get('organization.business_type')),
    tradingName: Yup.string()
      .nullable()
      .max(255)
      .label(intl.get('organization.trading_name')),
    vatRegistered: Yup.boolean().label(intl.get('organization.vat_registered')),
    utr: Yup.string()
      .nullable()
      .test('utr', intl.get('organization.utr.invalid'), isUtr)
      .label(intl.get('organization.utr')),
  });
