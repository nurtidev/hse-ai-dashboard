"use client";

import { useMemo, useState } from "react";
import { MoveRight } from "lucide-react";
import { CartesianGrid, ComposedChart, Line, ReferenceArea, XAxis, YAxis } from "recharts";

import { ChartSkeleton, EmptyState, ErrorState, LegendItem, SectionCard } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { CHART, gridProps, noAnimation, tooltipProps, xAxisProps, yAxisProps } from "@/lib/chart";
import { useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";

import { parseRuPeriod, periodPhrase, type MonthRange } from "./alert-text";
import { shiftMonth } from "./dates";
import type { LeadingIndicator, MonthCount } from "./types";

type Props = {
  data: LeadingIndicator | undefined;
  incidents: MonthCount[] | undefined;
  violations: MonthCount[] | undefined;
  /** Незавершённый месяц: в график не попадает (анализ идёт по полным месяцам). */
  incompleteMonth: string | null | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
};

const HEIGHT = 240;
/** Полоса эпизода роста происшествий: серая серия с прозрачностью. */
const INCIDENT_AREA = `color-mix(in oklab, ${CHART.muted} 20%, transparent)`;

/** Расширить диапазон из одного месяца до двух точек, чтобы полоса была видна на категориальной оси. */
function widen(r: MonthRange): MonthRange {
  return r.from === r.to ? { from: r.from, to: shiftMonth(r.to, 1) } : r;
}

export function LeadingIndicatorCard({ data, incidents, violations, incompleteMonth, loading, error, onRetry }: Props) {
  const t = useT("overview");
  const tc = useT();
  const f = useFormat();
  const { locale } = useLocale();
  const [shifted, setShifted] = useState(false);

  const lag = data?.lag_months ?? 0;
  const r = data?.correlation ?? 0;
  const strong = Boolean(data?.available) && r >= 0.3;
  const lagText = `${f.number(lag)}\u00a0${tc("common.unit.months")}`;

  const rows = useMemo(() => {
    if (!incidents || !violations) return [];
    const v = new Map(violations.map((x) => [x.month, x.count]));
    const i = new Map(incidents.map((x) => [x.month, x.count]));
    const months = [...new Set([...v.keys(), ...i.keys()])]
      .filter((m) => !incompleteMonth || m < incompleteMonth)
      .sort();
    // Анализ на бэкенде — с месяца, где есть оба ряда.
    const start = [violations[0]?.month, incidents[0]?.month].filter(Boolean).sort().at(-1) ?? months[0];
    return months
      .filter((m) => m >= start)
      .map((m) => ({
        month: m,
        violations: v.get(m) ?? 0,
        incidents: i.get(m) ?? 0,
        shifted: v.has(shiftMonth(m, -lag)) ? (v.get(shiftMonth(m, -lag)) as number) : null,
      }));
  }, [incidents, violations, incompleteMonth, lag]);

  const episode = data?.episode ?? null;
  const vRange = episode ? parseRuPeriod(episode.violations_period) : null;
  const iRange = episode ? parseRuPeriod(episode.incidents_period) : null;
  const inRange = (rg: MonthRange | null) =>
    rg && rows.length && rg.from >= rows[0].month && rg.to <= rows[rows.length - 1].month ? widen(rg) : null;
  const vArea = inRange(vRange);
  const iArea = inRange(iRange);

  const config = {
    violations: { label: t("leading.series.violations"), color: CHART.brand },
    shifted: { label: t("leading.series.violationsShifted", { lag: lagText }), color: CHART.brand },
    incidents: { label: t("leading.series.incidents"), color: CHART.muted },
  } satisfies ChartConfig;

  /* ---------- текст вывода ---------- */
  let headline: string | null = null;
  let detail: string | null = null;
  if (data && !data.available) {
    detail = t("leading.unavailable");
  } else if (data && strong) {
    headline = t("leading.headline", {
      lag: lagText,
      strength: t(r >= 0.5 ? "leading.strength.strong" : "leading.strength.moderate"),
      r: f.number(r, { decimals: 2, minDecimals: 2 }),
    });
    if (episode) {
      const vars = {
        vperiod: periodPhrase(locale, episode.violations_period, vRange),
        iperiod: periodPhrase(locale, episode.incidents_period, iRange),
        pct: f.percent(episode.violations_growth_pct),
        delta: f.number(episode.incidents_delta),
      };
      detail = episode.incidents_delta > 0 ? t("leading.episode", vars) : t("leading.episodeNoDelta", vars);
    }
  } else if (data) {
    detail = t("leading.weak", { r: f.number(r, { decimals: 2, minDecimals: 2 }) });
  }

  const showChart = rows.length > 1;

  return (
    <SectionCard
      title={t("leading.title")}
      actions={
        strong && showChart ? (
          <Button variant={shifted ? "secondary" : "outline"} size="sm" aria-pressed={shifted} onClick={() => setShifted((s) => !s)}>
            <MoveRight aria-hidden="true" />
            {t("leading.shift", { lag: lagText })}
          </Button>
        ) : null
      }
    >
      {loading ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
          <ChartSkeleton height={HEIGHT} />
        </div>
      ) : error && !data ? (
        <ErrorState compact error={error} onRetry={onRetry} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            <div className="max-w-3xl space-y-1.5">
              {headline ? <p className="text-[15px] leading-snug font-medium text-foreground">{headline}</p> : null}
              {detail ? <p className="text-[13px] leading-relaxed text-muted-foreground">{detail}</p> : null}
            </div>
            {data?.available ? (
              <dl className="grid shrink-0 grid-cols-3 divide-x rounded-lg border">
                <Stat label={t("leading.stat.lag")} value={lagText} />
                <Stat
                  label={t("leading.stat.link")}
                  value={`r\u00a0=\u00a0${f.number(r, { decimals: 2, minDecimals: 2 })}`}
                  hint={strong ? t(r >= 0.5 ? "leading.strength.strong" : "leading.strength.moderate") : undefined}
                />
                <Stat
                  label={t("leading.stat.history")}
                  value={`${f.number(data.months_analyzed ?? rows.length)} ${tc("common.unit.months")}`}
                />
              </dl>
            ) : null}
          </div>

          {showChart ? (
            <div>
              <ChartContainer
                config={config}
                role="img"
                aria-label={t("leading.aria")}
                className="aspect-auto w-full"
                style={{ height: HEIGHT }}
              >
                <ComposedChart data={rows} margin={{ top: 18, right: 0, bottom: 0, left: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="month" {...xAxisProps} tickFormatter={(v) => f.month(v)} />
                  <YAxis yAxisId="v" {...yAxisProps} />
                  <YAxis yAxisId="i" orientation="right" {...yAxisProps} />
                  {strong && vArea && !shifted ? (
                    <ReferenceArea
                      yAxisId="v"
                      x1={vArea.from}
                      x2={vArea.to}
                      fill={CHART.band}
                      fillOpacity={1}
                      stroke="none"
                      label={{
                        value: f.percent(episode?.violations_growth_pct ?? 0, { signed: true }),
                        position: "insideTop",
                        offset: -14,
                        fontSize: 11,
                        fontWeight: 600,
                        fill: CHART.brand,
                      }}
                    />
                  ) : null}
                  {strong && iArea ? (
                    <ReferenceArea
                      yAxisId="v"
                      x1={iArea.from}
                      x2={iArea.to}
                      fill={INCIDENT_AREA}
                      fillOpacity={1}
                      stroke="none"
                      label={
                        (episode?.incidents_delta ?? 0) > 0
                          ? {
                              value: `+${f.number(episode?.incidents_delta ?? 0)}`,
                              position: "insideTop",
                              offset: -14,
                              fontSize: 11,
                              fontWeight: 600,
                              fill: CHART.axis,
                            }
                          : undefined
                      }
                    />
                  ) : null}
                  <ChartTooltip
                    {...tooltipProps}
                    content={<ChartTooltipContent labelFormatter={(_, p) => f.month(p?.[0]?.payload?.month, "long")} />}
                  />
                  <Line
                    yAxisId="v"
                    dataKey={shifted ? "shifted" : "violations"}
                    type="monotone"
                    stroke={CHART.brand}
                    strokeWidth={2.25}
                    dot={false}
                    activeDot={{ r: 3 }}
                    connectNulls={false}
                    {...noAnimation}
                  />
                  <Line
                    yAxisId="i"
                    dataKey="incidents"
                    type="monotone"
                    stroke={CHART.muted}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 3 }}
                    {...noAnimation}
                  />
                </ComposedChart>
              </ChartContainer>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <LegendItem
                    color={CHART.brand}
                    label={shifted ? config.shifted.label : config.violations.label}
                  />
                  <LegendItem color={CHART.muted} label={config.incidents.label} />
                  {strong && vArea && !shifted ? <LegendItem color={CHART.band} area label={t("leading.area.violations")} /> : null}
                  {strong && iArea ? <LegendItem color={INCIDENT_AREA} area label={t("leading.area.incidents")} /> : null}
                </div>
                <span className="text-subtle-foreground">
                  {shifted ? t("leading.axisNoteShifted", { lag: lagText }) : t("leading.axisNote")}
                </span>
              </div>
            </div>
          ) : !data?.available ? null : (
            <EmptyState compact description={tc("common.empty.uploadHint")} />
          )}
        </div>
      )}
    </SectionCard>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 px-3 py-2.5 sm:min-w-24 sm:px-4">
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-base leading-none font-semibold whitespace-nowrap tabular-nums sm:text-lg">{value}</dd>
      {hint ? <dd className="mt-1 text-xs leading-none text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}
