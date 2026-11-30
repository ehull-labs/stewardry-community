// @ts-nocheck
import { FormGroup, Radio, RadioGroup } from '@blueprintjs/core';
import { useFormikContext } from 'formik';
import React, { useEffect, useRef, useState } from 'react';
import intl from 'react-intl-universal';
import { FFormGroup, FSelect } from '@/components';
import { usesSelfAssessment } from '@/components/Organization/businessType';
import { getFiscalYear } from '@/constants/fiscalYearOptions';
import { useCompanyProfile } from '@/hooks/query/organization';
import {
  daysInFinancialYearStartMonth,
  defaultFinancialYearStart,
  financialYearStartToApply,
} from '@/utils/financial-year';
import { ukFirst } from '@/utils/uk-first';

interface FinancialYearStartFieldsProps {
  /** Match the surrounding form: the preferences page lays labels out inline. */
  inline?: boolean;
  /** Match the surrounding form: the wizards use large inputs. */
  large?: boolean;
  /** Helper text under the start month, as preferences shows it. */
  helperText?: React.ReactNode;
  /** A new organisation: prefill the start from its business type. */
  offerDefaults?: boolean;
  /**
   * Also prefill from the organisation's verified Companies House profile.
   * Only setup verifies the organisation being created; the Create Workspace
   * drawer would read the current organisation's profile instead.
   */
  fromCompanyProfile?: boolean;
}

type Values = {
  location?: string;
  businessType?: string;
  fiscalYear?: string;
  fiscalYearStartDay?: number;
};

const TAX_YEAR_CHOICES = {
  sixth_april: { fiscalYear: 'april', fiscalYearStartDay: 6 },
  first_april: { fiscalYear: 'april', fiscalYearStartDay: 1 },
};

const choiceOf = (values: Values) =>
  Object.keys(TAX_YEAR_CHOICES).find(
    (key) =>
      TAX_YEAR_CHOICES[key].fiscalYear === values.fiscalYear &&
      TAX_YEAR_CHOICES[key].fiscalYearStartDay ===
        Number(values.fiscalYearStartDay),
  ) ?? 'other';

/**
 * When the financial year starts (GLOSSARY.md, "Financial year"): a month
 * and a day of it, so 6 April is possible. A new sole trader or partnership
 * is offered 6 April, in line with the tax year, or 1 April; a company
 * verified with Companies House starts the day after its accounting reference
 * date; anyone else chooses the month. Any business can choose any date.
 */
export function FinancialYearStartFields({
  inline = false,
  large = false,
  helperText,
  offerDefaults = false,
  fromCompanyProfile = false,
}: FinancialYearStartFieldsProps) {
  const { values, setFieldValue } = useFormikContext<Values>();
  const { data: profile } = useCompanyProfile({
    enabled: offerDefaults && fromCompanyProfile,
  });
  const lastApplied = useRef(null);

  const nextDefault = offerDefaults
    ? defaultFinancialYearStart(
        values.businessType,
        fromCompanyProfile ? profile?.effective : null,
      )
    : null;
  const defaultKey = JSON.stringify(nextDefault);

  useEffect(() => {
    if (!offerDefaults) return;
    const next = financialYearStartToApply(
      {
        fiscalYear: values.fiscalYear ?? '',
        fiscalYearStartDay: values.fiscalYearStartDay ?? 1,
      },
      lastApplied.current,
      nextDefault,
    );
    lastApplied.current = nextDefault;
    if (next) {
      setFieldValue('fiscalYear', next.fiscalYear);
      setFieldValue('fiscalYearStartDay', next.fiscalYearStartDay);
    }
    // Only a change of default moves the start, never a change someone made.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerDefaults, defaultKey]);

  const offersTaxYear =
    offerDefaults && usesSelfAssessment(values.businessType);
  const [choice, setChoice] = useState(() => choiceOf(values));
  const shownChoice = choice === 'other' ? 'other' : choiceOf(values);

  const chooseTaxYear = (event: React.FormEvent<HTMLInputElement>) => {
    const key = event.currentTarget.value;
    setChoice(key);
    if (TAX_YEAR_CHOICES[key]) {
      setFieldValue('fiscalYear', TAX_YEAR_CHOICES[key].fiscalYear);
      setFieldValue(
        'fiscalYearStartDay',
        TAX_YEAR_CHOICES[key].fiscalYearStartDay,
      );
    }
  };

  const fromCompaniesHouse =
    offerDefaults &&
    fromCompanyProfile &&
    !usesSelfAssessment(values.businessType) &&
    !!nextDefault &&
    nextDefault.fiscalYear === values.fiscalYear &&
    nextDefault.fiscalYearStartDay === Number(values.fiscalYearStartDay);

  const lastDay = daysInFinancialYearStartMonth(values.fiscalYear);
  const days = Array.from({ length: lastDay }, (_, i) => ({
    key: i + 1,
    name: String(i + 1),
  }));

  // A start day the new month does not have moves to its last day.
  useEffect(() => {
    if (Number(values.fiscalYearStartDay) > lastDay) {
      setFieldValue('fiscalYearStartDay', lastDay);
    }
  }, [lastDay, values.fiscalYearStartDay, setFieldValue]);

  const dateFields = (
    <>
      <FFormGroup
        name={'fiscalYear'}
        label={intl.get('organization.financial_year_start_month')}
        helperText={
          fromCompaniesHouse
            ? intl.get('organization.financial_year_start.companies_house_hint')
            : helperText
        }
        inline={inline}
      >
        <FSelect
          name={'fiscalYear'}
          // April leads: the UK tax year and most UK financial years start then.
          items={ukFirst(getFiscalYear(), (m) => m.key === 'april')}
          valueAccessor={'key'}
          textAccessor={'name'}
          placeholder={intl.get(
            'organization.financial_year_start_month.placeholder',
          )}
          popoverProps={{ minimal: true }}
          buttonProps={{ large }}
        />
      </FFormGroup>

      <FFormGroup
        name={'fiscalYearStartDay'}
        label={intl.get('organization.financial_year_start_day')}
        helperText={intl.get('organization.financial_year_start_day.hint')}
        inline={inline}
      >
        <FSelect
          name={'fiscalYearStartDay'}
          items={days}
          valueAccessor={'key'}
          textAccessor={'name'}
          popoverProps={{ minimal: true }}
          buttonProps={{ large }}
        />
      </FFormGroup>
    </>
  );

  if (!offersTaxYear) return dateFields;

  return (
    <>
      <FormGroup
        label={intl.get('organization.financial_year_start')}
        helperText={intl.get('organization.financial_year_start.april_hint')}
        inline={inline}
      >
        <RadioGroup selectedValue={shownChoice} onChange={chooseTaxYear}>
          <Radio
            label={intl.get('organization.financial_year_start.sixth_april')}
            value="sixth_april"
          />
          <Radio
            label={intl.get('organization.financial_year_start.first_april')}
            value="first_april"
          />
          <Radio
            label={intl.get('organization.financial_year_start.other')}
            value="other"
          />
        </RadioGroup>
      </FormGroup>

      {shownChoice === 'other' && dateFields}
    </>
  );
}
