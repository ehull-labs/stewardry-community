// @ts-nocheck
import { Classes } from '@blueprintjs/core';
import { fieldsGroups } from './constants';
import { Stack } from '@/components';
import { getInvoiceDefaultTitle } from '@/containers/BrandingTemplates/documentTitle';
import { BrandingDocumentTitleField } from '@/containers/ElementCustomize/components/BrandingDocumentTitleField';
import {
  ElementCustomizeFieldsGroup,
  ElementCustomizeContentItemFieldGroup,
} from '@/containers/ElementCustomize/ElementCustomizeFieldsGroup';
import { useElementCustomizeContext } from '@/containers/ElementCustomize/ElementCustomizeProvider';

export function InvoiceCustomizeContentFields() {
  const { brandingState } = useElementCustomizeContext();
  const defaultDocumentTitle = getInvoiceDefaultTitle(
    brandingState?.vatRegistered,
  );

  return (
    <Stack
      spacing={10}
      style={{ padding: 20, paddingBottom: 40, flex: '1 1 auto' }}
    >
      <Stack spacing={10}>
        <h3 style={{ fontWeight: 600 }}>Invoice Content</h3>
        <p className={Classes.TEXT_MUTED}>
          Customise your invoice by editing the items label or hiding some items
          to match your needs.
        </p>
      </Stack>

      <BrandingDocumentTitleField defaultTitle={defaultDocumentTitle} />

      <Stack>
        {fieldsGroups.map((group) => (
          <ElementCustomizeFieldsGroup label={group.label}>
            {group.fields.map((item, index) => (
              <ElementCustomizeContentItemFieldGroup
                key={index}
                inputGroupProps={{
                  name: item.enableKey,
                  label: item.label,
                }}
                switchProps={{
                  name: item.labelKey,
                }}
              />
            ))}
          </ElementCustomizeFieldsGroup>
        ))}
      </Stack>
    </Stack>
  );
}
