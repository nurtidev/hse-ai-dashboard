"use client";

import type { ReactNode } from "react";
import { CalendarClock } from "lucide-react";

import { ErrorState } from "@/components/hse";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { incidentTypeKey } from "@/lib/incident-types";
import { usePlain } from "@/lib/plain";
import { cn } from "@/lib/utils";

import { useAsOf, windowDates } from "../../_components/dates";
import { useTypeLabel } from "./labels";
import type { IncidentStats, PredictSummary } from "./types";

const MARK = "\u0001";

/** Фраза словаря с выделенной вставкой: порядок слов в RU и KK разный. */
function splitAround(text: string, node: ReactNode): ReactNode {
  const [before, after = ""] = text.split(MARK);
  return (
    <>
      {before}
      {node}
      {after}
    </>
  );
}

/**
 * Компактно сверху: «За 12 месяцев N происшествий, на X % больше, чем годом ранее»,
 * разбивка по видам (клик — фильтр ленты) и прогноз одной фразой.
 * Окно 12 мес. — до последней даты в данных, как на «Сводке» (цифры совпадают).
 */
export function YearStrip({ activeType, onPickType }: { activeType: string | null; onPickType: (type: string | null) => void }) {
  const t = useT("incidents");
  const tc = useT();
  const f = useFormat();
  const plain = usePlain();
  const typeLabel = useTypeLabel();
  const asOf = useAsOf();

  const cur = asOf ? windowDates(asOf.date, 12) : null;
  const prev = asOf ? windowDates(asOf.date, 12, 1) : null;
  // asOf === null — в наборе нет дат: считаем по всем данным, без сравнения с прошлым годом.
  const ready = asOf !== undefined;
  const stats = useApi<IncidentStats>(ready ? withQuery("/api/incidents/stats", { date_from: cur?.from, date_to: cur?.to }) : null);
  const statsPrev = useApi<IncidentStats>(prev ? withQuery("/api/incidents/stats", { date_from: prev.from, date_to: prev.to }) : null);
  const pred = useApi<PredictSummary>("/api/incidents/predict?horizon=3");

  if (stats.error) {
    return (
      <section aria-label={t("year.aria")} className="rounded-lg border bg-card shadow-xs">
        <ErrorState compact error={stats.error} onRetry={stats.refetch} />
      </section>
    );
  }

  const loading = !ready || stats.loading || (prev !== null && statsPrev.loading);
  const total = stats.data?.total ?? 0;
  const prevTotal = statsPrev.data?.total;
  const change = prevTotal ? ((total - prevTotal) / prevTotal) * 100 : undefined;
  const roundedChange = change === undefined ? undefined : Math.round(change);

  const types = Object.entries(stats.data?.by_type ?? {}).sort((a, b) => b[1] - a[1]);
  const fc = pred.data?.summary;
  const forecast = fc
    ? plain.forecastSentence({ expected: fc.total_predicted, low: fc.total_lower, high: fc.total_upper })
    : null;

  return (
    <section
      aria-label={t("year.aria")}
      aria-busy={loading || undefined}
      className="flex flex-col gap-3 rounded-lg border bg-card px-5 py-4 text-card-foreground shadow-xs"
    >
      {loading ? (
        <>
          <Skeleton className="h-5 w-80 max-w-full" />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-7 w-36 rounded-full" />
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="text-[15px] leading-snug">
            {t("year.lead")} <b className="font-semibold tabular-nums">{tc("common.count.incidents", { count: f.number(total) })}</b>
            {roundedChange === undefined ? null : roundedChange === 0 ? (
              <>, {t("year.same")}</>
            ) : (
              <>
                {", "}
                {splitAround(t("year.compare", { change: MARK }), (
                  <span className={cn("font-medium tabular-nums", roundedChange > 0 ? "text-destructive" : "text-brand")}>
                    {t(roundedChange > 0 ? "year.more" : "year.less", { pct: f.percent(Math.abs(roundedChange)) })}
                  </span>
                ))}
              </>
            )}
          </p>

          {types.length ? (
            <ul aria-label={t("year.byType")} className="flex flex-wrap gap-2">
              {types.map(([type, n]) => {
                const active = activeType === type;
                const label = typeLabel(type);
                return (
                  <li key={type}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => onPickType(active ? null : type)}
                      title={incidentTypeKey(type) === "nearMiss" ? t("type.nearMissHint") : t("year.typeFilter", { type: label })}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50",
                        active && "border-brand bg-brand-muted text-brand-strong hover:bg-brand-muted",
                      )}
                    >
                      <span>{label}</span>
                      <span className="font-semibold tabular-nums">{f.number(n)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      )}

      {pred.loading ? (
        <Skeleton className="h-4 w-96 max-w-full" />
      ) : forecast ? (
        <p className="flex items-start gap-2 text-[13px] text-muted-foreground">
          <CalendarClock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
          <span>{forecast}</span>
        </p>
      ) : null}
    </section>
  );
}
