import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { FFormGroup, FSelect } from '@/components';
import { InclusiveTaxOptions } from '@/constants/InclusiveTaxOptions';
import { EntriesActionsBar } from '@/containers/Entries/EntriesActionBar';

/**
 * Whether the expense's line amounts include their tax.
 */
export function ExpenseFormEntriesActions() {
  return (
    <EntriesActionsBar>
      <InclusiveFormGroup
        name={'inclusiveExclusiveTax'}
        label={intl.get('expense.label.amounts_are')}
        inline={true}
      >
        <FSelect
          name={'inclusiveExclusiveTax'}
          items={InclusiveTaxOptions}
          textAccessor={'label'}
          labelAccessor={() => ''}
          valueAccessor={'key'}
          popoverProps={{ minimal: true, usePortal: true, inline: false }}
          buttonProps={{ small: true }}
          filterable={false}
        />
      </InclusiveFormGroup>
    </EntriesActionsBar>
  );
}

const InclusiveFormGroup = styled(FFormGroup)`
  margin-left: auto;
`;
