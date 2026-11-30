import { Field } from 'formik';
import { useAlertsManager } from './AlertsManager';
import styles from './ImportDropzone.module.css';
import { ImportDropzoneField } from './ImportDropzoneFile';
import { useImportFileContext } from './ImportFileProvider';
import type { ImportFileUploadValues } from './_types';
import type { FieldProps } from 'formik';
import { Box, Group, Stack } from '@/components';
import { STEWARDRY_URL } from '@/constants';

/**
 * Public guides that walk a person through a particular import, keyed by the
 * resource being imported. The link is shown beside the format hint, where
 * someone stuck on the upload step is looking.
 */
const IMPORT_GUIDES: Record<string, { href: string; label: string }> = {
  uncategorized_bank_transaction: {
    href: `${STEWARDRY_URL}/guides/import-a-bank-statement`,
    label: 'How to import a bank statement',
  },
  customers: {
    href: `${STEWARDRY_URL}/guides/import-customers-and-suppliers`,
    label: 'How to import customers',
  },
  vendors: {
    href: `${STEWARDRY_URL}/guides/import-customers-and-suppliers`,
    label: 'How to import suppliers',
  },
  items: {
    href: `${STEWARDRY_URL}/guides/import-items`,
    label: 'How to import products and services',
  },
  sale_invoice: {
    href: `${STEWARDRY_URL}/guides/import-invoices-and-bills`,
    label: 'How to import invoices',
  },
  bills: {
    href: `${STEWARDRY_URL}/guides/import-invoices-and-bills`,
    label: 'How to import bills',
  },
};

export function ImportDropzone() {
  const { hideAlerts } = useAlertsManager();
  const { resource } = useImportFileContext();
  const guide = IMPORT_GUIDES[resource];

  return (
    <Stack spacing={0} className={styles.root}>
      <Field id={'file'} name={'file'} type="file">
        {({ form }: FieldProps<ImportFileUploadValues>) => (
          <ImportDropzoneField
            title={'Drag and drop files here or click to select files'}
            subtitle={''}
            value={form.values.file}
            onChange={(file) => {
              hideAlerts();
              form.setFieldValue('file', file);
            }}
          />
        )}
      </Field>

      <Group className={styles.dropzoneHint}>
        <Box>Supported formats: CSV, XLSX, OFX</Box>
        <Box>Maximum size: 5MB</Box>
        {guide && (
          <Box>
            <a href={guide.href} target="_blank" rel="noopener noreferrer">
              {guide.label}
            </a>
          </Box>
        )}
      </Group>
    </Stack>
  );
}
