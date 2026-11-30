import {
  Button,
  ButtonGroup,
  Intent,
  NonIdealState,
  Spinner,
} from '@blueprintjs/core';
import clsx from 'classnames';
import moment from 'moment';
import React, { useMemo, useState } from 'react';
import intl from 'react-intl-universal';
import { Link } from 'react-router-dom';
import { useFilterShortcutBoxesSection } from '../components';
import { BusinessTypePromptCard } from './BusinessTypePromptCard';
import styles from './HomeDashboard.module.scss';
import {
  AgingCard,
  AttentionPills,
  BankAccountsCard,
  CashCard,
  IncomeExpenseCard,
  KpiTiles,
  OverdueInvoicesCard,
  RecentActivityCard,
  TopExpensesCard,
  TopItemsCard,
  VatCard,
} from './sections';
import { DashboardPeriod, comparePeriod, moneyFormatter } from './utils';
import type { HomepageSectionOption } from '@/constants/types';
import type { DashboardSummary } from '@/hooks/query/dashboard';
import { useShowsVat } from '@/components/Organization';
import {
  AbilitySubject,
  AuditLogAction,
  SaleInvoiceAction,
} from '@/constants/abilityOption';
import {
  accountsPayable,
  accountsReceivable,
  financialAccounting,
  productsServices,
} from '@/constants/homepageOptions';
import { useAbilityContext } from '@/hooks';
import {
  useAuthenticatedAccount,
  useCurrentOrganizationName,
  useDashboardSummary,
} from '@/hooks/query';
import { financialYearPeriods } from '@/utils/financial-year';

const PERIODS: DashboardPeriod[] = ['month', 'quarter', 'year'];
const PERIOD_STORAGE_KEY = 'home-dashboard-period';
const SHORTCUT_LINKS = [
  '/invoices',
  '/bills',
  '/customers',
  '/expenses',
  '/financial-reports',
  '/items',
];

/**
 * A proxy error page or a mismatched server can hand back a body of the
 * wrong shape; treat that as a failed load instead of crashing the shell.
 */
function isCompleteSummary(
  summary: DashboardSummary | undefined,
): summary is DashboardSummary {
  return (
    !!summary &&
    Array.isArray(summary.months) &&
    summary.months.length > 0 &&
    !!summary.cash &&
    Array.isArray(summary.cash.history) &&
    !!summary.receivables &&
    !!summary.payables &&
    !!summary.vat
  );
}

function readStoredPeriod(): DashboardPeriod {
  try {
    const stored = window.localStorage.getItem(PERIOD_STORAGE_KEY);
    return PERIODS.includes(stored as DashboardPeriod)
      ? (stored as DashboardPeriod)
      : 'year';
  } catch {
    return 'year';
  }
}

function greetingKey(hour: number) {
  if (hour < 12) return 'home_dashboard.greeting.morning';
  if (hour < 18) return 'home_dashboard.greeting.afternoon';
  return 'home_dashboard.greeting.evening';
}

function financialYearLabel(
  asOf: moment.Moment,
  startMonth: number,
  startDay: number,
) {
  const { thisFinancialYear } = financialYearPeriods(
    { startMonth, startDay },
    asOf.format('YYYY-MM-DD'),
  );
  const start = moment(thisFinancialYear.fromDate);
  const end = moment(thisFinancialYear.toDate);
  return start.year() === end.year()
    ? `${start.year()}`
    : `${start.year()}/${end.format('YY')}`;
}

/**
 * One sentence on what most needs doing, or reassurance that nothing does.
 * A business that is not VAT registered hears nothing about VAT.
 */
function headline(summary: DashboardSummary, showsVat: boolean) {
  const { receivables, vat, asOfDate } = summary;
  const periodEndsIn = moment(vat.toDate).diff(moment(asOfDate), 'days');
  const parts = [];

  if (showsVat && vat.hasActivity && periodEndsIn <= 7) {
    parts.push(
      periodEndsIn === 0
        ? intl.get('home_dashboard.headline.vat_today')
        : intl.get('home_dashboard.headline.vat_soon', { days: periodEndsIn }),
    );
  }
  if (receivables.overdueCount > 0) {
    parts.push(
      intl.get('home_dashboard.headline.overdue', {
        count: receivables.overdueCount,
      }),
    );
  }
  return parts.length
    ? parts.join(' ')
    : intl.get('home_dashboard.headline.clear');
}

function Shortcuts() {
  const sections: HomepageSectionOption[] = useFilterShortcutBoxesSection([
    ...accountsReceivable,
    ...accountsPayable,
    ...financialAccounting,
    ...productsServices,
  ]);
  const shortcuts = sections
    .flatMap(({ sectionTitle, shortcuts }) =>
      shortcuts.map((shortcut) => ({ ...shortcut, sectionTitle })),
    )
    .filter((shortcut) => SHORTCUT_LINKS.includes(shortcut.link))
    .sort(
      (a, b) => SHORTCUT_LINKS.indexOf(a.link) - SHORTCUT_LINKS.indexOf(b.link),
    );

  if (shortcuts.length === 0) return null;

  return (
    <section className={styles.card} aria-labelledby="home-dashboard-shortcuts">
      <div className={styles.cardHead}>
        <div>
          <h2 id="home-dashboard-shortcuts">
            {intl.get('home_dashboard.shortcuts.title')}
          </h2>
        </div>
      </div>
      <ul className={styles.shortcuts}>
        {shortcuts.map((shortcut) => (
          <li key={shortcut.link}>
            <Link to={shortcut.link}>
              {shortcut.title}
              <span>{shortcut.sectionTitle}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The home dashboard: what needs attention, how the business is doing, and
 * where the money is. Figures come from `GET /api/dashboard/summary`.
 */
export function HomeDashboard() {
  const { data: summary, isLoading, isError, refetch } = useDashboardSummary();
  const { data: account } = useAuthenticatedAccount();
  const organizationName = useCurrentOrganizationName();
  const ability = useAbilityContext();
  // Not VAT registered: no VAT card, and no VAT in the headline or pills.
  const showsVat = useShowsVat();
  const [period, setPeriodState] = useState<DashboardPeriod>(readStoredPeriod);

  const setPeriod = (next: DashboardPeriod) => {
    setPeriodState(next);
    try {
      window.localStorage.setItem(PERIOD_STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable (private mode); the choice just won't stick.
    }
  };
  const comparison = useMemo(
    () =>
      isCompleteSummary(summary) &&
      comparePeriod(
        summary.months,
        period,
        summary.asOfDate,
        summary.fiscalYearStartMonth,
        summary.fiscalYearStartDay ?? 1,
        summary.financialYearToDate,
      ),
    [summary, period],
  );
  const money = useMemo(
    () => moneyFormatter(summary?.currencyCode ?? ''),
    [summary?.currencyCode],
  );

  if (isLoading) {
    return (
      <div className={styles.root}>
        <NonIdealState
          icon={<Spinner size={32} />}
          title={intl.get('home_dashboard.loading')}
        />
      </div>
    );
  }
  if (isError || !isCompleteSummary(summary) || !comparison) {
    return (
      <div className={styles.root}>
        <NonIdealState
          icon="error"
          title={intl.get('home_dashboard.error.title')}
          description={intl.get('home_dashboard.error.description')}
          action={
            <Button onClick={() => refetch()}>
              {intl.get('home_dashboard.error.retry')}
            </Button>
          }
        />
        <Shortcuts />
      </div>
    );
  }

  const now = moment();
  const canViewActivity = ability.can(
    AuditLogAction.View,
    AbilitySubject.AuditLog,
  );
  const canCreateInvoice = ability.can(
    SaleInvoiceAction.Create,
    AbilitySubject.Invoice,
  );
  const asOf = moment(summary.asOfDate);

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>
            {[
              organizationName,
              intl.get('home_dashboard.financial_year', {
                year: financialYearLabel(
                  asOf,
                  summary.fiscalYearStartMonth,
                  summary.fiscalYearStartDay ?? 1,
                ),
              }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
          <h1 className={styles.greeting}>
            {account?.firstName
              ? intl.get(greetingKey(now.hour()), { name: account.firstName })
              : intl.get(`${greetingKey(now.hour())}_anonymous`)}
          </h1>
          <p className={styles.lede}>
            {asOf.format('dddd D MMMM YYYY')}. {headline(summary, showsVat)}
          </p>
        </div>
        <div className={styles.controls}>
          <ButtonGroup aria-label={intl.get('home_dashboard.period.label')}>
            {PERIODS.map((p) => (
              <Button
                key={p}
                active={p === period}
                aria-pressed={p === period}
                onClick={() => setPeriod(p)}
              >
                {intl.get(`home_dashboard.period.${p}`)}
              </Button>
            ))}
          </ButtonGroup>
          {canCreateInvoice && (
            <Link
              className={clsx('bp4-button', `bp4-intent-${Intent.PRIMARY}`)}
              to="/invoices/new"
            >
              {intl.get('home_dashboard.new_invoice')}
            </Link>
          )}
        </div>
      </header>

      <BusinessTypePromptCard />

      <AttentionPills summary={summary} money={money} showsVat={showsVat} />

      <section
        className={styles.grid}
        aria-label={intl.get('home_dashboard.kpi.label')}
      >
        <KpiTiles
          summary={summary}
          comparison={comparison}
          period={period}
          money={money}
        />
      </section>

      <section className={styles.grid}>
        <IncomeExpenseCard
          summary={summary}
          comparison={comparison}
          money={money}
          wide={!showsVat}
        />
        {showsVat && <VatCard summary={summary} money={money} />}
      </section>

      <section className={styles.grid}>
        <CashCard summary={summary} money={money} />
        <AgingCard summary={summary} money={money} />
      </section>

      <section className={styles.grid}>
        <TopExpensesCard summary={summary} money={money} />
        <TopItemsCard summary={summary} money={money} />
        <BankAccountsCard summary={summary} money={money} />
      </section>

      <section className={styles.grid}>
        <OverdueInvoicesCard
          summary={summary}
          money={money}
          wide={!canViewActivity}
        />
        {canViewActivity && <RecentActivityCard />}
      </section>

      <Shortcuts />
    </div>
  );
}
