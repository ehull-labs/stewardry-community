import { Button, Intent, Classes } from '@blueprintjs/core';
import { x } from '@xstyled/emotion';
import { Form, FormikProps } from 'formik';
import intl from 'react-intl-universal';
import type { SetupOrganizationFormValues } from './SetupOrganization.schema';
import {
  FFormGroup,
  FSelect,
  FTimezoneSelect,
  FormattedMessage as T,
} from '@/components';
import { Col, Row } from '@/components';
import {
  FinancialYearStartFields,
  LegalNameField,
  UkBusinessDetailsFields,
} from '@/components/Organization';
import { getCountryOptions } from '@/constants/countries';
import { getAllCurrenciesOptions } from '@/constants/currencies';
import { getLanguages } from '@/constants/languagesOptions';
import { useIsDarkMode } from '@/hooks/useDarkMode';

const countries = getCountryOptions();

/**
 * Setup organization form.
 */
export function SetupOrganizationForm({
  isSubmitting,
}: FormikProps<SetupOrganizationFormValues>) {
  const Languages = getLanguages();
  const currencies = getAllCurrenciesOptions();
  const isDarkMode = useIsDarkMode();

  return (
    <Form>
      <x.h3
        color={isDarkMode ? 'rgba(255, 255, 255, 0.5)' : '#868f9f'}
        mb="2rem"
        fontWeight={600}
      >
        <T id={'organization_details'} />
      </x.h3>
      {/* ---------- Location ---------- */}
      <FFormGroup
        name={'location'}
        label={intl.get('business_location')}
        fastField={true}
      >
        <FSelect
          name={'location'}
          items={countries}
          valueAccessor={'countryCode'}
          textAccessor={'name'}
          placeholder={<T id={'select_business_location'} />}
          popoverProps={{ minimal: true }}
          buttonProps={{ large: true }}
          fastField
        />
      </FFormGroup>

      {/* ---------- Business type first (GB), then the legal name ---------- */}
      <UkBusinessDetailsFields large nameField={<LegalNameField large />} />

      <Row>
        <Col xs={6}>
          {/* ----------  Base currency ----------  */}
          <FFormGroup
            name={'baseCurrency'}
            label={intl.get('base_currency')}
            fastField={true}
          >
            <FSelect
              name={'baseCurrency'}
              items={currencies}
              popoverProps={{ minimal: true }}
              valueAccessor={'key'}
              textAccessor={'name'}
              placeholder={<T id={'select_base_currency'} />}
              buttonProps={{ large: true }}
              fastField
            />
          </FFormGroup>
        </Col>

        {/* ---------- Language ---------- */}
        <Col xs={6}>
          <FFormGroup name={'language'} label={intl.get('language')} fastField>
            <FSelect
              name={'language'}
              items={Languages}
              valueAccessor={'value'}
              textAccessor={'name'}
              placeholder={<T id={'select_language'} />}
              popoverProps={{ minimal: true }}
              buttonProps={{ large: true }}
              fastField
            />
          </FFormGroup>
        </Col>
      </Row>

      {/* --------- Financial year start ----------- */}
      <FinancialYearStartFields large offerDefaults fromCompanyProfile />

      {/* ----------  Time zone ----------  */}
      <FFormGroup name={'timezone'} label={intl.get('time_zone')}>
        <FTimezoneSelect
          name={'timezone'}
          valueDisplayFormat="composite"
          showLocalTimezone={true}
          placeholder={intl.get('select_time_zone')}
          popoverProps={{ minimal: true }}
          buttonProps={{
            alignText: 'left',
            fill: true,
            large: true,
          }}
        />
      </FFormGroup>

      <x.p
        fontSize={14}
        lineHeight="2.7rem"
        mb={6}
        borderBottom={`1px solid ${isDarkMode ? 'rgba(255, 255, 255, 0.1)' : '#f5f5f5'}`}
        className={Classes.TEXT_MUTED}
      >
        <T id={'setup.organization.note_you_can_change_your_preferences'} />
      </x.p>

      <x.div>
        <Button
          intent={Intent.PRIMARY}
          loading={isSubmitting}
          fill
          large
          type="submit"
        >
          <T id={'save_continue'} />
        </Button>
      </x.div>
    </Form>
  );
}
