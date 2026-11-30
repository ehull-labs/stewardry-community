import React from 'react';
import styled from 'styled-components';
import { Box } from '@/components';
import { useShowsVat } from '@/components/Organization';

const EntriesActionsBarRoot = styled(Box)`
  padding-bottom: 12px;
  display: flex;

  .bp4-form-group {
    margin-bottom: 0;

    label.bp4-label {
      opacity: 0.6;
      margin-right: 8px;
    }
  }
`;

/**
 * The bar above a document's lines, holding whether its amounts include tax.
 * A business that is not VAT registered has no tax to include, so it sees no
 * bar at all.
 */
export function EntriesActionsBar({
  children,
}: {
  children?: React.ReactNode;
}) {
  const showsVat = useShowsVat();

  if (!showsVat) return null;

  return <EntriesActionsBarRoot>{children}</EntriesActionsBarRoot>;
}
