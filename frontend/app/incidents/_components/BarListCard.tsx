"use client";

import type { ReactNode } from "react";

import { EmptyState, ErrorState, SectionCard } from "@/components/hse";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";

export type BarItem = { key: string; label: string; value: number };

type Props = {
  title: ReactNode;
  description?: ReactNode;
  items: BarItem[];
  /** Знаменатель для доли (обычно — всего происшествий за период). */
  total?: number;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  className?: string;
};

/**
 * Ранжированный список с горизонтальными барами. Сделан в HTML, а не в Recharts:
 * длинные подписи (особенно на казахском) не обрезаются и не съедают ширину графика.
 * Анимаций нет, цвет — нейтральная серия.
 */
export function BarListCard({ title, description, items, total, loading, error, onRetry, className }: Props) {
  const t = useT("incidents");
  const f = useFormat();
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const max = Math.max(1, ...sorted.map((x) => x.value));

  return (
    <SectionCard title={title} description={description} className={className}>
      {loading ? (
        <div aria-busy="true" className="flex flex-col gap-3.5">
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
      ) : error ? (
        <ErrorState compact error={error} onRetry={onRetry} />
      ) : !sorted.length ? (
        <EmptyState compact />
      ) : (
        <ol className="flex flex-col gap-3">
          {sorted.map((x) => {
            const share = total ? (x.value / total) * 100 : undefined;
            return (
              <li key={x.key} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="min-w-0 truncate" title={x.label}>
                    {x.label}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-semibold">{f.number(x.value)}</span>
                    {share !== undefined ? (
                      <span className="ml-1.5 inline-block w-10 text-right text-xs text-muted-foreground">
                        {f.percent(share, { decimals: share < 10 ? 1 : 0 })}
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-muted" aria-hidden="true">
                  <div className="h-1.5 rounded-full bg-chart-1" style={{ width: `${(x.value / max) * 100}%` }} />
                </div>
                {share !== undefined ? <span className="sr-only">{t("share", { pct: f.percent(share) })}</span> : null}
              </li>
            );
          })}
        </ol>
      )}
    </SectionCard>
  );
}
