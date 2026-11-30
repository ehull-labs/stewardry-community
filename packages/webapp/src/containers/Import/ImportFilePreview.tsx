import { Button, Callout, Intent, Text } from '@blueprintjs/core';
import clsx from 'classnames';
import { ImportStepperStep } from './_types';
import { ImportFileContainer } from './ImportFileContainer';
import styles from './ImportFilePreview.module.scss';
import {
  ImportFilePreviewBootProvider,
  useImportFilePreviewBootContext,
} from './ImportFilePreviewBoot';
import { useImportFileContext } from './ImportFileProvider';
import { AppToaster, Box, Group, Stack } from '@/components';
import { SectionCard, Section } from '@/components/Section';
import { CLASSES } from '@/constants';
import { useImportFileProcess } from '@/hooks/query/import';

export function ImportFilePreview() {
  const { importId } = useImportFileContext();

  return (
    <ImportFilePreviewBootProvider importId={importId}>
      <ImportFilePreviewContent />
    </ImportFilePreviewBootProvider>
  );
}

function ImportFilePreviewContent() {
  const { importPreview } = useImportFilePreviewBootContext();

  return (
    <Box>
      <ImportFileContainer>
        <Stack spacing={20}>
          <Callout
            intent={
              importPreview.createdCount <= 0 ? Intent.DANGER : Intent.NONE
            }
          >
            {importPreview.createdCount} of {importPreview.totalCount} Items in
            your file are ready to be imported.
          </Callout>

          <ImportFilePreviewChecks />
          <ImportFilePreviewImported />
          <ImportFilePreviewSkipped />
          <ImportFilePreviewUnmapped />
        </Stack>
      </ImportFileContainer>
      <ImportFilePreviewFloatingActions />
    </Box>
  );
}

/**
 * What the importer found across the whole file (e.g. a bank statement whose
 * running balance doesn't add up). A warning doesn't stop the import.
 */
function ImportFilePreviewChecks() {
  const { importPreview } = useImportFilePreviewBootContext();
  const warnings = importPreview.warnings ?? [];
  const notes = importPreview.notes ?? [];

  if (warnings.length === 0 && notes.length === 0) return null;

  return (
    <Callout
      intent={warnings.length > 0 ? Intent.WARNING : Intent.SUCCESS}
      title={
        warnings.length > 0
          ? 'Check the file before importing'
          : 'The running balance adds up'
      }
    >
      {notes
        .filter((note) => warnings.length > 0 || !/adds up/.test(note))
        .map((note, key) => (
          <p key={`note-${key}`}>{note}</p>
        ))}
      {warnings.length > 0 && (
        <>
          <table className={clsx('bp4-html-table', styles.skippedTable)}>
            <tbody>
              {warnings.map((warning, key) => (
                <tr key={key}>
                  <td>
                    {warning.rowNumber != null
                      ? `Line ${warning.rowNumber}`
                      : ''}
                  </td>
                  <td>{warning.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ marginTop: 10, marginBottom: 0 }}>
            You can still import. Lines are numbered as in your file, counting
            the first line after the headings as line 1.
          </p>
        </>
      )}
    </Callout>
  );
}

function ImportFilePreviewImported() {
  const { importPreview } = useImportFilePreviewBootContext();

  return (
    <Section
      collapseProps={{ defaultIsOpen: false }}
      title={`(${importPreview.createdCount}) Items are ready to import`}
    >
      <SectionCard padded={true}>
        <Text>
          Items that are ready to be imported - {importPreview.createdCount}
        </Text>
        <ul className={styles.previewList}>
          <li>
            Items to be created: <span>({importPreview.createdCount})</span>
          </li>
          <li>
            Items to be skipped: <span>({importPreview.skippedCount})</span>
          </li>
          <li>
            Items have errors: <span>({importPreview.errorsCount})</span>
          </li>
        </ul>
      </SectionCard>
    </Section>
  );
}

function ImportFilePreviewSkipped() {
  const { importPreview } = useImportFilePreviewBootContext();

  if (importPreview.skippedCount <= 0) return null;

  return (
    <Section
      collapseProps={{ defaultIsOpen: false }}
      collapsible={true}
      title={`(${importPreview.skippedCount}) Items are skipped`}
    >
      <SectionCard padded={true}>
        {(importPreview.skippedDuplicatesCount ?? 0) > 0 && (
          <Text>
            {importPreview.skippedDuplicatesCount} duplicate transactions were
            skipped
          </Text>
        )}
        <table className={clsx('bp4-html-table', styles.skippedTable)}>
          <tbody>
            {importPreview?.errors.map((error, key) => (
              <tr key={key}>
                <td>{error.rowNumber}</td>
                <td>{error.uniqueValue}</td>
                <td>{error.errorMessage}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>
    </Section>
  );
}

function ImportFilePreviewUnmapped() {
  const { importPreview } = useImportFilePreviewBootContext();

  if (importPreview?.unmappedColumnsCount <= 0) return null;

  return (
    <Section
      collapseProps={{ defaultIsOpen: false }}
      collapsible={true}
      title={`(${importPreview?.unmappedColumnsCount}) Unmapped Columns`}
    >
      <SectionCard padded={true}>
        <ul className={styles.unmappedList}>
          {importPreview.unmappedColumns?.map((column, key) => (
            <li key={key}>{column}</li>
          ))}
        </ul>
      </SectionCard>
    </Section>
  );
}

function ImportFilePreviewFloatingActions() {
  const { importId, setStep, onImportSuccess, onImportFailed } =
    useImportFileContext();
  const { importPreview } = useImportFilePreviewBootContext();
  const { mutateAsync: importFile, isPending: isImportFileLoading } =
    useImportFileProcess();

  const isValidToImport = importPreview?.createdCount > 0;

  const handleSubmitBtn = () => {
    importFile(importId)
      .then(() => {
        AppToaster.show({
          intent: Intent.SUCCESS,
          message: `The ${importPreview.createdCount} of ${importPreview.totalCount} has imported successfully.`,
        });
        onImportSuccess && onImportSuccess();
      })
      .catch(() => {
        onImportFailed && onImportFailed();
      });
  };
  const handleCancelBtnClick = () => {
    setStep(ImportStepperStep.Mapping);
  };

  return (
    <div className={clsx(CLASSES.PAGE_FORM_FLOATING_ACTIONS)}>
      <Group spacing={10}>
        <Button onClick={handleCancelBtnClick}>Cancel</Button>
        <Button
          type="submit"
          intent={Intent.PRIMARY}
          loading={isImportFileLoading}
          onClick={handleSubmitBtn}
          disabled={!isValidToImport}
        >
          Import
        </Button>
      </Group>
    </div>
  );
}
