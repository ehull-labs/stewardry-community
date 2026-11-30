import intl from 'react-intl-universal';
import { FFormGroup, FInputGroup } from '@/components';

interface BrandingDocumentTitleFieldProps {
  /** The title the document prints while this field is blank. */
  defaultTitle: string;
}

/**
 * The template's document title: the heading printed on the document. Blank
 * prints the document's default title.
 * @returns {JSX.Element}
 */
export function BrandingDocumentTitleField({
  defaultTitle,
}: BrandingDocumentTitleFieldProps) {
  return (
    <FFormGroup
      name={'documentTitle'}
      label={intl.get('branding.document_title.label')}
      helperText={intl.get('branding.document_title.hint', {
        title: defaultTitle,
      })}
      fastField
      style={{ marginBottom: 0 }}
    >
      <FInputGroup
        name={'documentTitle'}
        placeholder={defaultTitle}
        fastField
      />
    </FFormGroup>
  );
}
