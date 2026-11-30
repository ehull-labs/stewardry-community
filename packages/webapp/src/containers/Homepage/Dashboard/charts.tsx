import moment from 'moment';
import React, {
  ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import styles from './HomeDashboard.module.scss';
import { MoneyFormatter, niceTicks } from './utils';
import type {
  DashboardBalancePoint,
  DashboardMonth,
} from '@/hooks/query/dashboard';

// ---- shared plumbing -------------------------------------------------------

/**
 * Tracks an element's content width so SVG charts can be drawn at 1:1 scale.
 */
function useElementWidth<T extends HTMLElement>(fallback = 600) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth || fallback);

    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.round(entry.contentRect.width) || fallback);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fallback]);

  return [ref, width] as const;
}

interface TooltipState {
  x: number;
  y: number;
  content: ReactNode;
}

/**
 * A single cursor-following tooltip rendered into <body>, so card overflow
 * and stacking contexts can't clip it.
 */
export function useChartTooltip() {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });

  const show = useCallback(
    (event: { clientX: number; clientY: number }, content: ReactNode) =>
      setTip({ x: event.clientX, y: event.clientY, content }),
    [],
  );
  const hide = useCallback(() => setTip(null), []);

  // The tooltip is fixed to the viewport, so drop it when anything scrolls.
  useEffect(() => {
    if (!tip) return;
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [tip, hide]);

  useLayoutEffect(() => {
    if (!tip || !ref.current) return;
    const { offsetWidth: w, offsetHeight: h } = ref.current;
    let left = tip.x + 14;
    let top = tip.y - h - 10;
    if (left + w > window.innerWidth - 8) left = tip.x - w - 14;
    if (top < 8) top = tip.y + 16;
    setPos({ left, top });
  }, [tip]);

  const node = tip
    ? createPortal(
        <div
          ref={ref}
          role="tooltip"
          className={styles.tooltip}
          style={{ left: pos.left, top: pos.top }}
        >
          {tip.content}
        </div>,
        document.body,
      )
    : null;

  return { show, hide, node };
}

export function TipRow({
  color,
  label,
  value,
}: {
  color?: string;
  label: ReactNode;
  value: ReactNode;
}) {
  return (
    <div className={styles.tipRow}>
      <span>
        {color && <i style={{ background: `var(${color})` }} />}
        {label}
      </span>
      <b>{value}</b>
    </div>
  );
}

// ---- sparkline -------------------------------------------------------------

export function Sparkline({
  values,
  color,
  label,
}: {
  values: number[];
  color: string;
  label: string;
}) {
  const gradientId = useId();
  if (values.length < 2) return null;

  const W = 220;
  const H = 40;
  const pad = 4;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) => pad + (i * (W - 2 * pad)) / (values.length - 1);
  const y = (v: number) =>
    H - pad - ((v - min) / (max - min || 1)) * (H - 2 * pad);
  const d = values
    .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
    .join('');
  const last = values.length - 1;

  return (
    <svg
      className={styles.spark}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={`var(${color})`} stopOpacity={0.18} />
          <stop offset="1" stopColor={`var(${color})`} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path
        d={`${d}L${x(last)} ${H}L${x(0)} ${H}Z`}
        fill={`url(#${gradientId})`}
      />
      <path
        d={d}
        fill="none"
        stroke={`var(${color})`}
        strokeWidth={2}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

// ---- income and expenses ---------------------------------------------------

interface IncomeExpenseLabels {
  income: string;
  expenses: string;
  netProfit: string;
  chart: string;
}

/**
 * Grouped income/expense bars with a net profit line, all on one money
 * axis. Months from `highlightFrom` onwards are shaded as the selected period.
 */
export function IncomeExpenseChart({
  months,
  highlightFrom,
  money,
  labels,
}: {
  months: DashboardMonth[];
  highlightFrom: string;
  money: MoneyFormatter;
  labels: IncomeExpenseLabels;
}) {
  const [ref, W] = useElementWidth<HTMLDivElement>();
  const { show, hide, node } = useChartTooltip();
  const [active, setActive] = useState<number | null>(null);

  const H = 260;
  const m = { t: 14, r: 8, b: 26, l: 52 };
  const iw = Math.max(W - m.l - m.r, 10);
  const ih = H - m.t - m.b;
  const values = months.flatMap((mo) => [mo.income, mo.expenses, mo.netProfit]);
  const ticks = niceTicks(Math.min(...values, 0), Math.max(...values, 1));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const y = (v: number) => m.t + ih - ((v - lo) / (hi - lo)) * ih;
  const band = iw / months.length;
  const bw = Math.max(3, Math.min(18, band * 0.3));
  const cx = (i: number) => m.l + band * i + band / 2;
  const zero = y(0);
  const hlIndex = Math.max(
    0,
    months.findIndex((mo) => mo.month >= highlightFrom),
  );
  const narrow = band < 34;

  const bar = (value: number, left: number) => {
    const top = y(Math.max(value, 0));
    const bottom = y(Math.min(value, 0));
    const h = Math.max(bottom - top, 0);
    if (h < 0.5) return null;
    const r = Math.min(4, h, bw / 2);
    // Round only the end away from the baseline.
    return value >= 0
      ? `M${left} ${bottom}V${top + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${bottom}Z`
      : `M${left} ${top}V${bottom - r}q0 ${r} ${r} ${r}h${bw - 2 * r}q${r} 0 ${r} ${-r}V${top}Z`;
  };
  const line = months
    .map((mo, i) => `${i ? 'L' : 'M'}${cx(i)} ${y(mo.netProfit)}`)
    .join('');
  const last = months.length - 1;

  return (
    <div className={styles.chart} ref={ref}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        height={H}
        role="img"
        aria-label={labels.chart}
        onMouseLeave={() => {
          setActive(null);
          hide();
        }}
      >
        <rect
          x={m.l + band * hlIndex}
          y={m.t}
          width={band * (months.length - hlIndex)}
          height={ih}
          rx={6}
          fill="var(--color-stewardry-parchment)"
        />
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={m.l}
              x2={W - m.r}
              y1={y(t)}
              y2={y(t)}
              className={t === 0 ? styles.baseLine : styles.gridLine}
            />
            <text
              x={m.l - 8}
              y={y(t) + 4}
              textAnchor="end"
              className={styles.axisText}
            >
              {money.compact(t)}
            </text>
          </g>
        ))}
        {active !== null && (
          <rect
            x={m.l + band * active}
            y={m.t}
            width={band}
            height={ih}
            rx={6}
            fill="var(--color-stewardry-ink)"
            fillOpacity={0.05}
          />
        )}
        {months.map((mo, i) => (
          <g key={mo.month}>
            {(!narrow || i % 2 === last % 2) && (
              <text
                x={cx(i)}
                y={H - 8}
                textAnchor="middle"
                className={styles.axisText}
              >
                {moment(mo.month, 'YYYY-MM').format('MMM')}
              </text>
            )}
            <path
              d={bar(mo.income, cx(i) - bw - 1) ?? ''}
              fill="var(--dash-s1)"
            />
            <path d={bar(mo.expenses, cx(i) + 1) ?? ''} fill="var(--dash-s2)" />
          </g>
        ))}
        <line
          x1={m.l}
          x2={W - m.r}
          y1={zero}
          y2={zero}
          className={styles.baseLine}
        />
        <path
          d={line}
          fill="none"
          stroke="var(--color-stewardry-paper)"
          strokeWidth={5}
          strokeLinejoin="round"
        />
        <path
          d={line}
          fill="none"
          stroke="var(--dash-s3)"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {months.map((mo, i) => (
          <circle
            key={mo.month}
            cx={cx(i)}
            cy={y(mo.netProfit)}
            r={i === last ? 5 : 3}
            fill="var(--dash-s3)"
            stroke="var(--color-stewardry-paper)"
            strokeWidth={2}
          />
        ))}
        <text
          x={cx(last) - bw - 6}
          y={y(months[last].netProfit) + 4}
          textAnchor="end"
          className={styles.valueLabel}
        >
          {money.whole(months[last].netProfit)}
        </text>
        {months.map((mo, i) => (
          <rect
            key={mo.month}
            x={m.l + band * i}
            y={m.t}
            width={band}
            height={ih}
            fill="transparent"
            onMouseMove={(e) => {
              setActive(i);
              show(
                e,
                <>
                  <div className={styles.tipTitle}>
                    {moment(mo.month, 'YYYY-MM').format('MMMM YYYY')}
                  </div>
                  <TipRow
                    color="--dash-s1"
                    label={labels.income}
                    value={money.exact(mo.income)}
                  />
                  <TipRow
                    color="--dash-s2"
                    label={labels.expenses}
                    value={money.exact(mo.expenses)}
                  />
                  <TipRow
                    color="--dash-s3"
                    label={labels.netProfit}
                    value={money.exact(mo.netProfit)}
                  />
                </>,
              );
            }}
          />
        ))}
      </svg>
      {node}
    </div>
  );
}

// ---- cash position ---------------------------------------------------------

/**
 * Daily cash balance with a dashed forecast continuing from today.
 */
export function CashChart({
  history,
  forecast,
  money,
  labels,
}: {
  history: DashboardBalancePoint[];
  forecast: DashboardBalancePoint[];
  money: MoneyFormatter;
  labels: {
    chart: string;
    balance: string;
    forecast: string;
    today: string;
    by: (date: string) => string;
  };
}) {
  const [ref, W] = useElementWidth<HTMLDivElement>();
  const { show, hide, node } = useChartTooltip();
  const [active, setActive] = useState<number | null>(null);
  const gradientId = useId();

  // forecast[0] is today, already the last history point.
  const points = [...history, ...forecast.slice(1)];
  const todayIndex = history.length - 1;
  const n = points.length;

  const H = 230;
  const m = { t: 22, r: 12, b: 26, l: 52 };
  const iw = Math.max(W - m.l - m.r, 10);
  const ih = H - m.t - m.b;
  const balances = points.map((p) => p.balance);
  const rawMin = Math.min(...balances);
  const rawMax = Math.max(...balances);
  const padding = (rawMax - rawMin || Math.abs(rawMax) || 1) * 0.15;
  const ticks = niceTicks(rawMin - padding, rawMax + padding, 3, false);
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const x = (i: number) => m.l + (i * iw) / Math.max(n - 1, 1);
  const y = (v: number) => m.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const path = (from: number, to: number) =>
    points
      .slice(from, to + 1)
      .map(
        (p, i) =>
          `${i ? 'L' : 'M'}${x(from + i).toFixed(1)} ${y(p.balance).toFixed(1)}`,
      )
      .join('');
  const actual = path(0, todayIndex);
  const projected = path(todayIndex, n - 1);
  const dayLabel = (i: number) => moment(points[i].date).format('D MMM');
  const axisDays = [0, Math.round(todayIndex / 2), todayIndex, n - 1];

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    // The hit area spans exactly the plot, so its box maps straight to days.
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - box.left) / box.width;
    const i = Math.max(0, Math.min(n - 1, Math.round(ratio * (n - 1))));
    setActive(i);
    show(
      e,
      <>
        <div className={styles.tipTitle}>
          {moment(points[i].date).format('D MMMM YYYY')}
        </div>
        <TipRow
          color="--dash-s3"
          label={i > todayIndex ? labels.forecast : labels.balance}
          value={money.exact(points[i].balance)}
        />
      </>,
    );
  };

  return (
    <div className={styles.chart} ref={ref}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        height={H}
        role="img"
        aria-label={labels.chart}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--dash-s3)" stopOpacity={0.22} />
            <stop offset="1" stopColor="var(--dash-s3)" stopOpacity={0} />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <g key={t}>
            <line
              x1={m.l}
              x2={W - m.r}
              y1={y(t)}
              y2={y(t)}
              className={i === 0 ? styles.baseLine : styles.gridLine}
            />
            <text
              x={m.l - 8}
              y={y(t) + 4}
              textAnchor="end"
              className={styles.axisText}
            >
              {money.compact(t)}
            </text>
          </g>
        ))}
        {axisDays.map((i, k) => (
          <text
            key={i}
            x={x(i)}
            y={H - 8}
            textAnchor={
              k === 0 ? 'start' : k === axisDays.length - 1 ? 'end' : 'middle'
            }
            className={styles.axisText}
          >
            {i === todayIndex ? labels.today : dayLabel(i)}
          </text>
        ))}
        <path
          d={`${actual}L${x(todayIndex)} ${y(lo)}L${x(0)} ${y(lo)}Z`}
          fill={`url(#${gradientId})`}
        />
        <path
          d={actual}
          fill="none"
          stroke="var(--dash-s3)"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <path
          d={projected}
          fill="none"
          stroke="var(--dash-s3)"
          strokeWidth={2}
          strokeDasharray="5 4"
          strokeLinejoin="round"
        />
        <line
          x1={x(todayIndex)}
          x2={x(todayIndex)}
          y1={m.t}
          y2={m.t + ih}
          stroke="var(--color-stewardry-muted)"
          strokeDasharray="2 3"
        />
        <circle
          cx={x(todayIndex)}
          cy={y(points[todayIndex].balance)}
          r={5}
          fill="var(--dash-s3)"
          stroke="var(--color-stewardry-paper)"
          strokeWidth={2}
        />
        <text
          x={x(todayIndex) - 8}
          y={y(points[todayIndex].balance) + 18}
          textAnchor="end"
          className={styles.valueLabel}
        >
          {money.whole(points[todayIndex].balance)}
        </text>
        <text
          x={W - m.r}
          y={m.t - 8}
          textAnchor="end"
          className={styles.mutedLabel}
        >
          {labels.by(money.whole(points[n - 1].balance))}
        </text>
        {active !== null && (
          <>
            <line
              x1={x(active)}
              x2={x(active)}
              y1={m.t}
              y2={m.t + ih}
              stroke="var(--color-stewardry-ink)"
              strokeOpacity={0.25}
            />
            <circle
              cx={x(active)}
              cy={y(points[active].balance)}
              r={4}
              fill="var(--dash-s3)"
              stroke="var(--color-stewardry-paper)"
              strokeWidth={2}
            />
          </>
        )}
        <rect
          x={m.l}
          y={m.t}
          width={iw}
          height={ih}
          fill="transparent"
          onMouseMove={onMove}
          onMouseLeave={() => {
            setActive(null);
            hide();
          }}
        />
      </svg>
      {node}
    </div>
  );
}
