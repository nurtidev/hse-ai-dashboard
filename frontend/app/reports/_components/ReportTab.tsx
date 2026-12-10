"use client";

import { useState, type ReactNode } from "react";
import { Printer, RefreshCw, Sparkles, X } from "lucide-react";

import { ErrorState, LevelBadge, Markdown, UrgencyBadge } from "@/components/hse";
import { useDataSource } from "@/components/shell/DataSourceProvider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiPost, useApi, withQuery } from "@/lib/api";
import { formatMonthRange, formatNumber, formatPercent, useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import { episodeRanges, leadingStrength, type LeadingIndicator } from "@/lib/leading";
import { useMeasures } from "@/lib/measures";
import { urgencyRank, usePlain } from "@/lib/plain";
import { cn } from "@/lib/utils";

import type { Briefing, KpiResponse, OrgRow, SummaryResponse } from "./types";

const MAX_TODO = 6;
const MAX_MEASURES = 6;

/** «Отчёт для руководства»: лист A4 для печати (@media print в globals.css) + итоги недели от ИИ по кнопке. */
export function ReportTab() {
  const t = useT("report");
  const tc = useT();
  const f = useFormat();
  const p = usePlain();
  const { locale } = useLocale();
  const { companyName, industry } = useDataSource();

  const kpi = useApi<KpiResponse>(withQuery("/api/kpi/", { reduction_pct: 20 }));
  const summary = useApi<SummaryResponse>(withQuery("/api/summary", { lang: locale }));
  const orgs = useApi<{ orgs: OrgRow[] }>("/api/orgs");
  const leading = useApi<LeadingIndicator>("/api/korgau/leading-indicator");
  const measures = useMeasures({});

  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [briefingBusy, setBriefingBusy] = useState(false);
  const [briefingError, setBriefingError] = useState<unknown>(null);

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

  const orgRows = [...(orgs.data?.orgs ?? [])].sort(
    (a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.risk_index - a.risk_index,
  );
  const sum = summary.data;
  const todo = [...(sum?.todo ?? [])].sort((a, b) => urgencyRank(a.urgency) - urgencyRank(b.urgency));
  const todayCount = todo.filter((x) => x.urgency === "today").length;

  const measureItems = measures.data?.items ?? [];
  const openMeasures = measureItems.filter((m) => m.status !== "done");
  const overdueMeasures = openMeasures.filter((m) => m.overdue).length;
  const done30 = measures.data?.summary.done_30d ?? 0;

  const today = new Date();
  const s = kpi.data?.summary;
  const period = sum?.period ?? kpi.data?.period;
  const fc = sum?.forecast_3m ?? null;
  const forecastText = p.forecastSentence(fc);

  return (
    <div className="flex flex-col gap-5 print:gap-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="max-w-2xl text-[13px] text-muted-foreground">{t("subtitle")}</p>
        <div className="flex flex-wrap gap-2">
          {!briefing ? (
            <Button variant="outline" onClick={generateBriefing} disabled={briefingBusy}>
              <Sparkles aria-hidden="true" />
              {briefingBusy ? t("briefing.generating") : t("briefing.add")}
            </Button>
          ) : null}
          <Button onClick={() => window.print()} disabled={kpi.loading || summary.loading}>
            <Printer aria-hidden="true" />
            {t("print")}
          </Button>
        </div>
      </div>

      {/* Лист A4 */}
      <article
        aria-label={t("doc.kind")}
        className={cn(
          "mx-auto w-full max-w-[210mm] rounded-lg border bg-card px-5 py-7 text-card-foreground shadow-xs sm:px-12 sm:py-10",
          "print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none",
        )}
      >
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
          {/* Главное за 12 месяцев */}
          <DocSection title={t("stats.title")}>
            {summary.error ? (
              <ErrorState compact error={summary.error} onRetry={summary.refetch} />
            ) : (
              <div className="grid grid-cols-2 overflow-hidden rounded-lg border sm:grid-cols-5 print:grid-cols-5">
                <DocStat
                  label={t("stats.incidents")}
                  value={sum ? f.number(sum.incidents_12m) : null}
                  hint={sum ? t("stats.incidentsHint", { count: f.number(sum.accidents_12m) }) : null}
                />
                <DocStat
                  label={t("stats.remarks")}
                  value={sum ? f.number(sum.violations_12m) : null}
                  hint={t("stats.remarksHint")}
                />
                <DocStat
                  label={t("stats.overdue")}
                  value={sum ? f.number(sum.overdue_12m) : null}
                  hint={t("stats.overdueHint")}
                />
                <DocStat
                  label={t("stats.today")}
                  value={sum ? f.number(todayCount) : null}
                  hint={t("stats.todayHint")}
                />
                <DocStat
                  label={t("stats.forecast")}
                  value={sum ? (fc ? f.number(Math.round(fc.expected)) : "—") : null}
                  hint={
                    sum
                      ? fc
                        ? t("stats.forecastHint", { low: f.number(Math.round(fc.low)), high: f.number(Math.round(fc.high)) })
                        : t("stats.forecastNone")
                      : null
                  }
                  className="col-span-2 sm:col-span-1 print:col-span-1"
                />
              </div>
            )}
            {/* Та же фраза, что на «Сводке» (forecast_3m из /api/summary) */}
            {forecastText ? <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{forecastText}.</p> : null}
          </DocSection>

          {/* Организации по уровню опасности */}
          <DocSection title={t("orgs.title")} note={t("orgs.note")}>
            {orgs.error ? (
              <ErrorState compact error={orgs.error} onRetry={orgs.refetch} />
            ) : orgs.loading ? (
              <LinesSkeleton rows={6} />
            ) : orgRows.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">{t("orgs.empty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th scope="col" className="py-2 pr-3 font-medium">{t("orgs.rank")}</th>
                      <th scope="col" className="py-2 pr-3 font-medium">{tc("common.word.organization")}</th>
                      <th scope="col" className="py-2 pr-3 font-medium">{t("orgs.level")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("orgs.incidents")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("orgs.remarks")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("orgs.overdue")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("orgs.trend")}</th>
                      <th scope="col" className="py-2 text-right font-medium">{t("orgs.measures")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orgRows.map((r, i) => {
                      const trend = r.violations_trend_pct;
                      return (
                        <tr key={r.org_id} className="border-b border-border-subtle break-inside-avoid last:border-0">
                          <td className="py-2 pr-3 text-muted-foreground tabular-nums">{r.rank ?? i + 1}</td>
                          <td className="py-2 pr-3 font-medium">{r.org_name}</td>
                          <td className="py-2 pr-3">
                            <LevelBadge level={r.level ?? r.risk_index} value={r.risk_index} />
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">{f.number(r.total_incidents)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{f.number(r.total_violations)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{f.number(r.overdue_count)}</td>
                          <td
                            className={cn(
                              "py-2 pr-3 text-right tabular-nums",
                              typeof trend === "number" && trend > 0 && "text-destructive",
                            )}
                          >
                            {typeof trend === "number" ? f.percent(trend, { signed: true }) : "—"}
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            {typeof r.measures_open === "number" ? f.number(r.measures_open) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </DocSection>

          {/* Что требует внимания */}
          <DocSection title={t("attention.title")} note={t("attention.note")}>
            {summary.error ? (
              <ErrorState compact error={summary.error} onRetry={summary.refetch} />
            ) : summary.loading ? (
              <LinesSkeleton rows={4} />
            ) : todo.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">{t("attention.empty")}</p>
            ) : (
              <>
                <ul className="flex flex-col divide-y divide-border-subtle rounded-lg border">
                  {todo.slice(0, MAX_TODO).map((a) => (
                    <li key={a.id} className="flex flex-col gap-1.5 px-4 py-3 break-inside-avoid">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="text-[13px] font-semibold">{a.org_name}</span>
                          {a.org_level ? <LevelBadge level={a.org_level} /> : null}
                        </div>
                        <UrgencyBadge urgency={a.urgency} withLabel />
                      </div>
                      <div className="text-[13px]">{p.signalSentence(a)}</div>
                      {a.recommended_action ? (
                        <div className="text-[13px] text-muted-foreground">
                          <span className="font-medium text-foreground">{t("attention.action")}: </span>
                          {a.recommended_action}
                        </div>
                      ) : null}
                      <div className={cn("text-xs", a.measure_id ? "text-brand-strong" : "text-subtle-foreground")}>
                        {t(a.measure_id ? "attention.measure" : "attention.noMeasure")}
                      </div>
                    </li>
                  ))}
                </ul>
                {todo.length > MAX_TODO ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("attention.more", { count: todo.length - MAX_TODO })}
                  </p>
                ) : null}
              </>
            )}
          </DocSection>

          {/* Меры */}
          <DocSection title={t("measures.title")}>
            {measures.error && !measures.data ? (
              measures.unavailable ? (
                <p className="text-[13px] text-muted-foreground">{tc("measures.toast.unavailable")}</p>
              ) : (
                <ErrorState compact error={measures.error} onRetry={measures.refetch} />
              )
            ) : !measures.data ? (
              <LinesSkeleton rows={3} />
            ) : (
              <div className="flex flex-col gap-3">
                <dl className="grid grid-cols-3 overflow-hidden rounded-lg border">
                  <MeasureStat label={t("measures.open")} value={f.number(openMeasures.length)} />
                  <MeasureStat
                    label={t("measures.overdue")}
                    value={f.number(overdueMeasures)}
                    className={overdueMeasures > 0 ? "text-destructive" : undefined}
                  />
                  <MeasureStat label={t("measures.done30")} value={f.number(done30)} />
                </dl>
                {openMeasures.length === 0 ? (
                  <p className="text-[13px] text-muted-foreground">{t("measures.empty")}</p>
                ) : (
                  <>
                    <ul className="flex flex-col divide-y divide-border-subtle text-[13px]">
                      {openMeasures.slice(0, MAX_MEASURES).map((m) => (
                        <li
                          key={m.id}
                          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2 break-inside-avoid"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="font-medium">{m.title}</span>
                            {m.org_name ? <span className="text-muted-foreground"> · {m.org_name}</span> : null}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 text-xs tabular-nums",
                              m.overdue ? "font-medium text-destructive" : "text-muted-foreground",
                            )}
                          >
                            {m.owner} · {t("measures.due", { date: f.date(m.due) })}
                            {m.overdue ? ` · ${t("measures.overdueMark")}` : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {openMeasures.length > MAX_MEASURES ? (
                      <p className="text-xs text-muted-foreground">
                        {t("measures.more", { count: openMeasures.length - MAX_MEASURES })}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            )}
          </DocSection>

          <div className="grid gap-8 sm:grid-cols-2 print:grid-cols-2">
            {/* Ранний сигнал */}
            <DocSection title={t("early.title")}>
              {leading.error ? (
                <ErrorState compact error={leading.error} onRetry={leading.refetch} />
              ) : !leading.data ? (
                <LinesSkeleton rows={3} />
              ) : !leading.data.available ? (
                <p className="text-[13px] text-muted-foreground">{t("early.unavailable")}</p>
              ) : (
                <EarlySignal data={leading.data} />
              )}
            </DocSection>

            {/* Сколько можно сберечь */}
            <DocSection title={t("savings.title")}>
              {kpi.error ? (
                <ErrorState compact error={kpi.error} onRetry={kpi.refetch} />
              ) : !s || !kpi.data ? (
                <LinesSkeleton rows={3} />
              ) : (
                <div className="flex flex-col gap-3">
                  <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[13px]">
                    <dt className="text-muted-foreground">
                      {t("savings.lead", { pct: f.percent(kpi.data.reduction_pct) })}
                    </dt>
                    <dd className="text-right font-semibold tabular-nums">
                      {f.money(s.saved_tenge_per_year, { compact: true })}
                    </dd>
                    <dt className="text-muted-foreground">{t("savings.prevented")}</dt>
                    <dd className="text-right tabular-nums">
                      {f.number(s.prevented_per_year, { decimals: s.prevented_per_year < 10 ? 1 : 0 })}
                    </dd>
                    <dt className="text-muted-foreground">{t("savings.serious")}</dt>
                    <dd className="text-right tabular-nums">{f.number(s.prevented_serious_per_year, { decimals: 1 })}</dd>
                  </dl>
                  <p className="text-xs leading-relaxed text-subtle-foreground">{t("savings.note")}</p>
                </div>
              )}
            </DocSection>
          </div>

          {/* Итоги недели от ИИ — по кнопке */}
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
              <ErrorState compact error={briefingError} description={tc("common.error.ai")} onRetry={generateBriefing} />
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

        <footer className="mt-10 flex flex-wrap justify-between gap-x-6 gap-y-1 border-t pt-3 text-xs text-subtle-foreground">
          <span>{t("doc.footer", { company: companyName, date: f.date(today) })}</span>
          <span>{t("doc.confidential")}</span>
        </footer>
      </article>
    </div>
  );
}

/** «Ранний сигнал» простыми словами: без корреляции, только опережение, сила связи и пример. */
function EarlySignal({ data }: { data: Extract<LeadingIndicator, { available: true }> }) {
  const t = useT("report");
  const tc = useT();
  const { locale } = useLocale();
  const e = data.episode;
  const r = episodeRanges(e);
  const example =
    e && r
      ? t(e.incidents_delta > 0 ? "early.episode" : "early.episodeNoDelta", {
          vperiod: formatMonthRange(locale, r.violations.from, r.violations.to),
          iperiod: formatMonthRange(locale, r.incidents.from, r.incidents.to),
          pct: formatPercent(locale, e.violations_growth_pct),
          delta: formatNumber(locale, e.incidents_delta),
        })
      : null;
  return (
    <div className="flex flex-col gap-2 text-[13px] leading-relaxed">
      <p className="font-medium">
        {t("early.main", { lag: tc("common.count.months", { count: data.lag_months }) })}
      </p>
      <p className="text-muted-foreground tabular-nums">
        {t("early.strength", {
          strength: tc(`common.leading.strength.${leadingStrength(data)}`),
          months: tc("common.count.months", { count: data.months_analyzed }),
        })}
      </p>
      {example ? <p className="text-muted-foreground tabular-nums">{example}</p> : null}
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

function MeasureStat({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 border-l border-border-subtle px-3.5 py-2.5 first:border-l-0">
      <dt className="text-xs leading-snug text-muted-foreground">{label}</dt>
      <dd className={cn("text-lg leading-none font-semibold tabular-nums", className)}>{value}</dd>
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
