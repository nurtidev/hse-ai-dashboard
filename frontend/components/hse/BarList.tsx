"use client";

import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { SectionCard } from "./SectionCard";
import { EmptyState, ErrorState } from "./States";

export type BarItem = { key: string; label: ReactNode; value: number };

export type BarListProps = {
  items: BarItem[];
  /** Знаменатель для доли; без него доля считается от суммы items. false — доли не показывать. */
  total?: number | false;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  emptyText?: ReactNode;
  /** Показать первые N строк. */
  limit?: number;
  /** Сортировать по убыванию (по умолчанию да). */
  sort?: boolean;
  className?: string;
};

/**
 * Ранжированный список с горизонтальными барами и долей. Сделан в HTML, а не в Recharts:
 * длинные подписи (особенно казахские) переносятся, а не обрезаются. Цвет — нейтральная серия.
 */
export function BarList({ items, total, loading, error, onRetry, emptyText, limit, sort = true, className }: BarListProps) {
  const t = useT();
  const f = useFormat();

  if (loading) {
    return (
      <div aria-busy="true" className={cn("flex flex-col gap-3.5", className)}>
        {[90, 70, 55, 40, 30].map((w, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <div className="flex justify-between">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3.5 w-10" />
            </div>
            <Skeleton className="h-1.5" style={{ width: `${w}%` }} />
          </div>
        ))}
      </div>
    );
  }
  if (error) return <ErrorState compact error={error} onRetry={onRetry} className={className} />;

  const sorted = sort ? [...items].sort((a, b) => b.value - a.value) : items;
  const shown = limit ? sorted.slice(0, limit) : sorted;
  if (!shown.length) return <EmptyState compact description={emptyText} className={className} />;

  const max = Math.max(1, ...shown.map((x) => x.value));
  const denom = total === false ? undefined : (total ?? items.reduce((s, x) => s + x.value, 0));

  return (
    <ol className={cn("flex flex-col gap-3", className)}>
      {shown.map((x) => {
        const share = denom ? (x.value / denom) * 100 : undefined;
        return (
          <li key={x.key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">{x.label}</span>
              <span className="shrink-0 tabular-nums">
                <span className="font-semibold">{f.number(x.value)}</span>
                {share !== undefined ? (
                  <span className="ml-1.5 inline-block w-11 text-right text-xs text-muted-foreground">
                    {f.percent(share, { decimals: share < 10 ? 1 : 0 })}
                  </span>
                ) : null}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted" aria-hidden="true">
              <div className="h-1.5 rounded-full bg-chart-1" style={{ width: `${(x.value / max) * 100}%` }} />
            </div>
            {share !== undefined ? <span className="sr-only">{t("common.share.ofTotal", { pct: f.percent(share) })}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

export type BarListCardProps = Omit<BarListProps, "className"> & {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  className?: string;
};

/** BarList в карточке-секции. */
export function BarListCard({ title, description, actions, footer, className, ...list }: BarListCardProps) {
  return (
    <SectionCard title={title} description={description} actions={actions} footer={footer} className={className}>
      <BarList {...list} />
    </SectionCard>
  );
}
