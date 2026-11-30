import { Classes } from '@blueprintjs/core';
import { keepPreviousData } from '@tanstack/react-query';
import { useFormikContext } from 'formik';
import moment from 'moment';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { useUseOfHomeExpenseFormContext } from './UseOfHomeExpenseFormProvider';
import { claimMonthOptions } from './utils';
import type { UseOfHomeExpenseFormValues } from './types';
import {
  AccountsSelect,
  BranchSelect,
  Col,
  FCheckbox,
  FFormGroup,
  FInputGroup,
  FSelect,
  FTextArea,
  FeatureCan,
  FieldRequiredHint,
  Row,
} from '@/components';
import { Features } from '@/constants';
import { SUPPORTED_EXPENSE_PAYMENT_ACCOUNT_TYPES } from '@/containers/Expenses/ExpenseForm/constants';
import { useCurrentOrganizationBaseCurrency } from '@/hooks/query';
import { useUseOfHomeQuote } from '@/hooks/query/expenses';
import { formattedAmount } from '@/utils';

/**
 * The value once it has stopped changing for a moment, so typing does not
 * fire a request per keystroke.
 */
function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = React.useState(value);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/**
 * What the month's claim is worth, as the server works it out: the amount,
 * why there is none under the minimum hours, or the claim already made.
 */
function UseOfHomeQuotePreview() {
  const { values } = useFormikContext<UseOfHomeExpenseFormValues>();
  const { expenseId } = useUseOfHomeExpenseFormContext();
  const baseCurrency = useCurrentOrganizationBaseCurrency();
  const hours = useDebouncedValue(values.hours, 300);
  const canQuote =
    hours !== '' && Number.isInteger(Number(hours)) && !!values.month;

  const { data: quote, isLoading } = useUseOfHomeQuote(
    {
      month: values.month,
      hours: Number(hours),
      ...(expenseId ? { expenseId } : {}),
    },
    { enabled: canQuote, placeholderData: keepPreviousData },
  );

  if (!canQuote) {
    return <QuoteBox muted>{intl.get('use_of_home.quote.bands')}</QuoteBox>;
  }
  if (isLoading || !quote) {
    return (
      <QuoteBox muted>{intl.get('use_of_home.quote.working_out')}</QuoteBox>
    );
  }
  return (
    <QuoteBox muted={!quote.eligible}>
      {quote.eligible ? (
        <QuoteAmount>{formattedAmount(quote.amount, baseCurrency)}</QuoteAmount>
      ) : (
        intl.get('use_of_home.quote.too_few_hours', {
          minimum: quote.minimumHours,
        })
      )}
      {quote.existingClaimId && (
        <QuoteWarning>
          {intl.get('use_of_home.quote.already_claimed', {
            month: moment(quote.month, 'YYYY-MM').format('MMMM YYYY'),
            expenseId: quote.existingClaimId,
          })}
        </QuoteWarning>
      )}
    </QuoteBox>
  );
}

export function UseOfHomeExpenseFormFields() {
  const { accounts, branches, expense } = useUseOfHomeExpenseFormContext();
  // A published claim stays published; only a draft offers to publish.
  const isPublished = Boolean(expense?.isPublished);
  const monthOptions = React.useMemo(
    () =>
      claimMonthOptions(
        moment().format('YYYY-MM-DD'),
        24,
        expense?.useOfHomeMonth ?? undefined,
      ),
    [expense?.useOfHomeMonth],
  );

  return (
    <div className={Classes.DIALOG_BODY}>
      <FeatureCan feature={Features.Branches}>
        <Row>
          <Col xs={5}>
            <FFormGroup label={intl.get('branch')} name={'branchId'}>
              <BranchSelect
                name={'branchId'}
                branches={branches}
                popoverProps={{ minimal: true }}
              />
            </FFormGroup>
          </Col>
        </Row>
      </FeatureCan>

      <Row>
        <Col xs={5}>
          <FFormGroup
            name={'month'}
            label={intl.get('use_of_home.label.month')}
            labelInfo={<FieldRequiredHint />}
          >
            <FSelect
              name={'month'}
              items={monthOptions}
              valueAccessor={'key'}
              textAccessor={'name'}
              popoverProps={{ minimal: true }}
            />
          </FFormGroup>
        </Col>
        <Col xs={7}>
          <FFormGroup
            name={'hours'}
            label={intl.get('use_of_home.label.hours')}
            labelInfo={<FieldRequiredHint />}
          >
            <FInputGroup
              name={'hours'}
              type="number"
              min={0}
              step="1"
              autoFocus={true}
              data-testid="use-of-home-hours-input"
            />
          </FFormGroup>
        </Col>
      </Row>

      <UseOfHomeQuotePreview />

      <Row>
        <Col xs={12}>
          <FFormGroup
            name={'paymentAccountId'}
            label={intl.get('use_of_home.label.paid_from')}
            labelInfo={<FieldRequiredHint />}
            helperText={intl.get('use_of_home.hint.paid_from')}
          >
            <AccountsSelect
              name={'paymentAccountId'}
              items={accounts}
              filterByTypes={SUPPORTED_EXPENSE_PAYMENT_ACCOUNT_TYPES}
              allowCreate={true}
              placeholder={intl.get('select_account')}
              popoverProps={{ minimal: true }}
            />
          </FFormGroup>
        </Col>
      </Row>

      <Row>
        <Col xs={8}>
          <FFormGroup name={'description'} label={intl.get('description')}>
            <FTextArea name={'description'} growVertically={true} />
          </FFormGroup>
        </Col>
        <Col xs={4}>
          <FFormGroup name={'referenceNo'} label={intl.get('reference_no')}>
            <FInputGroup name={'referenceNo'} />
          </FFormGroup>
        </Col>
      </Row>

      {!isPublished && (
        <FCheckbox
          name={'publish'}
          label={intl.get('use_of_home.label.publish')}
        />
      )}
    </div>
  );
}

const QuoteBox = styled.div<{ muted?: boolean }>`
  margin: 0 0 15px;
  padding: 10px 12px;
  border-radius: 4px;
  background: var(--color-stewardry-surface-muted, rgba(0, 0, 0, 0.04));
  color: ${(p) =>
    p.muted ? 'var(--color-stewardry-muted, #6b7280)' : 'inherit'};
  font-size: 13px;
  line-height: 1.4;
`;

const QuoteAmount = styled.div`
  font-size: 18px;
  font-weight: 600;
`;

const QuoteWarning = styled.div`
  margin-top: 4px;
  color: var(--color-stewardry-warning, #b45309);
`;
