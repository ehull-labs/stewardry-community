import { x } from '@xstyled/emotion';
import { Formik, FormikHelpers } from 'formik';
import { getSetupOrganizationValidation } from './SetupOrganization.schema';
import { SetupOrganizationForm } from './SetupOrganizationForm';
import type { SetupOrganizationFormValues } from './SetupOrganization.schema';
import { businessDetailsForBuild } from '@/components/Organization';
import { useOrganizationSetup, useSettingsOrganization } from '@/hooks/query';
import { setCookie, transfromToSnakeCase } from '@/utils';

// Initial values.
const defaultValues: SetupOrganizationFormValues = {
  name: '',
  location: '',
  baseCurrency: '',
  language: 'en',
  fiscalYear: '',
  fiscalYearStartDay: 1,
  timezone: '',
  businessType: '',
  tradingName: '',
  companyNumber: '',
  utr: '',
  vatRegistered: false,
};

export interface SetupOrganizationPageProps {
  wizard?: {
    next?: () => void;
  };
}

interface OrganizationSettings {
  name?: string;
  location?: string;
  baseCurrency?: string;
  language?: string;
  fiscalYear?: string;
  fiscalYearStartDay?: number;
  timezone?: string;
  businessType?: string;
  tradingName?: string;
  companyNumber?: string;
  utr?: string;
  vatRegistered?: boolean;
}

/**
 * Setup organization form.
 */
export function SetupOrganizationPage({ wizard }: SetupOrganizationPageProps) {
  const { mutateAsync: organizationSetupMutate } = useOrganizationSetup();
  const { data: organizationSettings } = useSettingsOrganization();

  const settings = organizationSettings as OrganizationSettings | undefined;

  // Validation schema.
  const validationSchema = getSetupOrganizationValidation();

  // Initialize values.
  const initialValues: SetupOrganizationFormValues = {
    ...defaultValues,
    ...(settings
      ? {
          name: settings.name ?? defaultValues.name,
          location: settings.location ?? defaultValues.location,
          baseCurrency: settings.baseCurrency ?? defaultValues.baseCurrency,
          language: settings.language ?? defaultValues.language,
          fiscalYear: settings.fiscalYear ?? defaultValues.fiscalYear,
          fiscalYearStartDay:
            settings.fiscalYearStartDay ?? defaultValues.fiscalYearStartDay,
          timezone: settings.timezone ?? defaultValues.timezone,
          businessType: settings.businessType ?? defaultValues.businessType,
          tradingName: settings.tradingName ?? defaultValues.tradingName,
          companyNumber: settings.companyNumber ?? defaultValues.companyNumber,
          utr: settings.utr ?? defaultValues.utr,
          vatRegistered: settings.vatRegistered ?? defaultValues.vatRegistered,
        }
      : {}),
  };

  // Handle the form submit.
  const handleSubmit = (
    values: SetupOrganizationFormValues,
    { setSubmitting }: FormikHelpers<SetupOrganizationFormValues>,
  ) => {
    organizationSetupMutate({
      ...transfromToSnakeCase(businessDetailsForBuild(values)),
    })
      .then(() => {
        setSubmitting(false);

        // Sets locale cookie to next boot cycle.
        setCookie('locale', values.language);
        wizard?.next?.();
      })
      .catch(() => {
        setSubmitting(false);
      });
  };

  return (
    <x.div
      maxWidth={'600px'}
      w="100%"
      mx="auto"
      pt={'45px'}
      pb={'20px'}
      px={'25px'}
    >
      <Formik
        validationSchema={validationSchema}
        initialValues={initialValues}
        component={SetupOrganizationForm}
        onSubmit={handleSubmit}
      />
    </x.div>
  );
}
