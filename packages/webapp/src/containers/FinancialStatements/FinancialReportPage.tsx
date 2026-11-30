import classNames from 'classnames';
import React from 'react';
import styled from 'styled-components';
import { DashboardInsider } from '@/components';
import { CLASSES } from '@/constants/classes';

interface FinancialReportPageProps {
  name?: string;
  className?: string;
  children: React.ReactNode;
}

export function FinancialReportPage(props: FinancialReportPageProps) {
  return (
    <FinancialReportPageRoot
      {...props}
      className={classNames(CLASSES.FINANCIAL_REPORT_INSIDER, props.className)}
    />
  );
}

export const FinancialComputeAlert = styled.div`
  --x-background-color: rgba(184, 115, 51, 0.12);
  --x-text-color: var(--color-stewardry-text);
  --x-button-text-color: var(--color-primary);

  .bp4-dark & {
    --x-background-color: rgba(200, 118, 25, 0.2);
    --x-text-color: rgba(255, 255, 255, 0.8);
    --x-button-text-color: rgba(255, 255, 255, 0.8);
  }
  position: relative;
  padding: 8px 20px;
  border-radius: 2px;
  background-color: var(--x-background-color);
  color: var(--x-text-color);
  font-size: 13px;

  button {
    font-size: 12px;
    min-height: 16px;
    padding: 0 4px;

    &,
    &:hover {
      color: var(--x-button-text-color);
      text-decoration: underline;
    }
  }
  svg {
    margin-right: 6px;
    position: relative;
    top: -2px;
    fill: var(--x-text-color);
  }
`;

export const FinancialProgressbar = styled.div`
  .progress-materializecss {
    top: -2px;
  }
`;

export const FinancialReportPageRoot = styled(DashboardInsider)``;

export const FinancialReportBody = styled.div`
  padding-left: 15px;
  padding-right: 15px;
  display: flex;
  justify-content: center;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;

  @media (max-width: 1023px) {
    align-items: stretch;
    padding-left: 8px;
    padding-right: 8px;
  }

  @media (max-width: 639px) {
    padding-left: 0;
    padding-right: 0;
  }
`;
