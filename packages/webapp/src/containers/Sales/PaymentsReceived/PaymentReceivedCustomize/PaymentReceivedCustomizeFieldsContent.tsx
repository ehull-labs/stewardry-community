// @ts-nocheck
import { Classes } from '@blueprintjs/core';
import { fieldsGroups } from './constants';
import { Stack } from '@/components';
import { DefaultDocumentTitles } from '@/containers/BrandingTemplates/documentTitle';
import { BrandingDocumentTitleField } from '@/containers/ElementCustomize/components/BrandingDocumentTitleField';
import {
  ElementCustomizeContentItemFieldGroup,
  ElementCustomizeFieldsGroup,
} from '@/containers/ElementCustomize/ElementCustomizeFieldsGroup';

export function PaymentReceivedCustomizeContentFields() {
  return (
    <Stack
      spacing={10}
      style={{ padding: 20, paddingBottom: 40, flex: '1 1 auto' }}
    >
      <Stack spacing={10}>
        <h3 style={{ fontWeight: 500 }}>Payment Content</h3>
        <p className={Classes.TEXT_MUTED}>
          Customise your payment receipt by editing the items label or hiding
          some items to match your needs.
        </p>
      </Stack>

      <BrandingDocumentTitleField
        defaultTitle={DefaultDocumentTitles.PaymentReceived}
      />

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
