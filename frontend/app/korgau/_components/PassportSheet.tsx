"use client";

import type { ReactNode } from "react";
import { ClipboardCheck } from "lucide-react";

import { ErrorState, KpiStat, RiskBadge } from "@/components/hse";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useT, type ScopedTFunction } from "@/lib/i18n";
import { normalizeRisk, riskLabelKey } from "@/lib/risk";

import { IndexBar } from "./RatingTable";
import type { OrgPassport, OrgRating, RiskFactor } from "./types";

const FACTOR_KEYS = ["severity", "violations", "overdue", "trend"] as const;
type FactorKey = (typeof FACTOR_KEYS)[number];

function isFactorKey(k: string): k is FactorKey {
  return (FACTOR_KEYS as readonly string[]).includes(k);
}

export function PassportSheet({
  org,
  open,
  onOpenChange,
}: {
  /** Последняя выбранная организация: остаётся, пока панель закрывается. */
  org: OrgRating | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT("audits");
  const tc = useT();
  const f = useFormat();
  const { data: passport, error, loading, refetch } = useApi<OrgPassport>(
    org ? `/api/korgau/passport/${encodeURIComponent(org.org_id)}` : null,
  );

  const level = org ? normalizeRisk(org.level) : null;

  return (
    <Sheet open={open && org !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto data-[side=right]:sm:max-w-lg">
        {org ? (
          <>
            <SheetHeader className="gap-1 px-6 pt-5 pb-4">
              <div className="text-xs text-muted-foreground">{t("passport.title")}</div>
              <SheetTitle className="pr-8 text-lg font-semibold">{org.org_name}</SheetTitle>
              <SheetDescription className="sr-only">{t("passport.indexCaption")}</SheetDescription>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-[32px] leading-none font-semibold tracking-tight tabular-nums">
                    {f.number(org.risk_index, { decimals: 1 })}
                  </span>
                  <span className="text-sm text-muted-foreground">/ 100</span>
                </div>
                <RiskBadge level={org.level} size="md" label={tc(riskLabelKey(level))} />
              </div>
              <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                <IndexBar value={org.risk_index} level={org.level} className="w-full max-w-60" />
                <span className="shrink-0">{t("passport.indexCaption")}</span>
              </div>
            </SheetHeader>

            <Separator />

            <section className="px-6 py-5">
              <h3 className="text-sm font-semibold">{t("passport.decomposition")}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                {t("passport.decompositionHint")}
              </p>
              <ul className="mt-4 flex flex-col gap-4">
                {org.factors.map((factor) => (
                  <FactorRow key={factor.key} factor={factor} />
                ))}
              </ul>
            </section>

            <Separator />

            <section className="px-6 py-5">
              <h3 className="text-sm font-semibold">{t("passport.metrics")}</h3>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-5">
                <KpiStat card={false} label={t("passport.incidents12m")} value={org.total_incidents} />
                <KpiStat card={false} label={t("passport.violations12m")} value={org.total_violations} />
                <KpiStat
                  card={false}
                  label={t("passport.overdue")}
                  value={org.overdue_count}
                  hint={t("passport.overdueHint", { share: f.percent(org.overdue_share, { fraction: true }) })}
                />
                <KpiStat
                  card={false}
                  label={t("passport.trend3m")}
                  value={f.percent(org.violations_trend_pct, { signed: true })}
                  hint={t("passport.trend3mHint")}
                />
                {loading ? (
                  <>
                    <MetricSkeleton />
                    <MetricSkeleton />
                  </>
                ) : passport ? (
                  <>
                    <KpiStat
                      card={false}
                      label={t("passport.incidents3m")}
                      value={passport.incidents_last_3m}
                      delta={
                        passport.trend_pct !== null
                          ? { value: passport.trend_pct, good: "down", label: t("passport.trend3mHint") }
                          : undefined
                      }
                    />
                    <KpiStat
                      card={false}
                      label={t("passport.forecast30d")}
                      value={passport.forecast_next_30d ?? "—"}
                      hint={t("passport.forecast30dHint")}
                    />
                  </>
                ) : null}
              </div>
            </section>

            {error ? (
              <>
                <Separator />
                <ErrorState compact error={error} onRetry={refetch} />
              </>
            ) : null}

            {loading ? (
              <>
                <Separator />
                <div className="flex flex-col gap-3 px-6 py-5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-4/5" />
                  <Skeleton className="h-3.5 w-3/5" />
                </div>
              </>
            ) : null}

            {passport ? (
              <>
                {Object.keys(passport.top_violations).length > 0 ? (
                  <>
                    <Separator />
                    <PassportBlock title={t("passport.topViolations")} hint={t("passport.topViolationsHint")}>
                      <ul className="flex flex-col gap-2">
                        {Object.entries(passport.top_violations)
                          .sort((a, b) => b[1] - a[1])
                          .map(([category, count]) => (
                            <li key={category} className="flex items-center justify-between gap-3 text-[13px]">
                              <span>{category}</span>
                              <span className="text-muted-foreground tabular-nums">
                                {tc("common.count.violations", { count: f.number(count) })}
                              </span>
                            </li>
                          ))}
                      </ul>
                    </PassportBlock>
                  </>
                ) : null}

                <Separator />
                <PassportBlock title={t("passport.actions")}>
                  <ul className="flex flex-col gap-2.5">
                    {passportActions(passport, t).map((text) => (
                      <li key={text} className="flex gap-2.5 text-[13px] leading-relaxed">
                        <ClipboardCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                </PassportBlock>
              </>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/** Меры по паспорту: та же логика, что в бэкенде, но с переводом на казахский. */
function passportActions(p: OrgPassport, t: ScopedTFunction<"audits">): string[] {
  const actions: string[] = [];
  if (p.unresolved_recent > 0) actions.push(t("passport.action.unresolved", { count: p.unresolved_recent }));
  const top = Object.entries(p.top_violations).sort((a, b) => b[1] - a[1])[0];
  if (top) actions.push(t("passport.action.topCategory", { category: top[0] }));
  if (!actions.length) actions.push(t("passport.action.keep"));
  return actions;
}

function PassportBlock({ title, hint, children }: { title: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="px-6 py-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function MetricSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-3 w-28" />
      <Skeleton className="h-7 w-16" />
    </div>
  );
}

/** Строка фактора: вклад в баллах, полоса до двойной медианы, отметка вклада медианной организации. */
function FactorRow({ factor }: { factor: RiskFactor }) {
  const t = useT("audits");
  const f = useFormat();
  const label = isFactorKey(factor.key) ? t(`passport.factor.${factor.key}`) : factor.label;
  const max = factor.weight * 100; // вдвое хуже медианы
  const pct = max > 0 ? Math.min(100, (factor.contribution / max) * 100) : 0;
  const worse = factor.ratio_to_median > 1.05;
  const better = factor.ratio_to_median < 0.95;

  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium">{label}</span>
        <span className="shrink-0 text-[13px] font-semibold tabular-nums">
          {t("passport.points", { count: f.number(factor.contribution, { decimals: 1 }) })}
        </span>
      </div>
      <div className="relative h-2 rounded-full bg-muted" aria-hidden="true">
        <div className="absolute inset-y-0 left-0 rounded-full bg-chart-1/80" style={{ width: `${pct}%` }} />
        <div
          className="absolute -top-1 left-1/2 h-4 w-px -translate-x-1/2 bg-foreground/50"
          title={t("passport.factor.median")}
        />
      </div>
      <div className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span className={worse ? "text-destructive" : better ? "text-brand" : undefined}>
          {t("passport.factor.ratio", { ratio: f.number(factor.ratio_to_median, { decimals: 2 }) })}
        </span>
        <span className="tabular-nums">
          {t("passport.factor.weight", { weight: f.percent(factor.weight, { fraction: true }) })}
        </span>
      </div>
    </li>
  );
}
