// @ts-nocheck
import { useFormikContext } from 'formik';
import React from 'react';
import intl from 'react-intl-universal';
import {
  asksForCompanyNumber,
  BUSINESS_TYPES,
  legalNameHintKey,
  UNITED_KINGDOM,
} from './businessType';
import { CompanyProfileVerification } from './CompanyProfileVerification';
import { FFormGroup, FInputGroup, FSelect, FSwitch } from '@/components';

const VAT_SCHEMES = ['standard', 'flat_rate', 'cash'];
const VAT_QUARTER_PATTERNS = [
  'jan_apr_jul_oct',
  'feb_may_aug_nov',
  'mar_jun_sep_dec',
  'monthly',
];
const options = (prefix: string, keys: string[]) =>
  keys.map((key) => ({ key, name: intl.get(`${prefix}.${key}`) }));

interface UkBusinessDetailsFieldsProps {
  /** Match the surrounding form: the preferences page lays labels out inline. */
  inline?: boolean;
  /** Match the surrounding form: the wizards use large inputs. */
  large?: boolean;
  /**
   * The legal name field, placed straight after the business type so its hint
   * can follow it. Outside GB it is all this renders. Preferences keeps its
   * name field at the top and leaves this out.
   */
  nameField?: React.ReactNode;
  /**
   * Preferences only: an existing organisation may not have chosen a business
   * type yet, and keeps seeing its company number until it does.
   */
  existingOrganization?: boolean;
  /**
   * Offer the Companies House Verify control under the company number. Off in
   * the Create Workspace drawer: verifying writes the profile of the current
   * organisation, not the workspace being created.
   */
  verifiesCompanyNumber?: boolean;
}

/**
 * A UK business's details, in the order setup asks for them: its business
 * type first, then the fields its type has. Every business can have a trading
 * name and a Unique Taxpayer Reference. Only a limited company or LLP has a
 * Companies House registration number, which it can verify. Every business
 * says whether it is VAT registered; one that is gives its VAT number when
 * HMRC has issued it, the accounting scheme and which months its VAT quarters
 * end in.
 *
 * Rendered only when the organisation's location is the United Kingdom. It
 * reads the location and business type out of Formik itself rather than
 * taking them as props, so the three forms that show it — preferences, the
 * signup wizard and the create-workspace drawer — each need a single line and
 * cannot drift apart in what they show.
 *
 * Hiding is presentation only. Values already stored stay stored if someone
 * moves the organisation elsewhere, because losing a company number as a side
 * effect of correcting a country would be a poor trade.
 */
export function UkBusinessDetailsFields({
  inline = false,
  large = false,
  nameField = null,
  existingOrganization = false,
  verifiesCompanyNumber = true,
}: UkBusinessDetailsFieldsProps) {
  const { values } = useFormikContext<{
    location?: string;
    businessType?: string;
    vatRegistered?: boolean;
  }>();

  if (values?.location !== UNITED_KINGDOM) {
    return <>{nameField}</>;
  }
  const businessType = values.businessType;
  const showsCompanyNumber =
    asksForCompanyNumber(businessType) ||
    (existingOrganization && !businessType);

  return (
    <>
      <FFormGroup
        name={'businessType'}
        label={intl.get('organization.business_type')}
        helperText={
          existingOrganization
            ? intl.get('organization.business_type.change_note')
            : undefined
        }
        inline={inline}
        fastField
      >
        <FSelect
          name={'businessType'}
          items={options('organization.business_type', [...BUSINESS_TYPES])}
          valueAccessor={'key'}
          textAccessor={'name'}
          placeholder={intl.get('organization.business_type.placeholder')}
          popoverProps={{ minimal: true }}
          buttonProps={{ large }}
          fastField
        />
      </FFormGroup>

      {nameField}

      <FFormGroup
        name={'tradingName'}
        label={intl.get('organization.trading_name')}
        helperText={intl.get('organization.trading_name.hint')}
        inline={inline}
        fastField
      >
        <FInputGroup
          name={'tradingName'}
          medium={!large}
          large={large}
          fastField
        />
      </FFormGroup>

      {showsCompanyNumber && (
        <FFormGroup
          name={'companyNumber'}
          label={intl.get('organization.company_number')}
          helperText={intl.get('organization.company_number.hint')}
          inline={inline}
          fastField
        >
          <FInputGroup
            name={'companyNumber'}
            medium={!large}
            large={large}
            fastField
          />

          {/*
          Inside the group, not beside it. On the preferences page the labels
          sit in a fixed left column, so a sibling starts at the far edge and
          the button ends up level with the next field's label instead of
          under the number it verifies.
        */}
          {verifiesCompanyNumber && <CompanyProfileVerification />}
        </FFormGroup>
      )}

      <FFormGroup
        name={'utr'}
        label={intl.get('organization.utr')}
        helperText={intl.get('organization.utr.hint')}
        inline={inline}
        fastField
      >
        <FInputGroup name={'utr'} medium={!large} large={large} fastField />
      </FFormGroup>

      <FFormGroup
        name={'vatRegistered'}
        label={intl.get('organization.vat_registered')}
        helperText={intl.get('organization.vat_registered.hint')}
        inline={inline}
      >
        <FSwitch
          name={'vatRegistered'}
          label={intl.get('organization.vat_registered.switch')}
          large={large}
        />
      </FFormGroup>

      {values.vatRegistered && (
        <VatRegistrationFields inline={inline} large={large} />
      )}
    </>
  );
}

/**
 * The VAT registration of a business that is VAT registered. Every field is
 * optional: the VAT number can follow once HMRC issues it.
 */
function VatRegistrationFields({
  inline,
  large,
}: Pick<UkBusinessDetailsFieldsProps, 'inline' | 'large'>) {
  return (
    <>
      <FFormGroup
        name={'vatNumber'}
        label={intl.get('organization.vat_number')}
        helperText={intl.get('organization.vat_number.hint')}
        inline={inline}
        fastField
      >
        <FInputGroup
          name={'vatNumber'}
          medium={!large}
          large={large}
          fastField
        />
      </FFormGroup>

      <FFormGroup
        name={'vatScheme'}
        label={intl.get('organization.vat_scheme')}
        inline={inline}
        fastField
      >
        <FSelect
          name={'vatScheme'}
          items={options('organization.vat_scheme', VAT_SCHEMES)}
          valueAccessor={'key'}
          textAccessor={'name'}
          placeholder={intl.get('organization.vat_scheme.placeholder')}
          popoverProps={{ minimal: true }}
          fastField
        />
      </FFormGroup>

      <FFormGroup
        name={'vatQuarterPattern'}
        label={intl.get('organization.vat_quarter_pattern')}
        inline={inline}
        fastField
      >
        <FSelect
          name={'vatQuarterPattern'}
          items={options(
            'organization.vat_quarter_pattern',
            VAT_QUARTER_PATTERNS,
          )}
          valueAccessor={'key'}
          textAccessor={'name'}
          placeholder={intl.get('organization.vat_quarter_pattern.placeholder')}
          popoverProps={{ minimal: true }}
          fastField
        />
      </FFormGroup>
    </>
  );
}

interface LegalNameFieldProps {
  /** Match the surrounding form: the wizards use large inputs. */
  large?: boolean;
}

/**
 * The legal name (GLOSSARY.md), with a hint for a GB business once it has
 * chosen its type: a sole trader's or partnership's name as HMRC knows it, or
 * a company's name exactly as Companies House holds it. Not a fast field, so
 * the hint follows the business type.
 */
export function LegalNameField({ large = false }: LegalNameFieldProps) {
  const { values } = useFormikContext<{
    location?: string;
    businessType?: string;
  }>();
  const hintKey = legalNameHintKey(values?.location, values?.businessType);

  return (
    <FFormGroup
      name={'name'}
      label={intl.get('legal_organization_name')}
      helperText={hintKey ? intl.get(hintKey) : undefined}
    >
      <FInputGroup name={'name'} medium={!large} large={large} />
    </FFormGroup>
  );
}
