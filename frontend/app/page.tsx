"use client";

import { KpiRowSkeleton, KpiStat, PageHeader } from "@/components/hse";
import { useDataSource } from "@/components/shell/DataSourceProvider";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { incidentTypeKey } from "@/lib/incident-types";
import { useT } from "@/lib/i18n";

import { AlertsCard } from "./_components/AlertsCard";
import { AttentionStrip } from "./_components/AttentionStrip";
import { BriefingButton } from "./_components/BriefingDialog";
import { useAsOf, windowDates } from "./_components/dates";
import { ForecastChart, forecastRows } from "./_components/ForecastChart";
import { LeadingIndicatorCard } from "./_components/LeadingIndicatorCard";
import { RatingCard } from "./_components/RatingCard";
import type {
  AlertsResponse,
  AuditStats,
  IncidentStats,
  LeadingIndicator,
  PredictResponse,
  RatingsResponse,
} from "./_components/types";

const FORECAST_MONTHS = 6;

const accidentsOf = (s: IncidentStats | undefined) =>
  s ? Object.entries(s.by_type).reduce((n, [type, c]) => (incidentTypeKey(type) === "accident" ? n + c : n), 0) : undefined;

const pctChange = (cur: number | undefined, prev: number | undefined) =>
  cur === undefined || prev === undefined || prev === 0 ? undefined : ((cur - prev) / prev) * 100;

export default function OverviewPage() {
  const t = useT("overview");
  const f = useFormat();
  const { companyName, industry } = useDataSource();
  const asOf = useAsOf();

  // Окна по 12 мес., заканчивающиеся последней датой в данных (как у рейтинга риска).
  const cur = asOf ? windowDates(asOf.date, 12) : null;
  const prev = asOf ? windowDates(asOf.date, 12, 1) : null;
  const winPath = (path: string, w: { from: string; to: string } | null) =>
    w ? withQuery(path, { date_from: w.from, date_to: w.to }) : null;

  const incCur = useApi<IncidentStats>(winPath("/api/incidents/stats", cur));
  const incPrev = useApi<IncidentStats>(winPath("/api/incidents/stats", prev));
  const aud12 = useApi<AuditStats>(winPath("/api/korgau/stats", cur));
  const incAll = useApi<IncidentStats>("/api/incidents/stats");
  const audAll = useApi<AuditStats>("/api/korgau/stats");
  const pred3 = useApi<PredictResponse>("/api/incidents/predict?horizon=3");
  const predChart = useApi<PredictResponse>(`/api/incidents/predict?horizon=${FORECAST_MONTHS}`);
  const leading = useApi<LeadingIndicator>("/api/korgau/leading-indicator");
  const ratings = useApi<RatingsResponse>("/api/korgau/ratings");
  const alerts = useApi<AlertsResponse>("/api/korgau/alerts");

  /* ---------- KPI ---------- */
  const incidents12 = incCur.data?.total;
  const incidentsPrev = incPrev.data?.total;
  const accidents12 = accidentsOf(incCur.data);
  const accidentsPrev = accidentsOf(incPrev.data);

  const forecastPts = (pred3.data?.series ?? []).filter((p) => p.is_forecast);
  const forecastPeriod = forecastPts.length
    ? `${f.month(forecastPts[0].date)} – ${f.month(forecastPts[forecastPts.length - 1].date)}`
    : "";

  const resolution = aud12.data?.resolution_status ?? {};
  const overdue = resolution["Просрочено"] ?? 0;
  const open = overdue + (resolution["В работе"] ?? 0) + (resolution["Открыто"] ?? 0);

  const sparkline = (incAll.data?.monthly_series ?? [])
    .filter((m) => !asOf?.incompleteMonth || m.month < asOf.incompleteMonth)
    .slice(-12)
    .map((m) => m.count);

  const kpiLoading = asOf === undefined || incCur.loading || incPrev.loading || aud12.loading || pred3.loading;

  const eyebrow = [companyName, industry, asOf ? t("asOf", { date: f.date(asOf.date) }) : null]
    .filter(Boolean)
    .join(" · ");

  const refetchAttention = () => {
    alerts.refetch();
    ratings.refetch();
  };

  return (
    <>
      <PageHeader eyebrow={eyebrow || undefined} title={t("title")} actions={<BriefingButton />} />

      <AttentionStrip
        alerts={alerts.data?.alerts}
        ratings={ratings.data?.ratings}
        loading={alerts.loading || ratings.loading}
        error={alerts.error ?? ratings.error}
        onRetry={refetchAttention}
      />

      {kpiLoading ? (
        <KpiRowSkeleton count={4} />
      ) : (
        <section aria-label={t("title")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiStat
            label={t("kpi.incidents12m")}
            value={incidents12 ?? "—"}
            delta={
              pctChange(incidents12, incidentsPrev) !== undefined
                ? { value: pctChange(incidents12, incidentsPrev) as number, kind: "percent", good: "down", label: t("kpi.vsPrev12m") }
                : undefined
            }
            sparkline={sparkline.length > 1 ? sparkline : undefined}
          />
          <KpiStat
            label={t("kpi.accidents12m")}
            value={accidents12 ?? "—"}
            delta={
              accidents12 !== undefined && accidentsPrev !== undefined
                ? { value: accidents12 - accidentsPrev, kind: "number", good: "down" }
                : undefined
            }
            hint={accidentsPrev !== undefined ? t("kpi.prevValue", { value: f.number(accidentsPrev) }) : undefined}
          />
          <KpiStat
            label={t("kpi.forecast3m")}
            value={pred3.data ? Math.round(pred3.data.summary.total_predicted) : "—"}
            hint={
              pred3.data
                ? t("kpi.forecastHint", {
                    lower: f.number(Math.round(pred3.data.summary.total_lower)),
                    upper: f.number(Math.round(pred3.data.summary.total_upper)),
                    period: forecastPeriod,
                  })
                : undefined
            }
          />
          <KpiStat
            label={t("kpi.overdue")}
            value={aud12.data ? overdue : "—"}
            unit={aud12.data ? t("kpi.ofOpen", { total: f.number(open) }) : undefined}
            hint={t("kpi.overdueHint")}
          />
        </section>
      )}

      <LeadingIndicatorCard
        data={leading.data}
        incidents={incAll.data?.monthly_series}
        violations={audAll.data?.monthly_series}
        incompleteMonth={asOf?.incompleteMonth}
        loading={leading.loading || incAll.loading || audAll.loading}
        error={leading.error ?? incAll.error ?? audAll.error}
        onRetry={() => {
          leading.refetch();
          incAll.refetch();
          audAll.refetch();
        }}
      />

      <div className="grid items-start gap-3 xl:grid-cols-5">
        <AlertsCard
          className="xl:col-span-2"
          alerts={alerts.data?.alerts}
          loading={alerts.loading}
          error={alerts.error}
          onRetry={alerts.refetch}
        />
        <RatingCard
          className="xl:col-span-3"
          ratings={ratings.data?.ratings}
          loading={ratings.loading}
          error={ratings.error}
          onRetry={ratings.refetch}
        />
      </div>

      <ForecastChart
        title={t("forecast.title")}
        description={t("forecast.description", { months: FORECAST_MONTHS })}
        rows={forecastRows(predChart.data?.series, { historyMonths: 24, incompleteMonth: asOf?.incompleteMonth })}
        incompleteMonth={asOf?.incompleteMonth}
        loading={predChart.loading}
        error={predChart.error}
        onRetry={predChart.refetch}
        ariaLabel={t("forecast.aria")}
        footer={
          predChart.data?.model_metrics ? (
            <span>
              {t("forecast.accuracy", {
                mae: f.number(predChart.data.model_metrics.mae, { decimals: 1 }),
                months: f.number(predChart.data.model_metrics.backtest_months),
              })}
            </span>
          ) : undefined
        }
      />
    </>
  );
}
