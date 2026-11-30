import { Classes, Position } from '@blueprintjs/core';
import { keepPreviousData } from '@tanstack/react-query';
import classNames from 'classnames';
import { useFormikContext } from 'formik';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { useMileageExpenseFormContext } from './MileageExpenseFormProvider';
import { getVehicleTypeOptions } from './utils';
import type { MileageExpenseFormValues } from './types';
import {
  AccountsSelect,
  BranchSelect,
  Col,
  FCheckbox,
  FDateInput,
  FFormGroup,
  FInputGroup,
  FSelect,
  FTextArea,
  FeatureCan,
  FieldRequiredHint,
  Icon,
  Row,
} from '@/components';
import { CLASSES, Features } from '@/constants';
import { SUPPORTED_EXPENSE_PAYMENT_ACCOUNT_TYPES } from '@/containers/Expenses/ExpenseForm/constants';
import { useDateInputFormatter } from '@/hooks';
import { useCurrentOrganizationBaseCurrency } from '@/hooks/query';
import { useMileageQuote } from '@/hooks/query/expenses';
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
 * What the journey is worth, as the server works it out.
 */
function MileageQuotePreview() {
  const { values } = useFormikContext<MileageExpenseFormValues>();
  const { expenseId } = useMileageExpenseFormContext();
  const baseCurrency = useCurrentOrganizationBaseCurrency();
  const miles = useDebouncedValue(Number(values.miles), 300);
  const canQuote = miles > 0 && !!values.vehicleType && !!values.paymentDate;

  const { data: quote, isLoading } = useMileageQuote(
    {
      paymentDate: values.paymentDate,
      vehicleType: values.vehicleType as string,
      miles,
      ...(expenseId ? { expenseId } : {}),
    },
    { enabled: canQuote, placeholderData: keepPreviousData },
  );
  const option = getVehicleTypeOptions().find(
    (o) => o.key === values.vehicleType,
  );

  if (!canQuote) {
    return (
      <QuoteBox muted>
        {option ? option.rateLabel : intl.get('mileage.quote.enter_miles')}
      </QuoteBox>
    );
  }
  if (isLoading || !quote) {
    return <QuoteBox muted>{intl.get('mileage.quote.working_out')}</QuoteBox>;
  }
  return (
    <QuoteBox>
      <QuoteAmount>{formattedAmount(quote.amount, baseCurrency)}</QuoteAmount>
      <QuoteBands>
        {quote.bands.map((band, i) => (
          <li key={i}>
            {intl.get('mileage.quote.band', {
              miles: band.miles,
              rate: Math.round(band.rate * 100),
            })}
          </li>
        ))}
      </QuoteBands>
      <QuoteNote>
        {intl.get('mileage.quote.claimed_so_far', {
          miles: quote.milesAlreadyClaimed,
          start: quote.taxYear.start,
          end: quote.taxYear.end,
        })}
      </QuoteNote>
    </QuoteBox>
  );
}

export function MileageExpenseFormFields() {
  const { accounts, branches, expense } = useMileageExpenseFormContext();
  // A published claim stays published; only a draft offers to publish.
  const isPublished = Boolean(expense?.isPublished);
  const dateInputFormatter = useDateInputFormatter();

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
            name={'paymentDate'}
            label={intl.get('mileage.label.date')}
            labelInfo={<FieldRequiredHint />}
            className={classNames('form-group--select-list', CLASSES.FILL)}
          >
            <FDateInput
              name={'paymentDate'}
              {...dateInputFormatter}
              popoverProps={{ position: Position.BOTTOM, minimal: true }}
              inputProps={{ leftIcon: <Icon icon={'date-range'} /> }}
            />
          </FFormGroup>
        </Col>
        <Col xs={7}>
          <FFormGroup
            name={'vehicleType'}
            label={intl.get('mileage.label.vehicle')}
            labelInfo={<FieldRequiredHint />}
          >
            <FSelect
              name={'vehicleType'}
              items={getVehicleTypeOptions()}
              valueAccessor={'key'}
              textAccessor={'name'}
              popoverProps={{ minimal: true }}
            />
          </FFormGroup>
        </Col>
      </Row>

      <Row>
        <Col xs={5}>
          <FFormGroup
            name={'miles'}
            label={intl.get('mileage.label.miles')}
            labelInfo={<FieldRequiredHint />}
          >
            <FInputGroup
              name={'miles'}
              type="number"
              min={0}
              step="0.1"
              autoFocus={true}
              data-testid="mileage-miles-input"
            />
          </FFormGroup>
        </Col>
        <Col xs={7}>
          <MileageQuotePreview />
        </Col>
      </Row>

      <Row>
        <Col xs={6}>
          <FFormGroup
            name={'expenseAccountId'}
            label={intl.get('mileage.label.expense_account')}
            labelInfo={<FieldRequiredHint />}
          >
            <AccountsSelect
              name={'expenseAccountId'}
              items={accounts}
              filterByRootTypes={['expense']}
              allowCreate={true}
              placeholder={intl.get('select_account')}
              popoverProps={{ minimal: true }}
            />
          </FFormGroup>
        </Col>
        <Col xs={6}>
          <FFormGroup
            name={'paymentAccountId'}
            label={intl.get('mileage.label.paid_from')}
            labelInfo={<FieldRequiredHint />}
            helperText={intl.get('mileage.hint.paid_from')}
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
            <FTextArea
              name={'description'}
              growVertically={true}
              placeholder={intl.get('mileage.placeholder.description')}
            />
          </FFormGroup>
        </Col>
        <Col xs={4}>
          <FFormGroup name={'referenceNo'} label={intl.get('reference_no')}>
            <FInputGroup name={'referenceNo'} />
          </FFormGroup>
        </Col>
      </Row>

      {!isPublished && (
        <FCheckbox name={'publish'} label={intl.get('mileage.label.publish')} />
      )}
    </div>
  );
}

const QuoteBox = styled.div<{ muted?: boolean }>`
  margin-top: 24px;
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

const QuoteBands = styled.ul`
  margin: 4px 0 0;
  padding-left: 16px;
`;

const QuoteNote = styled.div`
  margin-top: 4px;
  color: var(--color-stewardry-muted, #6b7280);
`;
