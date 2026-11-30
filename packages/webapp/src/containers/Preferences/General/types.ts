import type { UpdateOrganizationBody } from '@bigcapital/sdk-ts';

export interface GeneralFormAddress {
  address1?: string;
  address2?: string;
  city?: string;
  postalCode?: string;
  stateProvince?: string;
  phone?: string;
}

/**
 * General preferences form values.
 *
 * Keys are camelCase to match the organization metadata API
 * (`GET/PUT /api/organization`), so values hydrate and persist as-is.
 */
export interface GeneralFormValues {
  name: string;
  industry?: string;
  location?: string;
  baseCurrency: string;
  language: string;
  fiscalYear: string;
  /** Day of the `fiscalYear` month the financial year starts on. */
  fiscalYearStartDay: number;
  dateFormat: string;
  timezone: string;
  taxNumber?: string;
  /** GB only; `''` while not chosen, sent as `null`. */
  businessType?: NonNullable<UpdateOrganizationBody['businessType']> | '';
  tradingName?: string;
  companyNumber?: string;
  utr?: string;
  /** GB only: whether the business is VAT registered, with or without a number. */
  vatRegistered?: boolean;
  vatNumber?: string;
  /** Where client replies to business emails go; `''` → the sending user. */
  replyToEmail?: string;
  /** `''` while nothing is chosen; sent as `null`, which the API reads as "not set". */
  vatScheme?: NonNullable<UpdateOrganizationBody['vatScheme']> | '';
  vatQuarterPattern?:
    | NonNullable<UpdateOrganizationBody['vatQuarterPattern']>
    | '';
  address: GeneralFormAddress;
}
