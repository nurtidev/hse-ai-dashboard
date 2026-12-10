/**
 * Общий стиль графиков Recharts 3. Цвета — только через CSS-переменные из globals.css.
 *
 *   <ChartCard title=… config={{ actual: { label: t("common.chart.actual"), color: CHART.series[0] } }}>
 *     <ComposedChart data={rows} {...chartMargins}>
 *       <CartesianGrid {...gridProps} />
 *       <XAxis dataKey="date" {...xAxisProps} tickFormatter={(v) => f.month(v, "shortNoYear")} />
 *       <YAxis {...yAxisProps} />
 *       <ChartTooltip {...tooltipProps} content={<ChartTooltipContent />} />
 *       {forecastSeries({ actualKey: "actual", forecastKey: "predicted", lowerKey: "lower", upperKey: "upper" })}
 *       {incompleteMonthArea({ from: "2026-11", to: "2026-12" })}
 *     </ComposedChart>
 *   </ChartCard>
 */
import { Area, Line, ReferenceArea } from "recharts";

import type { RiskLevel } from "@/lib/risk";

/** Цвета графиков. Красный/оранжевый — только через CHART.risk для уровней риска. */
export const CHART = {
  series: ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"] as const,
  /** Нейтральная основная серия (факт). */
  neutral: "var(--chart-1)",
  brand: "var(--brand)",
  grid: "var(--chart-grid)",
  axis: "var(--chart-axis)",
  band: "var(--chart-band)",
  hatch: "var(--chart-hatch)",
  muted: "var(--chart-4)",
  risk: {
    critical: "var(--risk-critical)",
    high: "var(--risk-high)",
    medium: "var(--risk-medium)",
    low: "var(--risk-low)",
  } satisfies Record<RiskLevel, string>,
  resolved: "var(--status-resolved)",
} as const;

/** Без анимаций — обязательно для всех серий и тултипов (видео, скриншоты, спокойствие). */
export const noAnimation = { isAnimationActive: false } as const;

export const chartMargins = { margin: { top: 8, right: 8, bottom: 0, left: 0 } } as const;

export const gridProps = {
  vertical: false,
  stroke: CHART.grid,
  strokeDasharray: undefined,
} as const;

const tick = { fontSize: 12, fill: CHART.axis } as const;

export const xAxisProps = {
  tickLine: false,
  axisLine: false,
  tickMargin: 8,
  minTickGap: 16,
  tick,
} as const;

export const yAxisProps = {
  tickLine: false,
  axisLine: false,
  tickMargin: 4,
  width: 40,
  tick,
  allowDecimals: false,
} as const;

/** Пропсы для <ChartTooltip>: курсор-линия, без анимации. content={<ChartTooltipContent />} — отдельно. */
export const tooltipProps = {
  ...noAnimation,
  cursor: { stroke: CHART.axis, strokeWidth: 1, strokeDasharray: "3 3" },
} as const;

/** Для столбчатых: курсор-подложка. */
export const barTooltipProps = {
  ...noAnimation,
  cursor: { fill: "var(--muted)" },
} as const;

/** Штриховка незавершённого месяца. Узор объявлен один раз в каркасе (<ChartDefs />). */
export const HATCH_PATTERN_ID = "hse-chart-hatch";

/** Скрытый SVG с общими узорами. Рендерится один раз в AppShell — страницам добавлять не нужно. */
export function ChartDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
      <defs>
        <pattern
          id={HATCH_PATTERN_ID}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--chart-hatch)" strokeWidth="2" />
        </pattern>
      </defs>
    </svg>
  );
}

type ForecastKeys = {
  /** Ключ фактического значения (сплошная линия). */
  actualKey: string;
  /** Ключ прогноза (пунктир). */
  forecastKey: string;
  /** Нижняя/верхняя граница коридора. Без них коридор не рисуется. */
  lowerKey?: string;
  upperKey?: string;
};

type Row = Record<string, unknown>;

/**
 * Склейка факта и прогноза: в последней фактической точке прогноз и коридор
 * приравниваются факту, чтобы пунктир начинался от сплошной линии без разрыва.
 */
export function bridgeForecast<T extends Row>(rows: T[], keys: ForecastKeys): T[] {
  const { actualKey, forecastKey, lowerKey, upperKey } = keys;
  let lastActual = -1;
  rows.forEach((r, i) => {
    if (typeof r[actualKey] === "number") lastActual = i;
  });
  if (lastActual < 0 || lastActual === rows.length - 1) return rows;
  return rows.map((r, i) => {
    if (i !== lastActual || r[forecastKey] != null) return r;
    const v = r[actualKey];
    const patch: Row = { [forecastKey]: v };
    if (lowerKey) patch[lowerKey] = v;
    if (upperKey) patch[upperKey] = v;
    return { ...r, ...patch };
  });
}

/**
 * Факт + прогноз пунктиром + коридор. Возвращает массив серий для ComposedChart.
 * Подписи серий берутся из config ChartCard по ключам actualKey / forecastKey.
 */
export function forecastSeries(
  keys: ForecastKeys & { actualColor?: string; forecastColor?: string },
) {
  const { actualKey, forecastKey, lowerKey, upperKey } = keys;
  const actualColor = keys.actualColor ?? CHART.neutral;
  const forecastColor = keys.forecastColor ?? CHART.brand;
  const series = [];
  if (lowerKey && upperKey) {
    series.push(
      <Area
        key="forecast-band"
        dataKey={(d: Row) => {
          const lo = d[lowerKey];
          const hi = d[upperKey];
          return typeof lo === "number" && typeof hi === "number" ? [lo, hi] : null;
        }}
        name="interval"
        stroke="none"
        fill={CHART.band}
        fillOpacity={1}
        tooltipType="none"
        activeDot={false}
        {...noAnimation}
      />,
    );
  }
  series.push(
    <Line
      key="actual"
      dataKey={actualKey}
      type="monotone"
      stroke={actualColor}
      strokeWidth={2}
      dot={false}
      activeDot={{ r: 3 }}
      connectNulls={false}
      {...noAnimation}
    />,
    <Line
      key="forecast"
      dataKey={forecastKey}
      type="monotone"
      stroke={forecastColor}
      strokeWidth={2}
      strokeDasharray="5 4"
      dot={false}
      activeDot={{ r: 3 }}
      connectNulls={false}
      {...noAnimation}
    />,
  );
  return series;
}

/**
 * Заштрихованный незавершённый месяц: область от `from` (последний полный месяц)
 * до `to` (текущий, неполный) по оси X. Значения — как в dataKey оси X.
 */
export function incompleteMonthArea({ from, to, label }: { from: string | number; to: string | number; label?: string }) {
  return (
    <ReferenceArea
      key="incomplete-month"
      x1={from}
      x2={to}
      fill={`url(#${HATCH_PATTERN_ID})`}
      fillOpacity={1}
      stroke="none"
      ifOverflow="extendDomain"
      label={label ? { value: label, position: "insideTopRight", fontSize: 11, fill: CHART.axis } : undefined}
    />
  );
}

/** Цвет серии по индексу: seriesColor(0) → var(--chart-1). */
export function seriesColor(index: number): string {
  return CHART.series[index % CHART.series.length];
}
