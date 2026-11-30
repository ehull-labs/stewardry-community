import { Button } from '@blueprintjs/core';
import clsx from 'classnames';
import moment from 'moment';
import React, { useMemo, useState } from 'react';
import intl from 'react-intl-universal';
import { Link } from 'react-router-dom';
import {
  CashChart,
  IncomeExpenseChart,
  Sparkline,
  TipRow,
  useChartTooltip,
} from './charts';
import styles from './HomeDashboard.module.scss';
import {
  DashboardPeriod,
  MoneyFormatter,
  PeriodComparison,
  moneyFormatter,
  percentChange,
  toActivityRows,
} from './utils';
import type {
  AgingBucketKey,
  DashboardAgingBucket,
  DashboardSummary,
} from '@/hooks/query/dashboard';
import { useAuditLogsQuery } from '@/hooks/query/audit-logs';

const AGING_COLORS: Record<AgingBucketKey, string> = {
  current: '--dash-age-0',
  '1-30': '--dash-age-1',
  '31-60': '--dash-age-2',
  '61-90': '--dash-age-3',
  '90+': '--dash-age-4',
};

function CardHead({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={styles.cardHead}>
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function CardLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link className={styles.link} to={to}>
      {children} →
    </Link>
  );
}

function Delta({ value, suffix }: { value: number | null; suffix: string }) {
  if (value === null || !Number.isFinite(value)) return null;
  const up = value >= 0;
  return (
    <>
      <span className={clsx(styles.delta, up ? styles.up : styles.down)}>
        {up ? '▲' : '▼'} {Math.abs(value).toFixed(1)}%
      </span>
      {suffix}
    </>
  );
}

// ---- attention -------------------------------------------------------------

export function AttentionPills({
  summary,
  money,
  showsVat,
}: {
  summary: DashboardSummary;
  money: MoneyFormatter;
  /** False for a business that is not VAT registered: no VAT pills. */
  showsVat: boolean;
}) {
  const { receivables, payables, cash, vat, asOfDate } = summary;
  const vatDays = moment(vat.dueDate).diff(moment(asOfDate), 'days');
  const periodEndsIn = moment(vat.toDate).diff(moment(asOfDate), 'days');

  const pills = [
    receivables.overdueCount > 0 && {
      tone: styles.crit,
      icon: '!',
      to: '/invoices',
      text: intl.get('home_dashboard.attention.overdue_invoices', {
        count: receivables.overdueCount,
      }),
      detail: money.exact(receivables.overdueAmount),
    },
    payables.dueSoonCount > 0 && {
      tone: styles.warn,
      icon: String(payables.dueSoonCount),
      to: '/bills',
      text: intl.get('home_dashboard.attention.bills_due', {
        count: payables.dueSoonCount,
      }),
      detail: money.exact(payables.dueSoonAmount),
    },
    showsVat &&
      vat.hasActivity &&
      periodEndsIn <= 7 && {
        tone: styles.warn,
        icon: '%',
        to: '/financial-reports/sales-tax-liability-summary',
        text:
          periodEndsIn === 0
            ? intl.get('home_dashboard.attention.vat_period_ends_today')
            : intl.get('home_dashboard.attention.vat_period_ends', {
                days: periodEndsIn,
              }),
        detail: intl.get('home_dashboard.attention.vat_return_due', {
          date: moment(vat.dueDate).format('D MMM'),
        }),
      },
    showsVat &&
      vat.hasActivity &&
      periodEndsIn > 7 &&
      vatDays <= 14 && {
        tone: styles.warn,
        icon: '%',
        to: '/financial-reports/sales-tax-liability-summary',
        text: intl.get('home_dashboard.attention.vat_due', { days: vatDays }),
        detail: money.exact(vat.netTax),
      },
    cash.uncategorizedCount > 0 && {
      tone: styles.info,
      icon: String(cash.uncategorizedCount),
      to: '/cashflow-accounts',
      text: intl.get('home_dashboard.attention.uncategorized', {
        count: cash.uncategorizedCount,
      }),
    },
    receivables.draftCount > 0 && {
      tone: styles.info,
      icon: String(receivables.draftCount),
      to: '/invoices',
      text: intl.get('home_dashboard.attention.drafts', {
        count: receivables.draftCount,
      }),
    },
  ].filter(Boolean) as {
    tone: string;
    icon: string;
    to: string;
    text: string;
    detail?: string;
  }[];

  return (
    <ul
      className={styles.attention}
      aria-label={intl.get('home_dashboard.attention.label')}
    >
      {pills.length === 0 ? (
        <li>
          <span className={clsx(styles.pill, styles.good)}>
            <span className={styles.pillIcon}>✓</span>
            <b>{intl.get('home_dashboard.attention.all_clear')}</b>
          </span>
        </li>
      ) : (
        pills.map((pill) => (
          <li key={pill.text}>
            <Link className={clsx(styles.pill, pill.tone)} to={pill.to}>
              <span className={styles.pillIcon} aria-hidden="true">
                {pill.icon}
              </span>
              <b>{pill.text}</b>
              {pill.detail && <span>· {pill.detail}</span>}
            </Link>
          </li>
        ))
      )}
    </ul>
  );
}

// ---- KPI tiles -------------------------------------------------------------

export function KpiTiles({
  summary,
  comparison,
  period,
  money,
}: {
  summary: DashboardSummary;
  comparison: PeriodComparison;
  period: DashboardPeriod;
  money: MoneyFormatter;
}) {
  const { cash, receivables, payables, months } = summary;
  const { current, previous } = comparison;
  const monthAgo = cash.history[Math.max(cash.history.length - 31, 0)]?.balance;
  const cashChange = percentChange(cash.balance, monthAgo);
  const margin = current.income
    ? (current.netProfit / current.income) * 100
    : null;
  const recent = months.slice(-12);
  const [whole, pence] = money.exact(cash.balance).split(/(?=[.,]\d{2}$)/);
  const vsLabel = intl.get(`home_dashboard.kpi.vs_${period}`);
  const net = receivables.total - payables.total;

  return (
    <>
      <article className={clsx(styles.card, styles.kpi, styles.span3)}>
        <div className={styles.kpiLabel}>
          {intl.get('home_dashboard.kpi.cash')}
        </div>
        <div className={styles.kpiValue}>
          {whole}
          {pence && <small>{pence}</small>}
        </div>
        <div className={styles.kpiMeta}>
          <Delta
            value={cashChange}
            suffix={intl.get('home_dashboard.kpi.vs_30_days')}
          />
        </div>
        <Sparkline
          values={cash.history.map((p) => p.balance)}
          color="--dash-s3"
          label={intl.get('home_dashboard.kpi.cash_trend')}
        />
      </article>

      <article className={clsx(styles.card, styles.kpi, styles.span3)}>
        <div className={styles.kpiLabel}>
          {intl.get('home_dashboard.kpi.income')}
          <span>{intl.get(`home_dashboard.period.${period}`)}</span>
        </div>
        <div className={styles.kpiValue}>{money.whole(current.income)}</div>
        <div className={styles.kpiMeta}>
          <Delta
            value={percentChange(current.income, previous.income)}
            suffix={vsLabel}
          />
        </div>
        <Sparkline
          values={recent.map((m) => m.income)}
          color="--dash-s1"
          label={intl.get('home_dashboard.kpi.income_trend')}
        />
      </article>

      <article className={clsx(styles.card, styles.kpi, styles.span3)}>
        <div className={styles.kpiLabel}>
          {intl.get('home_dashboard.kpi.net_profit')}
          <span>{intl.get(`home_dashboard.period.${period}`)}</span>
        </div>
        <div className={styles.kpiValue}>{money.whole(current.netProfit)}</div>
        <div className={styles.kpiMeta}>
          <Delta
            value={percentChange(current.netProfit, previous.netProfit)}
            suffix={vsLabel}
          />
          {margin !== null && (
            <span>
              {intl.get('home_dashboard.kpi.margin', {
                margin: margin.toFixed(1),
              })}
            </span>
          )}
        </div>
        <Sparkline
          values={recent.map((m) => m.netProfit)}
          color="--dash-s3"
          label={intl.get('home_dashboard.kpi.net_profit_trend')}
        />
      </article>

      <article className={clsx(styles.card, styles.kpi, styles.span3)}>
        <div className={styles.kpiLabel}>
          {intl.get('home_dashboard.kpi.owed')}
        </div>
        <div className={styles.kpiValue}>
          {money.whole(receivables.total)}{' '}
          <small>/ {money.whole(payables.total)}</small>
        </div>
        <div className={styles.kpiMeta}>
          {intl.get('home_dashboard.kpi.open_documents', {
            invoices: receivables.count,
            bills: payables.count,
          })}
        </div>
        {receivables.total + payables.total > 0 && (
          <div className={styles.meter} aria-hidden="true">
            <i
              style={{ flex: receivables.total, background: 'var(--dash-s1)' }}
            />
            <i style={{ flex: payables.total, background: 'var(--dash-s2)' }} />
          </div>
        )}
        <div className={styles.kpiMeta}>
          {net >= 0
            ? intl.get('home_dashboard.kpi.net_in_favour', {
                amount: money.whole(net),
              })
            : intl.get('home_dashboard.kpi.net_against', {
                amount: money.whole(-net),
              })}
        </div>
      </article>
    </>
  );
}

// ---- income and expenses ---------------------------------------------------

export function IncomeExpenseCard({
  summary,
  comparison,
  money,
  wide = false,
}: {
  summary: DashboardSummary;
  comparison: PeriodComparison;
  money: MoneyFormatter;
  /** Takes the whole row when there is no VAT card beside it. */
  wide?: boolean;
}) {
  const [showTable, setShowTable] = useState(false);
  const months = summary.months.slice(-12);
  const range = (m: string) => moment(m, 'YYYY-MM').format('MMMM YYYY');
  const labels = {
    income: intl.get('home_dashboard.income'),
    expenses: intl.get('home_dashboard.expenses'),
    netProfit: intl.get('home_dashboard.net_profit'),
    chart: intl.get('home_dashboard.income_expenses.chart'),
  };

  return (
    <article className={clsx(styles.card, wide ? styles.span12 : styles.span8)}>
      <CardHead
        title={intl.get('home_dashboard.income_expenses.title')}
        subtitle={intl.get('home_dashboard.income_expenses.subtitle', {
          from: range(months[0].month),
          to: range(months[months.length - 1].month),
        })}
        action={
          <div className={styles.legend}>
            <span>
              <i
                className={styles.swatch}
                style={{ background: 'var(--dash-s1)' }}
              />
              {labels.income}
            </span>
            <span>
              <i
                className={styles.swatch}
                style={{ background: 'var(--dash-s2)' }}
              />
              {labels.expenses}
            </span>
            <span>
              <i
                className={styles.swatchLine}
                style={{ background: 'var(--dash-s3)' }}
              />
              {labels.netProfit}
            </span>
          </div>
        }
      />
      <IncomeExpenseChart
        months={months}
        highlightFrom={comparison.from}
        money={money}
        labels={labels}
      />
      <Button
        minimal
        small
        className={styles.tableToggle}
        onClick={() => setShowTable((v) => !v)}
        aria-expanded={showTable}
      >
        {intl.get(
          showTable ? 'home_dashboard.hide_table' : 'home_dashboard.show_table',
        )}
      </Button>
      {showTable && (
        <div className={styles.tableWrap}>
          <table className={styles.dataTable}>
            <thead>
              <tr>
                <th>{intl.get('home_dashboard.month')}</th>
                <th>{labels.income}</th>
                <th>{labels.expenses}</th>
                <th>{labels.netProfit}</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month}>
                  <td>{range(m.month)}</td>
                  <td>{money.exact(m.income)}</td>
                  <td>{money.exact(m.expenses)}</td>
                  <td>{money.exact(m.netProfit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

// ---- VAT -------------------------------------------------------------------

export function VatCard({
  summary,
  money,
}: {
  summary: DashboardSummary;
  money: MoneyFormatter;
}) {
  const { vat, asOfDate } = summary;
  const from = moment(vat.fromDate);
  const due = moment(vat.dueDate);
  const today = moment(asOfDate);
  const days = due.diff(today, 'days');
  const progress =
    Math.min(
      Math.max(today.diff(from, 'days') / due.diff(from, 'days'), 0),
      1,
    ) * 100;
  const short = (d: moment.Moment) => d.format('D MMM');

  return (
    <article className={clsx(styles.card, styles.span4, styles.vat)}>
      <CardHead
        title={intl.get('home_dashboard.vat.title')}
        subtitle={intl.get('home_dashboard.vat.subtitle', {
          from: from.format('D MMM'),
          to: moment(vat.toDate).format('D MMM YYYY'),
        })}
        action={
          <span
            className={clsx(styles.tag, days <= 14 ? styles.crit : styles.warn)}
          >
            {intl.get('home_dashboard.vat.due_in', { days })}
          </span>
        }
      />
      {vat.hasActivity ? (
        <>
          <div className={styles.vatFigure}>
            <strong>{money.exact(Math.abs(vat.netTax))}</strong>
            {vat.netTax >= 0
              ? intl.get('home_dashboard.vat.to_pay')
              : intl.get('home_dashboard.vat.to_reclaim')}
          </div>
          <div className={styles.timeline} aria-hidden="true">
            <div className={styles.timelineTrack} />
            <div
              className={styles.timelineFill}
              style={{ width: `${progress}%` }}
            />
            <div
              className={styles.timelineDot}
              style={{ left: `${progress}%` }}
            />
            <span className={styles.timelineMark} style={{ left: '0%' }}>
              {short(from)}
            </span>
            {progress > 12 && progress < 88 && (
              <span
                className={styles.timelineMark}
                style={{ left: `${progress}%` }}
              >
                {intl.get('home_dashboard.today')}
              </span>
            )}
            <span className={styles.timelineMark} style={{ left: '100%' }}>
              {short(due)}
            </span>
          </div>
          <div className={styles.boxes}>
            <span className={styles.box}>Box 1</span>
            <span>{intl.get('home_dashboard.vat.box1')}</span>
            <span className={styles.boxAmount}>
              {money.exact(vat.outputTax)}
            </span>
            <span className={styles.box}>Box 4</span>
            <span>{intl.get('home_dashboard.vat.box4')}</span>
            <span className={styles.boxAmount}>
              {money.exact(vat.inputTax)}
            </span>
            <span className={clsx(styles.box, styles.boxTotal)}>Box 5</span>
            <span className={styles.boxTotal}>
              {intl.get('home_dashboard.vat.box5')}
            </span>
            <span className={clsx(styles.boxAmount, styles.boxTotal)}>
              {money.exact(vat.netTax)}
            </span>
            <span className={styles.box}>Box 6</span>
            <span>{intl.get('home_dashboard.vat.box6')}</span>
            <span className={styles.boxAmount}>
              {money.exact(vat.salesExcludingTax)}
            </span>
          </div>
        </>
      ) : (
        <p className={styles.empty}>{intl.get('home_dashboard.vat.none')}</p>
      )}
      <CardLink to="/financial-reports/sales-tax-liability-summary">
        {intl.get('home_dashboard.vat.report')}
      </CardLink>
    </article>
  );
}

// ---- cash ------------------------------------------------------------------

export function CashCard({
  summary,
  money,
}: {
  summary: DashboardSummary;
  money: MoneyFormatter;
}) {
  const forecastEnd = summary.cash.forecast[summary.cash.forecast.length - 1];

  return (
    <article className={clsx(styles.card, styles.span7)}>
      <CardHead
        title={intl.get('home_dashboard.cash.title')}
        subtitle={intl.get('home_dashboard.cash.subtitle')}
        action={
          <div className={styles.legend}>
            <span>
              <i
                className={styles.swatchLine}
                style={{ background: 'var(--dash-s3)' }}
              />
              {intl.get('home_dashboard.cash.balance')}
            </span>
            <span>
              <i className={styles.swatchDash} />
              {intl.get('home_dashboard.cash.forecast')}
            </span>
          </div>
        }
      />
      <CashChart
        history={summary.cash.history}
        forecast={summary.cash.forecast}
        money={money}
        labels={{
          chart: intl.get('home_dashboard.cash.chart'),
          balance: intl.get('home_dashboard.cash.balance'),
          forecast: intl.get('home_dashboard.cash.forecast'),
          today: intl.get('home_dashboard.today'),
          by: (amount) =>
            intl.get('home_dashboard.cash.forecast_by', {
              amount,
              date: moment(forecastEnd.date).format('D MMM'),
            }),
        }}
      />
    </article>
  );
}

// ---- aging -----------------------------------------------------------------

function AgingStack({
  label,
  total,
  aging,
  scale,
  money,
  show,
  hide,
}: {
  label: string;
  total: number;
  aging: DashboardAgingBucket[];
  scale: number;
  money: MoneyFormatter;
  show: ReturnType<typeof useChartTooltip>['show'];
  hide: () => void;
}) {
  return (
    <div className={styles.agingRow}>
      <div className={styles.agingTop}>
        <span>{label}</span>
        <b>{money.whole(total)}</b>
      </div>
      {total > 0 && (
        <div
          className={styles.stack}
          style={{ width: `${(total / scale) * 100}%` }}
        >
          {aging
            .filter((b) => b.amount > 0)
            .map((b) => (
              <i
                key={b.key}
                style={{
                  flex: b.amount,
                  background: `var(${AGING_COLORS[b.key]})`,
                }}
                onMouseMove={(e) =>
                  show(
                    e,
                    <>
                      <div className={styles.tipTitle}>{label}</div>
                      <TipRow
                        color={AGING_COLORS[b.key]}
                        label={intl.get(`home_dashboard.aging.${b.key}`)}
                        value={money.exact(b.amount)}
                      />
                      <TipRow
                        label={intl.get('home_dashboard.aging.share')}
                        value={`${Math.round((b.amount / total) * 100)}%`}
                      />
                    </>,
                  )
                }
                onMouseLeave={hide}
              />
            ))}
        </div>
      )}
    </div>
  );
}

export function AgingCard({
  summary,
  money,
}: {
  summary: DashboardSummary;
  money: MoneyFormatter;
}) {
  const { receivables, payables } = summary;
  const { show, hide, node } = useChartTooltip();
  const scale = Math.max(receivables.total, payables.total, 1);
  const payableByKey = new Map(payables.aging.map((b) => [b.key, b.amount]));

  return (
    <article className={clsx(styles.card, styles.span5)}>
      <CardHead
        title={intl.get('home_dashboard.aging.title')}
        subtitle={intl.get('home_dashboard.aging.subtitle')}
        action={
          <CardLink to="/financial-reports/receivable-aging-summary">
            {intl.get('home_dashboard.aging.report')}
          </CardLink>
        }
      />
      <AgingStack
        label={intl.get('home_dashboard.aging.owed_to_you')}
        total={receivables.total}
        aging={receivables.aging}
        scale={scale}
        money={money}
        show={show}
        hide={hide}
      />
      <AgingStack
        label={intl.get('home_dashboard.aging.you_owe')}
        total={payables.total}
        aging={payables.aging}
        scale={scale}
        money={money}
        show={show}
        hide={hide}
      />
      <div className={styles.agingCaption}>
        {intl.get('home_dashboard.aging.caption')}
      </div>
      <div className={styles.agingLegend}>
        {receivables.aging.map((b) => (
          <div key={b.key}>
            <span className={styles.legendKey}>
              <i
                className={styles.swatch}
                style={{ background: `var(${AGING_COLORS[b.key]})` }}
              />
              {intl.get(`home_dashboard.aging.${b.key}`)}
            </span>
            <strong>{money.whole(b.amount)}</strong>
            <span>
              {payableByKey.get(b.key)
                ? money.whole(payableByKey.get(b.key) ?? 0)
                : '—'}
            </span>
          </div>
        ))}
      </div>
      {node}
    </article>
  );
}

// ---- ranked bars -----------------------------------------------------------

function RankedBars({
  rows,
  color,
  money,
  empty,
}: {
  rows: { id: number; name: string; amount: number; note?: string }[];
  color: string;
  money: MoneyFormatter;
  empty: string;
}) {
  if (rows.length === 0) return <p className={styles.empty}>{empty}</p>;
  const max = Math.max(...rows.map((r) => r.amount));

  return (
    <ul className={styles.bars}>
      {rows.map((row) => (
        <li key={row.id} className={styles.bar}>
          <span className={styles.barName} title={row.name}>
            {row.name}
          </span>
          <span className={styles.barValue}>{money.whole(row.amount)}</span>
          <span className={styles.barTrack} aria-hidden="true">
            <i
              style={{
                width: `${(row.amount / max) * 100}%`,
                background: `var(${color})`,
              }}
            />
          </span>
          {row.note && <span className={styles.barNote}>{row.note}</span>}
        </li>
      ))}
    </ul>
  );
}

export function TopExpensesCard({
  summary,
  money,
}: {
  summary: DashboardSummary;
  money: MoneyFormatter;
}) {
  return (
    <article className={clsx(styles.card, styles.span4)}>
      <CardHead
        title={intl.get('home_dashboard.expenses_card.title')}
        subtitle={intl.get('home_dashboard.expenses_card.subtitle', {
          month: moment(summary.asOfDate).format('MMMM'),
        })}
      />
      <RankedBars
        rows={summary.topExpenses}
        color="--dash-s2"
        money={money}
        empty={intl.get('home_dashboard.expenses_card.empty')}
      />
    </article>
  );
}

export function TopItemsCard({
  summary,
  money,
}: {
  summary: DashboardSummary;
  money: MoneyFormatter;
}) {
  const rows = summary.topItems.map((item) => ({
    ...item,
    note: intl.get('home_dashboard.items_card.quantity', {
      quantity: Number(item.quantity.toFixed(2)),
    }),
  }));
  return (
    <article className={clsx(styles.card, styles.span4)}>
      <CardHead
        title={intl.get('home_dashboard.items_card.title')}
        subtitle={intl.get('home_dashboard.items_card.subtitle')}
        action={
          <CardLink to="/financial-reports/sales-by-items">
            {intl.get('home_dashboard.items_card.report')}
          </CardLink>
        }
      />
      <RankedBars
        rows={rows}
        color="--dash-s1"
        money={money}
        empty={intl.get('home_dashboard.items_card.empty')}
      />
    </article>
  );
}

// ---- bank accounts ---------------------------------------------------------

export function BankAccountsCard({
  summary,
  money,
}: {
  summary: DashboardSummary;
  money: MoneyFormatter;
}) {
  const { accounts } = summary.cash;

  return (
    <article className={clsx(styles.card, styles.span4)}>
      <CardHead
        title={intl.get('home_dashboard.bank.title')}
        subtitle={intl.get('home_dashboard.bank.subtitle')}
        action={
          <CardLink to="/cashflow-accounts">
            {intl.get('home_dashboard.bank.link')}
          </CardLink>
        }
      />
      {accounts.length === 0 ? (
        <p className={styles.empty}>{intl.get('home_dashboard.bank.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {accounts.map((account) => (
            <li key={account.id} className={styles.row}>
              <Link
                className={styles.rowName}
                to={`/cashflow-accounts/${account.id}/transactions`}
              >
                {account.name}
              </Link>
              <span className={styles.rowMeta}>
                {account.uncategorizedCount > 0 ? (
                  <span className={clsx(styles.tag, styles.warn)}>
                    {intl.get('home_dashboard.bank.to_categorise', {
                      count: account.uncategorizedCount,
                    })}
                  </span>
                ) : (
                  intl.get(`home_dashboard.bank.type_${account.accountType}`)
                )}
              </span>
              <span className={styles.rowAmount}>
                {moneyFormatter(account.currencyCode).exact(account.balance)}
              </span>
            </li>
          ))}
          <li className={styles.row}>
            <span className={styles.rowMeta}>
              {intl.get('home_dashboard.bank.total')}
            </span>
            <span className={styles.rowAmount}>
              {money.exact(summary.cash.balance)}
            </span>
          </li>
        </ul>
      )}
    </article>
  );
}

// ---- overdue invoices ------------------------------------------------------

export function OverdueInvoicesCard({
  summary,
  money,
  wide,
}: {
  summary: DashboardSummary;
  money: MoneyFormatter;
  wide: boolean;
}) {
  const { overdueInvoices } = summary.receivables;

  return (
    <article className={clsx(styles.card, wide ? styles.span12 : styles.span7)}>
      <CardHead
        title={intl.get('home_dashboard.overdue.title')}
        subtitle={intl.get('home_dashboard.overdue.subtitle')}
        action={
          <CardLink to="/invoices">
            {intl.get('home_dashboard.overdue.link')}
          </CardLink>
        }
      />
      {overdueInvoices.length === 0 ? (
        <p className={styles.empty}>
          {intl.get('home_dashboard.overdue.empty')}
        </p>
      ) : (
        <ul className={styles.list}>
          {overdueInvoices.map((invoice) => (
            <li key={invoice.id} className={styles.row}>
              <span className={styles.rowName}>
                {invoice.invoiceNo} · {invoice.customerName}
              </span>
              <span className={styles.rowMeta}>
                <span
                  className={clsx(
                    styles.tag,
                    invoice.overdueDays > 30 ? styles.crit : styles.warn,
                  )}
                >
                  {intl.get('home_dashboard.overdue.days_late', {
                    days: invoice.overdueDays,
                  })}
                </span>
                {intl.get('home_dashboard.overdue.due_on', {
                  date: moment(invoice.dueDate).format('D MMM YYYY'),
                })}
              </span>
              <span className={styles.rowAmount}>
                {money.exact(invoice.dueAmount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

// ---- recent activity -------------------------------------------------------

export function RecentActivityCard() {
  const { data, isLoading } = useAuditLogsQuery({ page: 1, pageSize: 5 });
  const logs = useMemo(() => toActivityRows(data?.data), [data]);

  return (
    <article className={clsx(styles.card, styles.span5)}>
      <CardHead
        title={intl.get('home_dashboard.activity.title')}
        subtitle={intl.get('home_dashboard.activity.subtitle')}
        action={
          <CardLink to="/financial-reports/audit-log">
            {intl.get('home_dashboard.activity.link')}
          </CardLink>
        }
      />
      {!isLoading && logs.length === 0 ? (
        <p className={styles.empty}>
          {intl.get('home_dashboard.activity.empty')}
        </p>
      ) : (
        <ul className={styles.list}>
          {logs.map((log) => (
            <li key={log.id} className={styles.activity}>
              <span className={styles.avatar} aria-hidden="true">
                {initials(log.subject)}
              </span>
              <span className={styles.rowName}>{log.summary}</span>
              <span className={styles.rowMeta}>
                {[
                  log.userName
                    ? intl.get('home_dashboard.activity.by', {
                        action: log.action,
                        user: log.userName,
                      })
                    : log.action,
                  log.createdAt && moment(log.createdAt).fromNow(),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** "SaleInvoice" -> "SI", "Bill" -> "BI". */
function initials(subject: string = '') {
  const capitals = subject.match(/[A-Z]/g) ?? [];
  return (capitals.length > 1 ? capitals.join('') : subject.slice(0, 2))
    .slice(0, 3)
    .toUpperCase();
}
