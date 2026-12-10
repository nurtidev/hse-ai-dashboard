"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CartesianGrid, ComposedChart, Line, ReferenceArea, XAxis, YAxis } from "recharts";

import { AskAIButton } from "@/components/ai";
import { ChartSkeleton, ErrorState, LegendItem, SectionCard } from "@/components/hse";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { CHART, gridProps, noAnimation, tooltipProps, xAxisProps, yAxisProps } from "@/lib/chart";
import { shiftMonth } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { episodeRanges, leadingStrength, type LeadingIndicator } from "@/lib/leading";

import { monthsBetween, type MonthCount, type SummaryOrg } from "./summary";

const HEIGHT = 180;
/** Окно графика — 12 месяцев вокруг эпизода из данных. */
const WINDOW = 12;
/** Полоса «происшествий больше»: нейтральная серия с прозрачностью. */
const INCIDENT_AREA = `color-mix(in oklab, ${CHART.muted} 22%, transparent)`;

type Props = {
  leading: LeadingIndicator | undefined;
  incidents: MonthCount[] | undefined;
  violations: MonthCount[] | undefined;
  /** Незавершённый месяц — в график не попадает. */
  incompleteMonth: string | null;
  orgs: SummaryOrg[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
};

/** «Ранний сигнал»: простыми словами + маленький график, где подсвечен ровно период из эпизода. */
export function EarlySignalCard({ leading, incidents, violations, incompleteMonth, orgs, loading, error, onRetry }: Props) {
  const t = useT("overview");
  const tc = useT();
  const f = useFormat();

  const ok = leading?.available ? leading : null;
  const strong = Boolean(ok) && leadingStrength(ok ?? undefined) !== "weak";
  const lag = ok?.lag_months ?? 0;
  const monthsText = tc("common.count.months", { count: lag });
  const episode = strong ? (ok?.episode ?? null) : null;
  const ranges = useMemo(() => episodeRanges(episode), [episode]);

  const rows = useMemo(() => {
    if (!incidents?.length || !violations?.length) return [];
    const v = new Map(violations.map((x) => [x.month, x.count]));
    const i = new Map(incidents.map((x) => [x.month, x.count]));
    const all = [...new Set([...v.keys(), ...i.keys()])].filter((m) => !incompleteMonth || m < incompleteMonth).sort();
    // Только месяцы, где есть оба ряда.
    const first = [violations[0].month, incidents[0].month].sort()[1];
    const months = all.filter((m) => m >= first);
    if (!months.length) return [];
    const lo = months[0];
    const hi = months[months.length - 1];

    let start: string;
    let end: string;
    if (ranges) {
      start = shiftMonth(ranges.violations.from, -3);
      end = shiftMonth(start, WINDOW - 1);
      if (end < ranges.incidents.to) end = shiftMonth(ranges.incidents.to, 2);
    } else {
      end = hi;
      start = shiftMonth(end, -(WINDOW - 1));
    }
    if (end > hi) {
      start = shiftMonth(start, -monthsBetween(hi, end).length + 1);
      end = hi;
    }
    if (start < lo) start = lo;

    return monthsBetween(start, end).map((m, idx) => ({
      idx,
      month: m,
      violations: v.get(m) ?? 0,
      incidents: i.get(m) ?? 0,
    }));
  }, [incidents, violations, incompleteMonth, ranges]);

  // Полоса ровно по месяцам эпизода: от середины до середины соседних отметок.
  const area = (from: string, to: string) => {
    const a = rows.findIndex((r) => r.month === from);
    const b = rows.findIndex((r) => r.month === to);
    return a < 0 || b < 0 ? null : { x1: a - 0.5, x2: b + 0.5 };
  };
  const vArea = ranges ? area(ranges.violations.from, ranges.violations.to) : null;
  const iArea = ranges ? area(ranges.incidents.from, ranges.incidents.to) : null;

  const config = {
    violations: { label: t("signal.legend.violations"), color: CHART.brand },
    incidents: { label: t("signal.legend.incidents"), color: CHART.neutral },
  } satisfies ChartConfig;

  // Текст.
  let text: string | null = null;
  let detail: string | null = null;
  if (leading && !leading.available) {
    text = t("signal.unavailable");
  } else if (ok && strong) {
    text = t("signal.text", { months: monthsText });
    if (episode && ranges) {
      const vars = {
        vperiod: f.monthRange(ranges.violations.from, ranges.violations.to),
        iperiod: f.monthRange(ranges.incidents.from, ranges.incidents.to),
        pct: f.percent(episode.violations_growth_pct),
        delta: f.number(episode.incidents_delta),
      };
      detail = episode.incidents_delta > 0 ? t("signal.episode", vars) : t("signal.episodeNoDelta", vars);
    }
  } else if (ok) {
    text = t("signal.weak");
  }

  // Где замечания растут быстрее всего сейчас.
  const fastest = [...orgs].filter((o) => o.violations_trend_pct > 0).sort((a, b) => b.violations_trend_pct - a.violations_trend_pct)[0];

  const showChart = rows.length > 1;
  const tickMonths = rows.map((r) => r.idx);

  return (
    <SectionCard
      title={tc("plain.term.earlySignal")}
      actions={strong ? <AskAIButton question={t("signal.ask")} className="print:hidden" /> : null}
    >
      {loading ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
          <ChartSkeleton height={HEIGHT} />
        </div>
      ) : error && !leading ? (
        <ErrorState compact error={error} onRetry={onRetry} />
      ) : (
        <div className="flex flex-col gap-3">
          {text ? (
            <p className="max-w-3xl text-[13px] leading-relaxed text-foreground/80">
              {text}
              {detail ? ` ${detail}` : null}
            </p>
          ) : null}

          {showChart ? (
            <div>
              <ChartContainer
                config={config}
                role="img"
                aria-label={t("signal.aria", { period: f.monthRange(rows[0].month, rows[rows.length - 1].month) })}
                className="aspect-auto w-full"
                style={{ height: HEIGHT }}
              >
                <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis
                    dataKey="idx"
                    type="number"
                    domain={[-0.5, rows.length - 0.5]}
                    ticks={tickMonths}
                    interval="preserveStartEnd"
                    {...xAxisProps}
                    tickFormatter={(v: number) => {
                      const m = rows[v]?.month;
                      if (!m) return "";
                      return v === 0 || m.endsWith("-01") ? f.month(m) : f.month(m, "shortNoYear");
                    }}
                  />
                  <YAxis {...yAxisProps} width={32} />
                  {vArea ? <ReferenceArea x1={vArea.x1} x2={vArea.x2} fill={CHART.band} fillOpacity={1} stroke="none" /> : null}
                  {iArea ? <ReferenceArea x1={iArea.x1} x2={iArea.x2} fill={INCIDENT_AREA} fillOpacity={1} stroke="none" /> : null}
                  <ChartTooltip
                    {...tooltipProps}
                    content={<ChartTooltipContent labelFormatter={(_, p) => f.month(p?.[0]?.payload?.month, "long")} />}
                  />
                  <Line dataKey="violations" type="monotone" stroke={CHART.brand} strokeDasharray="5 3" strokeWidth={2.2} dot={false} activeDot={{ r: 3 }} {...noAnimation} />
                  <Line dataKey="incidents" type="monotone" stroke={CHART.neutral} strokeWidth={2.2} dot={false} activeDot={{ r: 3 }} {...noAnimation} />
                </ComposedChart>
              </ChartContainer>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <LegendItem color={CHART.brand} dashed label={config.violations.label} />
                <LegendItem color={CHART.neutral} label={config.incidents.label} />
                {vArea ? <LegendItem color={CHART.band} area label={t("signal.legend.vArea")} /> : null}
                {iArea ? <LegendItem color={INCIDENT_AREA} area label={t("signal.legend.iArea", { months: monthsText })} /> : null}
              </div>
            </div>
          ) : null}

          {strong && fastest ? (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-lg bg-muted px-3.5 py-3">
              <p className="min-w-0 flex-1 basis-72 text-[13px] leading-relaxed text-foreground">
                {t("signal.now", { org: fastest.org_name, pct: f.percent(fastest.violations_trend_pct, { signed: true }) })}
              </p>
              <Link
                href={`/orgs/${encodeURIComponent(fastest.org_id)}`}
                className="inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap text-brand hover:text-brand-strong hover:underline"
              >
                {t("signal.open", { org: fastest.org_name })}
                <ChevronRight aria-hidden="true" className="size-3.5" />
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </SectionCard>
  );
}
