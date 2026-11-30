import React from 'react';
import styled from 'styled-components';

const FinancialStatementRoot = styled.div`
  min-width: 0;
  max-width: 100%;
`;
const FinancialStatementBodyRoot = styled.div`
  min-width: 0;
  max-width: 100%;
`;

interface FinancialStatementProps {
  children?: React.ReactNode;
  className?: string;
}

export function FinancialStatement({
  children,
  className,
}: FinancialStatementProps) {
  return <FinancialStatementRoot children={children} className={className} />;
}

export function FinancialStatementBody({
  children,
  className,
}: FinancialStatementProps) {
  return (
    <FinancialStatementBodyRoot children={children} className={className} />
  );
}
