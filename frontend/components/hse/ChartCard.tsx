"use client";

import type { ComponentProps, ReactNode } from "react";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { HATCH_PATTERN_ID } from "@/lib/chart";
import { cn } from "@/lib/utils";

import { SectionCard } from "./SectionCard";
import { ChartSkeleton, EmptyState, ErrorState } from "./States";

export type ChartCardProps = {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /**
   * Подписи и цвета серий: { actual: { label: t("common.chart.actual"), color: CHART.neutral } }.
   * Цвет доступен внутри графика как var(--color-actual).
   */
  config: ChartConfig;
  /** Высота области графика, px. */
  height?: number;
  loading?: boolean;
  /** Ошибка из useApi — покажется ErrorState с кнопкой «Повторить». */
  error?: unknown;
  onRetry?: () => void;
  /** Данных нет — покажется EmptyState. */
  empty?: boolean;
  emptyText?: ReactNode;
  /** Своя легенда/пояснение под графиком. */
  legend?: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** Подпись для скринридеров: что изображено. */
  ariaLabel?: string;
  /** Сам график Recharts (LineChart, ComposedChart, BarChart…). */
  children: ComponentProps<typeof ChartContainer>["children"];
};

/** Карточка с графиком: заголовок, состояния загрузки/ошибки/пусто, общий контейнер shadcn chart. */
export function ChartCard({
  title,
  description,
  actions,
  config,
  height = 240,
  loading,
  error,
  onRetry,
  empty,
  emptyText,
  legend,
  footer,
  className,
  ariaLabel,
  children,
}: ChartCardProps) {
  let body: ReactNode;
  if (loading) {
    body = <ChartSkeleton height={height} />;
  } else if (error) {
    body = <ErrorState compact error={error} onRetry={onRetry} className="h-full" />;
  } else if (empty) {
    body = <EmptyState compact description={emptyText} />;
  } else {
    body = (
      <>
        <ChartContainer
          config={config}
          role="img"
          aria-label={ariaLabel}
          className={cn("aspect-auto w-full")}
          style={{ height }}
        >
          {children}
        </ChartContainer>
        {legend ? <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{legend}</div> : null}
      </>
    );
  }

  return (
    <SectionCard title={title} description={description} actions={actions} footer={footer} className={className}>
      <div style={{ minHeight: loading || error || empty ? height : undefined }}>{body}</div>
    </SectionCard>
  );
}

/**
 * Элемент легенды: <LegendItem color={CHART.neutral} label="Факт" />.
 * dashed — пунктир (прогноз), area — заливка (интервал, зона), hatched — штриховка
 * незавершённого месяца (узор из ChartDefs в каркасе, color не нужен).
 */
export function LegendItem({
  color,
  label,
  dashed,
  area,
  hatched,
}: {
  color?: string;
  label: ReactNode;
  dashed?: boolean;
  area?: boolean;
  hatched?: boolean;
}) {
  let swatch: ReactNode;
  if (hatched) {
    swatch = (
      <svg aria-hidden="true" width="14" height="10" className="shrink-0 rounded-[2px] border border-dashed border-chart-axis">
        <rect width="14" height="10" fill={`url(#${HATCH_PATTERN_ID})`} />
      </svg>
    );
  } else if (area) {
    swatch = <span aria-hidden="true" className="h-2.5 w-3.5 shrink-0 rounded-[2px]" style={{ background: color }} />;
  } else {
    swatch = (
      <span
        aria-hidden="true"
        className="w-3.5 shrink-0 border-t-2"
        style={{ borderColor: color, borderTopStyle: dashed ? "dashed" : "solid" }}
      />
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      {swatch}
      {label}
    </span>
  );
}
