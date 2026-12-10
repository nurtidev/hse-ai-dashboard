"use client";

import { CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";

import { ChartCard, LegendItem } from "@/components/hse";
import { ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { CHART, chartMargins, gridProps, incompleteMonthArea, noAnimation, tooltipProps, xAxisProps, yAxisProps } from "@/lib/chart";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";

import type { OrgMonth } from "./types";

/** Происшествия и замечания по месяцам за 12 мес.; незавершённый месяц заштрихован. */
export function MonthlyChart({ monthly }: { monthly: OrgMonth[] }) {
  const t = useT("orgs");
  const tc = useT();
  const f = useFormat();

  const config = {
    incidents: { label: tc("plain.term.incidents"), color: CHART.neutral },
    violations: { label: tc("plain.term.remarks"), color: CHART.brand },
  } satisfies ChartConfig;

  const partialIdx = monthly.findIndex((m) => m.partial);
  const partial = partialIdx >= 0 ? monthly[partialIdx] : null;
  const prev = partialIdx > 0 ? monthly[partialIdx - 1] : null;

  return (
    <ChartCard
      title={t("chart.title")}
      description={t("chart.subtitle")}
      config={config}
      height={240}
      empty={!monthly.length}
      ariaLabel={t("chart.aria")}
      legend={
        <>
          <LegendItem color={CHART.neutral} label={tc("plain.term.incidents")} />
          <LegendItem color={CHART.brand} dashed label={tc("plain.term.remarks")} />
          {partial ? <LegendItem hatched label={tc("common.chart.incompleteMonth")} /> : null}
        </>
      }
    >
      <ComposedChart data={monthly} {...chartMargins}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="month" {...xAxisProps} tickFormatter={(v) => f.month(v)} />
        <YAxis {...yAxisProps} />
        <ChartTooltip
          {...tooltipProps}
          content={
            <ChartTooltipContent
              labelFormatter={(_, p) => {
                const row = p?.[0]?.payload as OrgMonth | undefined;
                const label = f.month(row?.month, "long");
                return row?.partial ? `${label} · ${tc("common.chart.incompleteMonth").toLowerCase()}` : label;
              }}
            />
          }
        />
        {partial && prev ? incompleteMonthArea({ from: prev.month, to: partial.month }) : null}
        <Line
          dataKey="violations"
          type="monotone"
          stroke={CHART.brand}
          strokeDasharray="5 3"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3 }}
          {...noAnimation}
        />
        <Line
          dataKey="incidents"
          type="monotone"
          stroke={CHART.neutral}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3 }}
          {...noAnimation}
        />
      </ComposedChart>
    </ChartCard>
  );
}
