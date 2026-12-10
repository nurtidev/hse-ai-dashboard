"use client";

import type { ReactNode } from "react";
import { CartesianGrid, ComposedChart, XAxis, YAxis } from "recharts";

import { ChartCard, LegendItem } from "@/components/hse";
import { ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import {
  bridgeForecast,
  CHART,
  chartMargins,
  forecastSeries,
  gridProps,
  HATCH_PATTERN_ID,
  incompleteMonthArea,
  tooltipProps,
  xAxisProps,
  yAxisProps,
} from "@/lib/chart";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";

import { shiftMonth } from "./dates";
import type { ForecastPoint } from "./types";

export type ForecastRow = {
  date: string;
  actual: number | null;
  predicted: number | null;
  lower: number | null;
  upper: number | null;
};

const round = (v: number | null) => (typeof v === "number" ? Math.round(v) : null);

/**
 * Ряды для графика факт + прогноз: последние `historyMonths` фактических месяцев и прогноз,
 * значения прогноза округлены до целых. Незавершённый месяц, для которого есть прогноз,
 * не показывается фактом (иначе выглядит провалом) — его отмечает штриховка.
 */
export function forecastRows(
  series: ForecastPoint[] | undefined,
  opts: { historyMonths?: number; from?: string; incompleteMonth?: string | null } = {},
): ForecastRow[] {
  if (!series?.length) return [];
  let rows: ForecastRow[] = series.map((p) => ({
    date: p.date,
    actual: p.is_forecast ? null : p.actual,
    predicted: p.is_forecast ? round(p.predicted) : null,
    lower: p.is_forecast ? round(p.lower) : null,
    upper: p.is_forecast ? round(p.upper) : null,
  }));
  if (opts.incompleteMonth) {
    rows = rows.map((r) => (r.date === opts.incompleteMonth && r.predicted != null ? { ...r, actual: null } : r));
  }
  const firstForecast = rows.findIndex((r) => r.predicted != null);
  const lastActualIdx = firstForecast < 0 ? rows.length : firstForecast;
  let start = 0;
  if (opts.historyMonths) start = Math.max(0, lastActualIdx - opts.historyMonths);
  if (opts.from) {
    const i = rows.findIndex((r) => r.date >= (opts.from as string));
    if (i > start) start = i;
  }
  return bridgeForecast(rows.slice(start), { actualKey: "actual", forecastKey: "predicted", lowerKey: "lower", upperKey: "upper" });
}

type Props = {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  rows: ForecastRow[];
  incompleteMonth?: string | null;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  height?: number;
  ariaLabel?: string;
  className?: string;
  /** Без прогноза: только факт (например, при фильтре по организации). */
  actualOnly?: boolean;
};

export function ForecastChart({
  title,
  description,
  actions,
  footer,
  rows,
  incompleteMonth,
  loading,
  error,
  onRetry,
  height = 260,
  ariaLabel,
  className,
  actualOnly,
}: Props) {
  const tc = useT();
  const f = useFormat();

  const config = {
    actual: { label: tc("common.chart.actual"), color: CHART.neutral },
    predicted: { label: tc("common.chart.forecast"), color: CHART.brand },
  } satisfies ChartConfig;

  const hasMonth = (m: string) => rows.some((r) => r.date === m);
  const hatch =
    incompleteMonth && hasMonth(incompleteMonth) && hasMonth(shiftMonth(incompleteMonth, -1))
      ? { from: shiftMonth(incompleteMonth, -1), to: incompleteMonth }
      : null;
  const hasForecast = !actualOnly && rows.some((r) => r.predicted != null);

  return (
    <ChartCard
      title={title}
      description={description}
      actions={actions}
      footer={footer}
      config={config}
      height={height}
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={!rows.length}
      ariaLabel={ariaLabel}
      className={className}
      legend={
        <>
          <LegendItem color={CHART.neutral} label={tc("common.chart.actual")} />
          {hasForecast ? (
            <>
              <LegendItem color={CHART.brand} dashed label={tc("common.chart.forecast")} />
              <LegendItem color={CHART.band} area label={tc("common.chart.interval")} />
            </>
          ) : null}
          {hatch ? <HatchLegend label={tc("common.chart.incompleteMonth")} /> : null}
        </>
      }
    >
      <ComposedChart data={rows} {...chartMargins}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="date" {...xAxisProps} tickFormatter={(v) => f.month(v)} />
        <YAxis {...yAxisProps} />
        <ChartTooltip
          {...tooltipProps}
          content={<ChartTooltipContent labelFormatter={(_, p) => f.month(p?.[0]?.payload?.date, "long")} />}
        />
        {hatch ? incompleteMonthArea(hatch) : null}
        {forecastSeries({
          actualKey: "actual",
          forecastKey: "predicted",
          lowerKey: hasForecast ? "lower" : undefined,
          upperKey: hasForecast ? "upper" : undefined,
        })}
      </ComposedChart>
    </ChartCard>
  );
}

/** Элемент легенды «Месяц не завершён» со штриховкой (узор из ChartDefs в каркасе). */
export function HatchLegend({ label }: { label: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg aria-hidden="true" width="14" height="10" className="rounded-[2px] border border-border">
        <rect width="14" height="10" fill={`url(#${HATCH_PATTERN_ID})`} />
      </svg>
      {label}
    </span>
  );
}
