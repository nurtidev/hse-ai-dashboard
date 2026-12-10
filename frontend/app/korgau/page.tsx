"use client";

import { useCallback, useState } from "react";

import { ErrorState, kpiGridClass, KpiRowSkeleton, KpiStat, PageHeader, SectionCard } from "@/components/hse";
import { useCompany } from "@/components/shell/DataSourceProvider";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";

import { useAsOf, windowDates } from "../_components/dates";
import { AlertsList } from "./_components/AlertsList";
import {
  CategoryBarsCard,
  LeadingIndicatorChart,
  ResolutionStatusCard,
  ViolationsDynamicsChart,
} from "./_components/Charts";
import { PassportSheet } from "./_components/PassportSheet";
import { RatingTable } from "./_components/RatingTable";
import {
  fullMonths,
  statusFromApi,
  type AuditAlert,
  type AuditStats,
  type IncidentStats,
  type LeadingIndicator,
  type OrgRating,
} from "./_components/types";

export default function AuditsPage() {
  const t = useT("audits");
  const f = useFormat();
  const company = useCompany();

  const asOf = useAsOf();
  // KPI, статусы и категории — за 12 мес. до последней даты в данных (как рейтинг, «Обзор» и «Отчёт»);
  // помесячная динамика и рост за 3 мес. — по всей истории.
  const cur = asOf ? windowDates(asOf.date, 12) : null;
  const stats12 = useApi<AuditStats>(
    asOf === undefined ? null : withQuery("/api/korgau/stats", { date_from: cur?.from, date_to: cur?.to }),
  );
  const stats = useApi<AuditStats>("/api/korgau/stats");
  const ratings = useApi<{ ratings: OrgRating[] }>("/api/korgau/ratings");
  const alerts = useApi<{ alerts: AuditAlert[] }>("/api/korgau/alerts");
  const leading = useApi<LeadingIndicator>("/api/korgau/leading-indicator");
  const incidentStats = useApi<IncidentStats>("/api/incidents/stats");

  const [passportOrg, setPassportOrg] = useState<OrgRating | null>(null);
  const [passportOpen, setPassportOpen] = useState(false);
  const openPassport = useCallback((org: OrgRating) => {
    setPassportOrg(org);
    setPassportOpen(true);
  }, []);

  const s = stats.data;
  const s12 = stats12.data;
  const series = s?.monthly_series ?? [];
  const alertList = alerts.data?.alerts ?? [];

  return (
    <>
      <PageHeader
        eyebrow={[company, asOf ? t("asOf", { date: f.date(asOf.date) }) : null].filter(Boolean).join(" · ") || undefined}
        title={t("title")}
        description={t("subtitle")}
      />

      {asOf === undefined || stats12.loading || stats.loading ? (
        <KpiRowSkeleton count={5} />
      ) : stats12.error || stats.error ? (
        <SectionCard>
          <ErrorState
            compact
            error={stats12.error ?? stats.error}
            onRetry={() => {
              stats12.refetch();
              stats.refetch();
            }}
          />
        </SectionCard>
      ) : s12 && s ? (
        <KpiRow stats={s12} series={series} />
      ) : null}

      <div className="grid gap-3 lg:grid-cols-3">
        <ViolationsDynamicsChart
          className="lg:col-span-2"
          series={series}
          loading={stats.loading}
          error={stats.error}
          onRetry={stats.refetch}
        />
        <ResolutionStatusCard
          resolution={s12?.resolution_status}
          loading={asOf === undefined || stats12.loading}
          error={stats12.error}
          onRetry={stats12.refetch}
        />
      </div>

      <SectionCard title={t("rating.title")} description={t("rating.subtitle")} flush>
        {ratings.error ? (
          <ErrorState compact error={ratings.error} onRetry={ratings.refetch} />
        ) : (
          <RatingTable data={ratings.data?.ratings ?? []} loading={ratings.loading} onOpen={openPassport} />
        )}
      </SectionCard>

      <div className="grid items-start gap-3 lg:grid-cols-3">
        <SectionCard
          className="lg:col-span-2"
          title={t("alerts.title")}
          description={t("alerts.subtitle")}
          actions={
            alerts.data ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {t("alerts.count", { count: alertList.length })}
              </span>
            ) : null
          }
          flush
        >
          {alerts.error ? (
            <ErrorState compact error={alerts.error} onRetry={alerts.refetch} />
          ) : (
            <AlertsList alerts={alertList} loading={alerts.loading} />
          )}
        </SectionCard>
        <CategoryBarsCard
          byCategory={s12?.by_category}
          loading={asOf === undefined || stats12.loading}
          error={stats12.error}
          onRetry={stats12.refetch}
        />
      </div>

      <LeadingIndicatorChart
        indicator={leading.data}
        violations={series}
        incidents={incidentStats.data?.monthly_series ?? []}
        loading={leading.loading || incidentStats.loading || stats.loading}
        error={leading.error ?? incidentStats.error}
        onRetry={() => {
          leading.refetch();
          incidentStats.refetch();
        }}
      />

      <PassportSheet org={passportOrg} open={passportOpen} onOpenChange={setPassportOpen} />
    </>
  );
}

function KpiRow({ stats, series }: { stats: AuditStats; series: AuditStats["monthly_series"] }) {
  const t = useT("audits");
  const f = useFormat();

  const obs = stats.total_observations;
  const viol = stats.total_violations;
  let overdue = 0;
  for (const [k, v] of Object.entries(stats.resolution_status ?? {})) {
    if (statusFromApi(k) === "overdue") overdue += v;
  }

  // Рост за 3 мес.: три последних завершённых месяца к трём предыдущим.
  const full = fullMonths(series);
  const last3 = full.slice(-3);
  const prev3 = full.slice(-6, -3);
  const sum = (a: { count: number }[]) => a.reduce((x, p) => x + p.count, 0);
  const cur = sum(last3);
  const prev = sum(prev3);
  const growth = prev3.length === 3 && prev > 0 ? ((cur - prev) / prev) * 100 : null;
  const period =
    last3.length === 3 ? `${f.month(last3[0].month, "shortNoYear")}–${f.month(last3[2].month)}` : "";

  return (
    <div className={kpiGridClass(5)}>
      <KpiStat label={t("kpi.observations")} value={obs} hint={t("kpi.observationsHint")} />
      <KpiStat
        label={t("kpi.violations")}
        value={viol}
        hint={t("kpi.violationsHint", { share: f.percent(obs ? (viol / obs) * 100 : null) })}
        sparkline={full.slice(-12).map((p) => p.count)}
      />
      <KpiStat
        label={t("kpi.goodShare")}
        value={obs ? f.number((stats.total_good_practices / obs) * 100) : "—"}
        unit="%"
        hint={t("kpi.goodHint", { count: f.number(stats.total_good_practices) })}
      />
      <KpiStat
        label={t("kpi.overdue")}
        value={overdue}
        hint={t("kpi.overdueHint", { share: f.percent(viol ? (overdue / viol) * 100 : null) })}
      />
      <KpiStat
        label={t("kpi.growth3m")}
        value={growth === null ? "—" : signed(f.number(Math.abs(growth)), growth)}
        unit={growth === null ? undefined : "%"}
        hint={
          growth === null
            ? undefined
            : t("kpi.growthHint", { current: f.number(cur), previous: f.number(prev), period })
        }
      />
    </div>
  );
}

/** «+19» / «−7» с типографским минусом, как в formatPercent. */
function signed(abs: string, value: number): string {
  const rounded = Math.round(value);
  return `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${abs}`;
}
