"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Printer, RefreshCw, Sparkles, X } from "lucide-react";

import { ErrorState, Markdown, PageHeader, RiskBadge } from "@/components/hse";
import { useDataSource } from "@/components/shell/DataSourceProvider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiPost, useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import { normalizeRisk, riskLabelKey, riskRank } from "@/lib/risk";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Схемы API                                                           */
/* ------------------------------------------------------------------ */

type KpiResponse = {
  period: { from: string; to: string };
  reduction_pct: number;
  summary: {
    incidents_12m: number;
    serious_12m: number;
    prevented_per_year: number;
    prevented_serious_per_year: number;
    saved_tenge_per_year: number;
    predicted_incidents_next_year: number;
  };
};

type Rating = {
  org_id: string;
  org_name: string;
  total_incidents: number;
  total_violations: number;
  overdue_count: number;
  violations_trend_pct: number | null;
  risk_index: number;
  level: string;
};

type Alert = {
  level: string;
  org_id: string;
  org_name: string;
  message: string;
  recommended_action: string;
  org_risk_level?: string | null;
  org_risk_index?: number | null;
};

type LeadingIndicator =
  | { available: false; reason?: string }
  | {
      available: true;
      lag_months: number;
      correlation: number;
      strength: string;
      months_analyzed: number;
      episode: {
        violations_period: string;
        violations_growth_pct: number;
        incidents_period: string;
        incidents_delta: number;
      } | null;
    };

type Briefing = { briefing: string; period: string };

const STRENGTH: Record<string, "strong" | "moderate" | "weak"> = {
  "сильная": "strong",
  "умеренная": "moderate",
  "слабая": "weak",
};

const MAX_ALERTS = 6;

/**
 * Печать: скрываем сайдбар и верхнюю панель каркаса через :has() — без правки общих файлов.
 * Классы статичные, чтобы Tailwind их увидел.
 */
const PRINT_SHELL = cn(
  "print:[body:has(&)_[data-slot=sidebar]]:hidden",
  "print:[body:has(&)_[data-slot=sidebar-inset]>header]:hidden",
  "print:[body:has(&)_[data-slot=sidebar-inset]]:bg-transparent",
  "print:[body:has(&)]:bg-transparent",
  "print:[body:has(&)_#main>div]:max-w-none",
  "print:[body:has(&)_#main>div]:p-0",
);

export default function ReportPage() {
  const t = useT("report");
  const tc = useT();
  const f = useFormat();
  const { locale } = useLocale();
  const { companyName, industry } = useDataSource();

  const kpi = useApi<KpiResponse>(withQuery("/api/kpi/", { reduction_pct: 20 }));
  const ratings = useApi<{ ratings: Rating[] }>("/api/korgau/ratings");
  const alerts = useApi<{ alerts: Alert[] }>("/api/korgau/alerts");
  const leading = useApi<LeadingIndicator>("/api/korgau/leading-indicator");

  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [briefingBusy, setBriefingBusy] = useState(false);
  const [briefingError, setBriefingError] = useState<unknown>(null);

  // Печать в тёмной теме: на время печати переключаем документ на светлые токены.
  useEffect(() => {
    const root = document.documentElement;
    let wasDark = false;
    const before = () => {
      wasDark = root.classList.contains("dark");
      if (wasDark) root.classList.remove("dark");
    };
    const after = () => {
      if (wasDark) root.classList.add("dark");
      wasDark = false;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  async function generateBriefing() {
    setBriefingBusy(true);
    setBriefingError(null);
    try {
      const res = await apiPost<Briefing>(withQuery("/api/briefing/generate", { lang: locale }));
      setBriefing(res);
    } catch (err) {
      setBriefingError(err);
    } finally {
      setBriefingBusy(false);
    }
  }

  const ratingRows = ratings.data?.ratings ?? [];
  const alertRows = [...(alerts.data?.alerts ?? [])].sort(
    (a, b) => riskRank(normalizeRisk(a.level)) - riskRank(normalizeRisk(b.level)),
  );
  const urgent = alertRows.filter((a) => {
    const lvl = normalizeRisk(a.level);
    return lvl === "critical" || lvl === "high";
  }).length;
  const violations = ratingRows.reduce((s, r) => s + r.total_violations, 0);
  const overdue = ratingRows.reduce((s, r) => s + r.overdue_count, 0);

  const today = new Date();
  const s = kpi.data?.summary;
  const period = kpi.data?.period;

  return (
    <div className={cn("flex flex-col gap-5 print:gap-0", PRINT_SHELL)}>
      <style>{"@media print { @page { size: A4; margin: 14mm 12mm; } }"}</style>

      <PageHeader
        className="print:hidden"
        title={t("title")}
        description={t("subtitle")}
        actions={
          <>
            {!briefing ? (
              <Button variant="outline" onClick={generateBriefing} disabled={briefingBusy}>
                <Sparkles aria-hidden="true" />
                {briefingBusy ? t("briefing.generating") : t("briefing.add")}
              </Button>
            ) : null}
            <Button onClick={() => window.print()} disabled={kpi.loading}>
              <Printer aria-hidden="true" />
              {t("print")}
            </Button>
          </>
        }
      />

      {/* Лист A4 */}
      <article
        aria-label={t("doc.kind")}
        className={cn(
          "mx-auto w-full max-w-[210mm] rounded-lg border bg-card px-6 py-8 text-card-foreground shadow-xs sm:px-12 sm:py-10",
          "print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none",
          "[print-color-adjust:exact]",
        )}
      >
        {/* Шапка */}
        <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 border-b-2 border-foreground pb-5 sm:flex-nowrap">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t("doc.kind")}</div>
            {companyName ? (
              <h2 className="text-2xl leading-tight font-semibold tracking-tight">{companyName}</h2>
            ) : (
              <Skeleton className="h-7 w-56" />
            )}
            <div className="text-[13px] text-muted-foreground">
              {t("doc.subject")}
              {industry ? ` · ${industry}` : null}
            </div>
          </div>
          <div className="shrink-0 space-y-1 text-[13px] tabular-nums sm:text-right">
            {period ? (
              <div className="font-medium">{t("doc.period", { from: f.date(period.from), to: f.date(period.to) })}</div>
            ) : (
              <Skeleton className="h-4 w-52 sm:ml-auto" />
            )}
            <div className="text-muted-foreground">{t("doc.generated", { date: f.dateLong(today) })}</div>
          </div>
        </header>

        <div className="mt-7 flex flex-col gap-8">
          {/* Ключевые показатели */}
          <DocSection title={t("kpi.title")}>
            {kpi.error ? (
              <ErrorState compact error={kpi.error} onRetry={kpi.refetch} />
            ) : (
              <div className="grid grid-cols-2 overflow-hidden rounded-lg border sm:grid-cols-5 print:grid-cols-5">
                <DocStat
                  label={t("kpi.incidents")}
                  value={s ? f.number(s.incidents_12m) : null}
                  hint={s ? t("kpi.incidentsHint", { count: f.number(s.serious_12m) }) : null}
                />
                <DocStat
                  label={t("kpi.violations")}
                  value={ratings.data ? f.number(violations) : null}
                  hint={t("kpi.violationsHint")}
                />
                <DocStat
                  label={t("kpi.overdue")}
                  value={ratings.data ? f.number(overdue) : null}
                  hint={t("kpi.overdueHint")}
                />
                <DocStat
                  label={t("kpi.signals")}
                  value={alerts.data ? f.number(urgent) : null}
                  hint={t("kpi.signalsHint")}
                />
                <DocStat
                  label={t("kpi.forecast")}
                  value={s ? f.number(s.predicted_incidents_next_year) : null}
                  hint={t("kpi.forecastHint")}
                  className="col-span-2 sm:col-span-1 print:col-span-1"
                />
              </div>
            )}
          </DocSection>

          {/* Рейтинг организаций */}
          <DocSection title={t("rating.title")} note={t("rating.note")}>
            {ratings.error ? (
              <ErrorState compact error={ratings.error} onRetry={ratings.refetch} />
            ) : ratings.loading ? (
              <LinesSkeleton rows={6} />
            ) : ratingRows.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">{t("rating.empty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th scope="col" className="py-2 pr-3 font-medium">{t("rating.rank")}</th>
                      <th scope="col" className="py-2 pr-3 font-medium">{tc("common.word.organization")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("rating.index")}</th>
                      <th scope="col" className="py-2 pr-3 font-medium">{tc("common.risk.level")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("rating.incidents")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("rating.violations")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("rating.overdue")}</th>
                      <th scope="col" className="py-2 text-right font-medium">{t("rating.trend")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ratingRows.map((r, i) => {
                      const trend = r.violations_trend_pct;
                      return (
                        <tr key={r.org_id} className="border-b border-border-subtle last:border-0 break-inside-avoid">
                          <td className="py-2 pr-3 text-muted-foreground tabular-nums">{i + 1}</td>
                          <td className="py-2 pr-3 font-medium">{r.org_name}</td>
                          <td className="py-2 pr-3 text-right font-semibold tabular-nums">
                            {f.number(r.risk_index, { decimals: 0 })}
                          </td>
                          <td className="py-2 pr-3">
                            <RiskBadge level={r.level ?? r.risk_index} />
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">{f.number(r.total_incidents)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{f.number(r.total_violations)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{f.number(r.overdue_count)}</td>
                          <td
                            className={cn(
                              "py-2 text-right tabular-nums",
                              typeof trend === "number" && trend > 0 && "text-destructive",
                            )}
                          >
                            {typeof trend === "number" ? f.percent(trend, { signed: true }) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </DocSection>

          {/* Сигналы */}
          <DocSection title={t("alerts.title")} note={t("alerts.note")}>
            {alerts.error ? (
              <ErrorState compact error={alerts.error} onRetry={alerts.refetch} />
            ) : alerts.loading ? (
              <LinesSkeleton rows={4} />
            ) : alertRows.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">{t("alerts.empty")}</p>
            ) : (
              <>
                <ul className="flex flex-col divide-y divide-border-subtle rounded-lg border">
                  {alertRows.slice(0, MAX_ALERTS).map((a, i) => {
                    const prio = normalizeRisk(a.level);
                    const orgRisk = normalizeRisk(a.org_risk_level ?? a.org_risk_index);
                    return (
                      <li key={`${a.org_id}-${i}`} className="flex flex-col gap-1.5 px-4 py-3 break-inside-avoid">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <RiskBadge level={a.level} label={t("alerts.priority", { level: tc(riskLabelKey(prio)) })} />
                          <span className="text-[13px] font-semibold">{a.org_name}</span>
                          {orgRisk ? (
                            <RiskBadge
                              variant="dot"
                              level={orgRisk}
                              label={t("alerts.orgRisk", { level: tc(riskLabelKey(orgRisk)).toLowerCase() })}
                              className="text-xs text-muted-foreground"
                            />
                          ) : null}
                        </div>
                        <div className="text-[13px]">{a.message}</div>
                        {a.recommended_action ? (
                          <div className="text-[13px] text-muted-foreground">
                            <span className="font-medium text-foreground">{t("alerts.action")}: </span>
                            {a.recommended_action}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                {alertRows.length > MAX_ALERTS ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("alerts.more", { count: alertRows.length - MAX_ALERTS })}
                  </p>
                ) : null}
              </>
            )}
          </DocSection>

          <div className="grid gap-8 sm:grid-cols-2 print:grid-cols-2">
            {/* Опережающий индикатор */}
            <DocSection title={t("leading.title")}>
              {leading.error ? (
                <ErrorState compact error={leading.error} onRetry={leading.refetch} />
              ) : !leading.data ? (
                <LinesSkeleton rows={3} />
              ) : !leading.data.available ? (
                <p className="text-[13px] text-muted-foreground">{t("leading.unavailable")}</p>
              ) : (
                <div className="flex flex-col gap-2 text-[13px] leading-relaxed">
                  <p className="font-medium">
                    {t("leading.main", { lag: tc("common.count.months", { count: leading.data.lag_months }) })}
                  </p>
                  <p className="text-muted-foreground tabular-nums">
                    {t("leading.stats", {
                      r: f.number(leading.data.correlation, { decimals: 2, minDecimals: 2 }),
                      strength: STRENGTH[leading.data.strength]
                        ? t(`leading.strength.${STRENGTH[leading.data.strength]}`)
                        : leading.data.strength,
                      months: tc("common.count.months", { count: leading.data.months_analyzed }),
                    })}
                  </p>
                  {leading.data.episode ? (
                    <p className="text-muted-foreground tabular-nums">
                      {locale === "ru"
                        ? t("leading.episode", {
                            vPeriod: leading.data.episode.violations_period,
                            iPeriod: leading.data.episode.incidents_period,
                            growth: f.percent(leading.data.episode.violations_growth_pct),
                            delta: f.number(leading.data.episode.incidents_delta),
                          })
                        : t("leading.episodeShort", {
                            growth: f.percent(leading.data.episode.violations_growth_pct),
                            lag: tc("common.count.months", { count: leading.data.lag_months }),
                            delta: f.number(leading.data.episode.incidents_delta),
                          })}
                    </p>
                  ) : null}
                </div>
              )}
            </DocSection>

            {/* Экономика */}
            <DocSection title={t("economy.title")}>
              {kpi.error ? (
                <ErrorState compact error={kpi.error} onRetry={kpi.refetch} />
              ) : !s || !kpi.data ? (
                <LinesSkeleton rows={3} />
              ) : (
                <div className="flex flex-col gap-3">
                  <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[13px]">
                    <dt className="text-muted-foreground">{t("economy.saved")}</dt>
                    <dd className="text-right font-semibold tabular-nums">
                      {f.money(s.saved_tenge_per_year, { compact: true })}
                    </dd>
                    <dt className="text-muted-foreground">{t("economy.prevented")}</dt>
                    <dd className="text-right tabular-nums">
                      {f.number(s.prevented_per_year, { decimals: s.prevented_per_year < 10 ? 1 : 0 })}
                    </dd>
                    <dt className="text-muted-foreground">{t("economy.serious")}</dt>
                    <dd className="text-right tabular-nums">{f.number(s.prevented_serious_per_year, { decimals: 1 })}</dd>
                  </dl>
                  <p className="text-xs leading-relaxed text-subtle-foreground">
                    {t("economy.note", { pct: f.percent(kpi.data.reduction_pct) })}
                  </p>
                </div>
              )}
            </DocSection>
          </div>

          {/* Брифинг ИИ — по кнопке */}
          {briefingBusy ? (
            <DocSection title={t("briefing.title")}>
              <div className="flex flex-col gap-2.5" aria-busy="true">
                <div className="text-[13px] text-muted-foreground">{t("briefing.generating")}</div>
                <Skeleton className="h-3.5 w-11/12" />
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3.5 w-5/6" />
                <Skeleton className="h-3.5 w-2/3" />
              </div>
            </DocSection>
          ) : briefingError ? (
            <DocSection title={t("briefing.title")} className="print:hidden">
              <ErrorState
                compact
                error={briefingError}
                description={tc("common.error.ai")}
                onRetry={generateBriefing}
              />
            </DocSection>
          ) : briefing ? (
            <DocSection
              title={t("briefing.title")}
              note={t("briefing.period", { period: briefing.period })}
              actions={
                <div className="flex gap-1 print:hidden">
                  <Button variant="ghost" size="xs" onClick={generateBriefing}>
                    <RefreshCw aria-hidden="true" />
                    {t("briefing.refresh")}
                  </Button>
                  <Button variant="ghost" size="xs" onClick={() => setBriefing(null)}>
                    <X aria-hidden="true" />
                    {t("briefing.remove")}
                  </Button>
                </div>
              }
            >
              <Markdown className="text-[13px]">{briefing.briefing}</Markdown>
            </DocSection>
          ) : null}
        </div>

        {/* Подвал */}
        <footer className="mt-10 flex flex-wrap justify-between gap-x-6 gap-y-1 border-t pt-3 text-xs text-subtle-foreground">
          <span>{t("doc.footer", { company: companyName, date: f.date(today) })}</span>
          <span>{t("doc.confidential")}</span>
        </footer>
      </article>
    </div>
  );
}

function DocSection({
  title,
  note,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  note?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-3 break-inside-avoid-page", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-[15px] leading-snug font-semibold">{title}</h3>
          {note ? <p className="text-xs leading-relaxed text-muted-foreground">{note}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function DocStat({
  label,
  value,
  hint,
  className,
}: {
  label: ReactNode;
  value: ReactNode | null;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5 border-border-subtle px-3.5 py-3 max-sm:border-b sm:border-l sm:first:border-l-0 print:border-b-0 print:border-l print:first:border-l-0",
        className,
      )}
    >
      <div className="text-xs leading-snug text-muted-foreground">{label}</div>
      {value === null ? (
        <Skeleton className="h-6 w-14" />
      ) : (
        <div className="text-[22px] leading-none font-semibold tracking-tight tabular-nums">{value}</div>
      )}
      {hint ? <div className="text-[11px] leading-snug text-subtle-foreground">{hint}</div> : null}
    </div>
  );
}

function LinesSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-2.5" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={cn("h-4", i % 3 === 2 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  );
}
