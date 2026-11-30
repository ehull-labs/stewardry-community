import {
  Button,
  Callout,
  Card,
  Classes,
  FormGroup,
  HTMLTable,
  Intent,
  NonIdealState,
  Position,
  Radio,
  RadioGroup,
} from '@blueprintjs/core';
import { DateInput } from '@blueprintjs/datetime';
import { keepPreviousData } from '@tanstack/react-query';
import moment from 'moment';
import { useState } from 'react';
import intl from 'react-intl-universal';
import { Link } from 'react-router-dom';
import { hasSelfEmploymentSummary } from './availability';
import { DrilldownFigure, generalLedgerDrilldownUrl } from './drilldown';
import { LayoutBox, shortLayoutBoxes } from './layout';
import { clampPeriodToTaxYear, lastDayForStart, SummaryPeriod } from './period';
import type { SelfEmploymentSummaryResponse } from '@bigcapital/sdk-ts';
import { DashboardPageContent, FinancialStatement } from '@/components';
import { DialogsName } from '@/constants/dialogs';
import { AccountDialogAction } from '@/containers/Dialogs/AccountDialog/utils';
import { useDateInputFormatter } from '@/hooks';
import { useCurrentOrganizationMetadata } from '@/hooks/query';
import { useSelfEmploymentSummary } from '@/hooks/query/FinancialReports';
import { useDialogActions } from '@/hooks/state';
import { formattedAmount } from '@/utils';
import { taxYearOf } from '@/utils/tax-year';

type Basis = SelfEmploymentSummaryResponse['basis'];
type Layout = SelfEmploymentSummaryResponse['suggestedLayout'];
type UncategorisedAccount =
  SelfEmploymentSummaryResponse['uncategorised'][number];

const DATE = 'YYYY-MM-DD';

/** This tax year so far, the period the summary opens on. */
const thisTaxYearSoFar = (): SummaryPeriod => {
  const today = moment().format(DATE);
  return { fromDate: taxYearOf(today).start, toDate: today };
};

interface DrilldownAmountProps {
  summary: SelfEmploymentSummaryResponse;
  figure: DrilldownFigure;
  amount: number;
}

/** A figure that opens the General Ledger behind it, where that matches. */
function DrilldownAmount({ summary, figure, amount }: DrilldownAmountProps) {
  const formatted = formattedAmount(amount, summary.currencyCode);
  const url = generalLedgerDrilldownUrl(
    figure,
    { fromDate: summary.fromDate, toDate: summary.toDate },
    summary.basis,
  );
  return url ? (
    <Link
      to={url}
      title={intl.get('self_employment_summary.open_general_ledger')}
    >
      {formatted}
    </Link>
  ) : (
    <>{formatted}</>
  );
}

/** Short boxes named differently from the full box with the same key. */
const SHORT_BOX_OWN_NAMES = [
  'interest_and_financial_charges',
  'other_expenses',
];

const boxLabel = (key: string, layout: Layout) =>
  layout === 'short' && SHORT_BOX_OWN_NAMES.includes(key)
    ? intl.get(`self_employment_summary.short_box.${key}`)
    : intl.get(`tax_category.${key}`);

interface BoxRowsProps {
  boxes: LayoutBox[];
  layout: Layout;
  summary: SelfEmploymentSummaryResponse;
}

function BoxRows({ boxes, layout, summary }: BoxRowsProps) {
  return (
    <>
      {boxes.map((box) => (
        <tr key={box.key}>
          <td>{boxLabel(box.key, layout)}</td>
          <td style={{ textAlign: 'right' }}>
            <DrilldownAmount
              summary={summary}
              figure={{
                accountIds: box.accountIds,
                drillDown: Boolean(box.drillDown),
              }}
              amount={Number(box.amount)}
            />
          </td>
          <td style={{ textAlign: 'right' }}>
            {formattedAmount(Number(box.allowable), summary.currencyCode)}
          </td>
          <td style={{ textAlign: 'right' }}>
            {formattedAmount(Number(box.disallowable), summary.currencyCode)}
          </td>
        </tr>
      ))}
    </>
  );
}

interface UncategorisedSectionProps {
  accounts: UncategorisedAccount[];
  summary: SelfEmploymentSummaryResponse;
}

function UncategorisedSection({
  accounts,
  summary,
}: UncategorisedSectionProps) {
  const { openDialog } = useDialogActions();

  const editAccount = (accountId: number) =>
    openDialog(DialogsName.AccountForm, {
      action: AccountDialogAction.Edit,
      accountId,
    });

  return (
    <section style={{ marginTop: 24 }}>
      <h3>{intl.get('self_employment_summary.not_categorised')}</h3>
      {accounts.length === 0 ? (
        <p className={Classes.TEXT_MUTED}>
          {intl.get('self_employment_summary.all_categorised')}
        </p>
      ) : (
        <>
          <p className={Classes.TEXT_MUTED}>
            {intl.get('self_employment_summary.not_categorised_hint')}
          </p>
          <HTMLTable condensed style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>{intl.get('self_employment_summary.account')}</th>
                <th style={{ textAlign: 'right' }}>
                  {intl.get('self_employment_summary.amount')}
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.accountId}>
                  <td>
                    {account.code
                      ? `${account.code} ${account.name}`
                      : account.name}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <DrilldownAmount
                      summary={summary}
                      figure={{
                        accountIds: [account.accountId],
                        drillDown: account.drillDown,
                      }}
                      amount={account.amount}
                    />
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <Button
                      small
                      minimal
                      intent={Intent.PRIMARY}
                      onClick={() => editAccount(account.accountId)}
                    >
                      {intl.get('self_employment_summary.set_tax_category')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </HTMLTable>
        </>
      )}
    </section>
  );
}

interface SummaryBodyProps {
  summary: SelfEmploymentSummaryResponse;
  layout: Layout;
}

function SummaryBody({ summary, layout }: SummaryBodyProps) {
  const boxes: LayoutBox[] =
    layout === 'short'
      ? shortLayoutBoxes(summary.boxes, summary.shortLayout)
      : summary.boxes;
  const income = boxes.filter((box) => box.kind === 'income');
  const expenses = boxes.filter((box) => box.kind === 'expense');

  return (
    <>
      <HTMLTable condensed style={{ width: '100%' }}>
        <thead>
          <tr>
            <th>{intl.get('self_employment_summary.box')}</th>
            <th style={{ textAlign: 'right' }}>
              {intl.get('self_employment_summary.amount')}
            </th>
            <th style={{ textAlign: 'right' }}>
              {intl.get('self_employment_summary.allowable')}
            </th>
            <th style={{ textAlign: 'right' }}>
              {intl.get('self_employment_summary.disallowable')}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th colSpan={4}>{intl.get('self_employment_summary.income')}</th>
          </tr>
          <BoxRows boxes={income} layout={layout} summary={summary} />
          <tr>
            <th colSpan={4}>{intl.get('self_employment_summary.expenses')}</th>
          </tr>
          <BoxRows boxes={expenses} layout={layout} summary={summary} />
          <tr>
            <td>{intl.get('self_employment_summary.capital_allowances')}</td>
            <td
              colSpan={3}
              className={Classes.TEXT_MUTED}
              style={{ textAlign: 'right', whiteSpace: 'normal' }}
            >
              {intl.get('self_employment_summary.capital_allowances_note')}
            </td>
          </tr>
        </tbody>
      </HTMLTable>

      <UncategorisedSection
        accounts={summary.uncategorised}
        summary={summary}
      />
    </>
  );
}

/**
 * The self-employment summary report: income and expenses for a period within
 * one tax year, in the boxes of HMRC's self-employment pages.
 */
export function SelfEmploymentSummary() {
  const dateInputFormatter = useDateInputFormatter();
  const metadata = useCurrentOrganizationMetadata();
  const available = hasSelfEmploymentSummary(metadata?.businessType);
  const [period, setPeriod] = useState<SummaryPeriod>(thisTaxYearSoFar);
  const [basis, setBasis] = useState<Basis | undefined>(undefined);
  const [layout, setLayout] = useState<Layout | undefined>(undefined);

  const { data, error, isLoading } = useSelfEmploymentSummary(
    { ...period, ...(basis ? { basis } : {}) },
    { enabled: available, placeholderData: keepPreviousData, retry: false },
  );
  const shownBasis = basis ?? data?.basis;
  // Opens on the layout the summary suggests from turnover, until the user
  // picks one.
  const shownLayout = layout ?? data?.suggestedLayout;

  const changeFromDate = (date: Date | null) => {
    if (!date) return;
    setPeriod((current) =>
      clampPeriodToTaxYear(moment(date).format(DATE), current.toDate),
    );
  };
  const changeToDate = (date: Date | null) => {
    if (!date) return;
    setPeriod((current) =>
      clampPeriodToTaxYear(current.fromDate, moment(date).format(DATE)),
    );
  };

  return (
    <DashboardPageContent>
      <FinancialStatement>
        <Card style={{ margin: 16 }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <FormGroup label={intl.get('from_date')}>
              <DateInput
                {...dateInputFormatter}
                value={moment(period.fromDate).toDate()}
                onChange={changeFromDate}
                popoverProps={{ position: Position.BOTTOM, minimal: true }}
              />
            </FormGroup>
            <FormGroup label={intl.get('to_date')}>
              <DateInput
                {...dateInputFormatter}
                value={moment(period.toDate).toDate()}
                minDate={moment(period.fromDate).toDate()}
                maxDate={moment(lastDayForStart(period.fromDate)).toDate()}
                onChange={changeToDate}
                popoverProps={{ position: Position.BOTTOM, minimal: true }}
              />
            </FormGroup>
            <FormGroup label={intl.get('self_employment_summary.basis')}>
              <RadioGroup
                inline
                selectedValue={shownBasis}
                onChange={(event) =>
                  setBasis(event.currentTarget.value as Basis)
                }
              >
                <Radio
                  value="accrual"
                  label={intl.get('self_employment_summary.basis.accrual')}
                />
                <Radio
                  value="cash"
                  label={intl.get('self_employment_summary.basis.cash')}
                />
              </RadioGroup>
            </FormGroup>
            <FormGroup label={intl.get('self_employment_summary.layout')}>
              <RadioGroup
                inline
                selectedValue={shownLayout}
                onChange={(event) =>
                  setLayout(event.currentTarget.value as Layout)
                }
              >
                <Radio
                  value="short"
                  label={intl.get('self_employment_summary.layout.short')}
                />
                <Radio
                  value="full"
                  label={intl.get('self_employment_summary.layout.full')}
                />
              </RadioGroup>
            </FormGroup>
          </div>
          <p className={Classes.TEXT_MUTED}>
            {intl.get('self_employment_summary.period_hint')}
          </p>
        </Card>

        <Card style={{ margin: 16 }}>
          {metadata && !available ? (
            <NonIdealState
              title={intl.get('self_employment_summary.not_for_business_type')}
            />
          ) : error ? (
            <Callout intent={Intent.DANGER}>
              {intl.get('self_employment_summary.error')}
            </Callout>
          ) : isLoading || !data ? null : (
            <SummaryBody
              summary={data}
              layout={layout ?? data.suggestedLayout}
            />
          )}
        </Card>
      </FinancialStatement>
    </DashboardPageContent>
  );
}
