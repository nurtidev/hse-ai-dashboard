"use client";

import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceArea, XAxis, YAxis } from "recharts";

import { ChartCard, EmptyState, ErrorState, LegendItem, SectionCard, StatusBadge, type Status } from "@/components/hse";
import { ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CHART,
  HATCH_PATTERN_ID,
  barTooltipProps,
  chartMargins,
  gridProps,
  noAnimation,
  tooltipProps,
  xAxisProps,
  yAxisProps,
} from "@/lib/chart";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { currentMonthKey, fullMonths, shiftMonth, statusFromApi, type LeadingIndicator } from "./types";

type MonthPoint = { month: string; count: number };

/* ------------------------------------------------------------------ */
/* Динамика нарушений по месяцам                                       */
/* ------------------------------------------------------------------ */

export function ViolationsDynamicsChart({
  series,
  loading,
  error,
  onRetry,
  months = 24,
  className,
}: {
  series: MonthPoint[];
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  months?: number;
  className?: string;
}) {
  const t = useT("audits");
  const tc = useT();
  const f = useFormat();
  const rows = series.slice(-months);
  const current = currentMonthKey();
  const hasIncomplete = rows.some((r) => r.month === current);

  const config = { count: { label: tc("common.word.violations"), color: CHART.neutral } } satisfies ChartConfig;

  return (
    <ChartCard
      className={className}
      title={t("dynamics.title")}
      description={t("dynamics.subtitle", { months: tc("common.count.months", { count: rows.length || months }) })}
      config={config}
      height={260}
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={!rows.length}
      ariaLabel={t("dynamics.aria")}
      legend={
        <>
          <LegendItem color={CHART.neutral} area label={tc("common.word.violations")} />
          {hasIncomplete ? <HatchLegend label={tc("common.chart.incompleteMonth")} /> : null}
        </>
      }
    >
      <BarChart data={rows} {...chartMargins} barCategoryGap="22%">
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="month" {...xAxisProps} tickFormatter={(v) => f.month(v)} />
        <YAxis {...yAxisProps} />
        <ChartTooltip
          {...barTooltipProps}
          content={
            <ChartTooltipContent
              labelFormatter={(_, p) => {
                const m = p?.[0]?.payload?.month as string | undefined;
                return m === current ? `${f.month(m, "long")} · ${tc("common.chart.incompleteMonth")}` : f.month(m, "long");
              }}
            />
          }
        />
        <Bar dataKey="count" fill={CHART.neutral} radius={[3, 3, 0, 0]} {...noAnimation}>
          {rows.map((r) => (
            <Cell
              key={r.month}
              fill={r.month === current ? `url(#${HATCH_PATTERN_ID})` : CHART.neutral}
              stroke={r.month === current ? CHART.axis : undefined}
              strokeDasharray={r.month === current ? "3 2" : undefined}
            />
          ))}
        </Bar>
      </BarChart>
    </ChartCard>
  );
}

function HatchLegend({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg aria-hidden="true" width="14" height="10" className="rounded-[2px] border border-dashed border-chart-axis">
        <rect width="14" height="10" fill={`url(#${HATCH_PATTERN_ID})`} />
      </svg>
      {label}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Статусы устранения                                                  */
/* ------------------------------------------------------------------ */

const STATUS_ORDER: Status[] = ["resolved", "inProgress", "open", "overdue"];
const STATUS_FILL: Record<Status, string> = {
  resolved: "bg-status-resolved",
  inProgress: "bg-brand",
  open: "bg-chart-4",
  overdue: "bg-destructive",
};

export function ResolutionStatusCard({
  resolution,
  loading,
  error,
  onRetry,
  className,
}: {
  resolution: Record<string, number> | undefined;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useT("audits");
  const tc = useT();
  const f = useFormat();

  const totals = new Map<Status, number>();
  for (const [k, v] of Object.entries(resolution ?? {})) {
    const s = statusFromApi(k);
    totals.set(s, (totals.get(s) ?? 0) + v);
  }
  const items = STATUS_ORDER.filter((s) => (totals.get(s) ?? 0) > 0).map((s) => ({ status: s, count: totals.get(s)! }));
  const total = items.reduce((a, b) => a + b.count, 0);

  let body;
  if (loading) {
    body = (
      <div aria-busy="true" className="flex flex-col gap-4">
        <Skeleton className="h-3 w-full rounded-full" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex justify-between">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    );
  } else if (error) {
    body = <ErrorState compact error={error} onRetry={onRetry} />;
  } else if (!total) {
    body = <EmptyState compact />;
  } else {
    body = (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <span className="text-[28px] leading-none font-semibold tracking-tight tabular-nums">{f.number(total)}</span>
          <span className="text-xs text-muted-foreground">{tc("common.word.violations")}</span>
        </div>
        <div
          role="img"
          aria-label={`${t("status.aria")}: ${items
            .map((i) => `${tc(`common.status.${i.status}`)} ${f.percent((i.count / total) * 100)}`)
            .join(", ")}`}
          className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full"
        >
          {items.map((i) => (
            <div key={i.status} className={cn("h-full", STATUS_FILL[i.status])} style={{ width: `${(i.count / total) * 100}%` }} />
          ))}
        </div>
        <ul className="flex flex-col gap-3">
          {items.map((i) => (
            <li key={i.status} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className={cn("size-2 rounded-full", STATUS_FILL[i.status])} />
                <StatusBadge status={i.status} />
              </span>
              <span className="text-[13px] tabular-nums">
                <span className="font-medium">{f.number(i.count)}</span>
                <span className="ml-2 inline-block w-10 text-right text-muted-foreground">
                  {f.percent((i.count / total) * 100)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <SectionCard title={t("status.title")} description={t("status.subtitle")} className={className}>
      {body}
    </SectionCard>
  );
}

/* ------------------------------------------------------------------ */
/* Категории нарушений: сортированные горизонтальные полосы            */
/* ------------------------------------------------------------------ */

export function CategoryBarsCard({
  byCategory,
  loading,
  error,
  onRetry,
  className,
}: {
  byCategory: Record<string, number> | undefined;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useT("audits");
  const f = useFormat();
  const rows = Object.entries(byCategory ?? {}).sort((a, b) => b[1] - a[1]);
  const max = rows[0]?.[1] ?? 0;
  const total = rows.reduce((a, [, v]) => a + v, 0);

  let body;
  if (loading) {
    body = (
      <div aria-busy="true" className="flex flex-col gap-3.5">
        {[90, 70, 60, 50, 45, 40, 35].map((w, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-2 rounded-full" style={{ width: `${w}%` }} />
          </div>
        ))}
      </div>
    );
  } else if (error) {
    body = <ErrorState compact error={error} onRetry={onRetry} />;
  } else if (!rows.length) {
    body = <EmptyState compact />;
  } else {
    body = (
      <ul className="flex flex-col gap-3">
        {rows.map(([name, count]) => (
          <li key={name} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate">{name}</span>
              <span className="shrink-0 tabular-nums">
                <span className="font-medium">{f.number(count)}</span>
                <span className="ml-2 inline-block w-9 text-right text-xs text-muted-foreground">
                  {f.percent((count / total) * 100)}
                </span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-muted" aria-hidden="true">
              <div className="h-full rounded-full bg-chart-5" style={{ width: `${(count / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <SectionCard title={t("categories.title")} description={t("categories.subtitle")} className={className}>
      {body}
    </SectionCard>
  );
}

/* ------------------------------------------------------------------ */
/* Опережающий индикатор: нарушения(t) и происшествия(t + lag)         */
/* ------------------------------------------------------------------ */

export function LeadingIndicatorChart({
  indicator,
  violations,
  incidents,
  loading,
  error,
  onRetry,
  months = 24,
  className,
}: {
  indicator: LeadingIndicator | undefined;
  violations: MonthPoint[];
  incidents: MonthPoint[];
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  months?: number;
  className?: string;
}) {
  const t = useT("audits");
  const tc = useT();
  const f = useFormat();

  const available = indicator?.available === true;
  const lag = available ? indicator.lag_months : 0;
  const lagText = tc("common.count.months", { count: lag });

  const incByMonth = new Map(fullMonths(incidents).map((p) => [p.month, p.count]));
  const rows = fullMonths(violations)
    .slice(-months)
    .map((p) => {
      const target = shiftMonth(p.month, lag);
      return { month: p.month, violations: p.count, incidents: incByMonth.get(target) ?? null };
    });
  const firstSignal = rows.find((r) => r.incidents === null && r.month > (rows[0]?.month ?? ""));
  const lastMonth = rows[rows.length - 1]?.month;

  const config = {
    violations: { label: t("leading.violations"), color: CHART.muted },
    incidents: { label: t("leading.incidentsShifted", { lag: lagText }), color: CHART.brand },
  } satisfies ChartConfig;

  const strengthKey = !available
    ? "weak"
    : indicator.correlation >= 0.5
      ? "strong"
      : indicator.correlation >= 0.3
        ? "moderate"
        : "weak";

  const description = available
    ? t("leading.subtitle", {
        lag: lagText,
        r: f.number(indicator.correlation, { decimals: 2 }),
        strength: t(`leading.strength.${strengthKey}`),
        months: tc("common.count.months", { count: indicator.months_analyzed }),
      })
    : undefined;

  if (!loading && !error && indicator && !available) {
    return (
      <SectionCard title={t("leading.title")} className={className}>
        <EmptyState compact description={t("leading.unavailable")} />
      </SectionCard>
    );
  }

  return (
    <ChartCard
      className={className}
      title={t("leading.title")}
      description={description}
      config={config}
      height={280}
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={!rows.length}
      ariaLabel={t("leading.aria")}
      legend={
        <>
          <LegendItem color={CHART.muted} label={t("leading.violations")} />
          <LegendItem color={CHART.brand} label={t("leading.incidentsShifted", { lag: lagText })} />
          {firstSignal ? <LegendItem color={CHART.band} area label={t("leading.signalZone", { lag: lagText })} /> : null}
          <span className="basis-full text-subtle-foreground">{t("leading.note", { lag: lagText })}</span>
        </>
      }
    >
      <ComposedChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="month" {...xAxisProps} tickFormatter={(v) => f.month(v)} />
        <YAxis yAxisId="v" {...yAxisProps} />
        <YAxis yAxisId="i" orientation="right" {...yAxisProps} />
        {firstSignal && lastMonth ? (
          <ReferenceArea yAxisId="v" x1={firstSignal.month} x2={lastMonth} fill={CHART.band} fillOpacity={1} stroke="none" />
        ) : null}
        <ChartTooltip
          {...tooltipProps}
          content={<ChartTooltipContent labelFormatter={(_, p) => f.month(p?.[0]?.payload?.month, "long")} />}
        />
        <Line
          yAxisId="v"
          dataKey="violations"
          type="monotone"
          stroke={CHART.muted}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3 }}
          {...noAnimation}
        />
        <Line
          yAxisId="i"
          dataKey="incidents"
          type="monotone"
          stroke={CHART.brand}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3 }}
          connectNulls={false}
          {...noAnimation}
        />
      </ComposedChart>
    </ChartCard>
  );
}
