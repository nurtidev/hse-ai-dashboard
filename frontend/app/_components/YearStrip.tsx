"use client";

import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import type { Summary } from "./summary";

const SAME_PCT = 5;

/** Полоса «За 12 месяцев»: происшествия, несчастные случаи, не исправлено в срок, ожидаем за 3 месяца. */
export function YearStrip({ data, sparkline }: { data: Summary; sparkline: number[] }) {
  const t = useT("overview");
  const f = useFormat();

  // Происшествия к прошлому году.
  const change = data.change_pct;
  const incidentsHint =
    typeof change !== "number" || data.incidents_prev_12m === 0
      ? t("year.incidents.noPrev")
      : change >= SAME_PCT
        ? t("year.incidents.more", { pct: f.percent(change) })
        : change <= -SAME_PCT
          ? t("year.incidents.less", { pct: f.percent(Math.abs(change)) })
          : t("year.incidents.same");

  // Несчастные случаи: «годом ранее было 6, сейчас вдвое больше».
  const acc = data.accidents_12m;
  const accPrev = data.accidents_prev_12m;
  let accidentsHint: string;
  if (accPrev > 0) {
    const ratio = acc / accPrev;
    const cmp =
      ratio >= 1.9 && ratio < 2.1
        ? t("year.cmp.double")
        : ratio >= 2.1
          ? t("year.cmp.times", { ratio: f.number(ratio, { decimals: 1 }) })
          : ratio >= 1.05
            ? t("year.cmp.more", { pct: f.percent(Math.round((ratio - 1) * 100)) })
            : ratio <= 0.95
              ? t("year.cmp.less", { pct: f.percent(Math.round((1 - ratio) * 100)) })
              : t("year.cmp.same");
    accidentsHint = t("year.accidents.hint", { prev: f.number(accPrev), cmp });
  } else {
    accidentsHint = t("year.accidents.noPrev");
  }

  // Не исправлено в срок: «каждое 7-е замечание».
  const share = data.violations_12m > 0 ? data.overdue_12m / data.violations_12m : 0;
  const k = share > 0 ? Math.round(1 / share) : 0;
  const overdueHint =
    data.overdue_12m === 0 ? t("year.overdue.none") : k <= 1 ? t("year.overdue.most") : t("year.overdue.share", { k });

  const fc = data.forecast_3m;
  const prev3 = data.last_3m?.incidents;

  return (
    <section aria-labelledby="year-h" className="flex flex-col gap-2">
      <h2 id="year-h" className="text-[13px] font-semibold text-foreground">
        {t("year.title")}{" "}
        <span className="font-normal text-muted-foreground">
          · {t("year.period", { from: f.date(data.period.from), to: f.date(data.period.to) })}
        </span>
      </h2>
      <div className="grid rounded-lg border bg-card shadow-xs sm:grid-cols-2 xl:grid-cols-4">
        <Cell label={t("year.incidents")} hint={incidentsHint} aside={<Sparkline values={sparkline} label={t("year.sparkline")} />}>
          <Big>{f.number(data.incidents_12m)}</Big>
        </Cell>
        <Cell label={t("year.accidents")} hint={accidentsHint} className="border-t sm:border-t-0 sm:border-l">
          <Big>{f.number(acc)}</Big>
        </Cell>
        <Cell label={t("year.overdue")} hint={overdueHint} className="border-t xl:border-t-0 xl:border-l">
          <Big>{f.number(data.overdue_12m)}</Big>
          <span className="text-sm text-muted-foreground">{t("year.overdue.of", { total: f.number(data.violations_12m) })}</span>
        </Cell>
        <Cell
          label={t("year.forecast")}
          hint={
            fc
              ? typeof prev3 === "number"
                ? t("year.forecast.range", { low: f.number(Math.round(fc.low)), high: f.number(Math.round(fc.high)), prev: f.number(prev3) })
                : t("year.forecast.rangeNoPrev", { low: f.number(Math.round(fc.low)), high: f.number(Math.round(fc.high)) })
              : t("year.forecast.none")
          }
          className="border-t sm:border-l xl:border-t-0"
        >
          {fc ? (
            <>
              <span className="text-sm text-muted-foreground">{t("year.forecast.about")}</span>
              <Big>{f.number(Math.round(fc.expected))}</Big>
              <span className="text-sm text-muted-foreground">{t("year.forecast.unit", { count: Math.round(fc.expected) })}</span>
            </>
          ) : (
            <Big>—</Big>
          )}
        </Cell>
      </div>
    </section>
  );
}

function Big({ children }: { children: ReactNode }) {
  return <span className="text-[28px] leading-tight font-semibold tracking-tight tabular-nums">{children}</span>;
}

function Cell({
  label,
  hint,
  aside,
  children,
  className,
}: {
  label: string;
  hint: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-end justify-between gap-3 px-5 py-4", className)}>
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">{children}</div>
        <div className="mt-1 text-xs text-foreground/80">{hint}</div>
      </div>
      {aside}
    </div>
  );
}

/** Мини-линия без осей: форма ряда, числа — в тексте рядом. */
function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const w = 96;
  const h = 34;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const points = values
    .map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`)
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="hidden shrink-0 text-foreground sm:block">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function YearStripSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <Skeleton className="h-3.5 w-56" />
      <div className="grid rounded-lg border bg-card shadow-xs sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3 px-5 py-4">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3 w-40" />
          </div>
        ))}
      </div>
    </div>
  );
}
