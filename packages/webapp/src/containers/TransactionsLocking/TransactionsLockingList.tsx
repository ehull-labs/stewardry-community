// @ts-nocheck
import React from 'react';
import styled from 'styled-components';
import { TransactionsLockingBody } from './TransactionsLockingBody';
import { TransactionsLockingHeader } from './TransactionsLockingHeader';
import { TransactionsLockingProvider } from './TransactionsLockingProvider';
import { Paragraph, FormattedMessage as T } from '@/components';

/**
 * Transactions locking list.
 */
export function TransactionsLockingListPage() {
  return (
    <TransactionsLockingProvider>
      <TransactionsLocking>
        <TransactionsLockingParagraph>
          <TransLockingDesc>
            <T id={'transactions_locking.long_description'} />
          </TransLockingDesc>
          <TransactionsLockingHeader />
        </TransactionsLockingParagraph>

        <TransactionsLockingBody />
      </TransactionsLocking>
    </TransactionsLockingProvider>
  );
}

const TransactionsLocking = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: min(100%, 900px);
  padding: 32px 40px;
  max-width: 900px;

  @media (max-width: 1023px) {
    width: 100%;
    padding: 24px;
  }

  @media (max-width: 639px) {
    padding: 20px 16px;
  }
`;

const TransactionsLockingParagraph = styled(Paragraph)`
  margin-bottom: 25px;
`;

const TransLockingDesc = styled.p``;
