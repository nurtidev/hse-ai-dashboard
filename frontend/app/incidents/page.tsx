"use client";

import { useMemo, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";

import {
  BarListCard,
  ForecastChart,
  forecastRows,
  kpiGridClass,
  KpiRowSkeleton,
  KpiStat,
  PageHeader,
  type BarItem,
  type ForecastRow,
} from "@/components/hse";
import { useDataSource } from "@/components/shell/DataSourceProvider";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { incidentTypeKey, SERIOUS_TYPE_KEYS } from "@/lib/incident-types";
import { useT } from "@/lib/i18n";

import { shiftMonth, useAsOf, windowDates } from "../_components/dates";
import type { IncidentStats, PredictResponse } from "../_components/types";
import { ClassifyCard } from "./_components/ClassifyCard";
import { RecentIncidentsCard, type IncidentListResponse } from "./_components/RecentIncidentsCard";

type Period = "12" | "24" | "all";
type Horizon = 3 | 6 | 12;
const ALL = "all";
/** Сколько последних происшествий подгружать в таблицу (дальше — фильтры). */
const RECENT_LIMIT = 100;

const countBy = (s: IncidentStats | undefined, pred: (type: string) => boolean) =>
  s ? Object.entries(s.by_type).reduce((n, [type, c]) => (pred(type) ? n + c : n), 0) : undefined;

const pctChange = (cur: number | undefined, prev: number | undefined) =>
  cur === undefined || prev === undefined || prev === 0 ? undefined : ((cur - prev) / prev) * 100;

export default function IncidentsPage() {
  const t = useT("incidents");
  const tc = useT();
  const f = useFormat();
  const { companyName } = useDataSource();
  const asOf = useAsOf();

  const [orgId, setOrgId] = useState<string>(ALL);
  const [type, setType] = useState<string>(ALL);
  const [period, setPeriod] = useState<Period>("12");
  const [horizon, setHorizon] = useState<Horizon>(6);

  const orgs = useApi<{ organizations: { org_id: string; org_name: string }[] }>("/api/incidents/organizations");
  const types = useApi<{ types: string[] }>("/api/incidents/types");

  const months = period === "all" ? null : Number(period);
  const cur = asOf && months ? windowDates(asOf.date, months) : null;
  const prev = asOf && months ? windowDates(asOf.date, months, 1) : null;
  const filters = { org_id: orgId === ALL ? null : orgId, incident_type: type === ALL ? null : type };
  // Пока не знаем дату последней записи, окно по периоду не строим (asOf === undefined — ждём).
  const ready = asOf !== undefined;

  const statsCur = useApi<IncidentStats>(
    ready ? withQuery("/api/incidents/stats", { ...filters, date_from: cur?.from, date_to: cur?.to }) : null,
  );
  const statsPrev = useApi<IncidentStats>(
    prev ? withQuery("/api/incidents/stats", { ...filters, date_from: prev.from, date_to: prev.to }) : null,
  );
  const predChart = useApi<PredictResponse>(
    withQuery("/api/incidents/predict", { horizon, incident_type: filters.incident_type }),
  );
  const pred3 = useApi<PredictResponse>(
    horizon === 3 ? null : withQuery("/api/incidents/predict", { horizon: 3, incident_type: filters.incident_type }),
  );
  const pred3Data = horizon === 3 ? predChart.data : pred3.data;
  const pred3Loading = horizon === 3 ? predChart.loading : pred3.loading;
  const recent = useApi<IncidentListResponse>(
    ready ? withQuery("/api/incidents/list", { ...filters, date_from: cur?.from, date_to: cur?.to, limit: RECENT_LIMIT }) : null,
  );

  /* ---------- KPI ---------- */
  const total = statsCur.data?.total;
  const totalPrev = statsPrev.data?.total;
  const accidents = countBy(statsCur.data, (x) => incidentTypeKey(x) === "accident");
  const accidentsPrev = countBy(statsPrev.data, (x) => incidentTypeKey(x) === "accident");
  const serious = countBy(statsCur.data, (x) => SERIOUS_TYPE_KEYS.includes(incidentTypeKey(x)));
  const totalDelta = pctChange(total, totalPrev);
  const forecastPts = (pred3Data?.series ?? []).filter((p) => p.is_forecast);
  const forecastPeriod = forecastPts.length
    ? `${f.month(forecastPts[0].date)} – ${f.month(forecastPts[forecastPts.length - 1].date)}`
    : "";
  const kpiLoading = !ready || statsCur.loading || statsPrev.loading || pred3Loading;

  /* ---------- Динамика ---------- */
  // Первый месяц окна обычно неполный (окно начинается с середины месяца) — начинаем со следующего.
  const fromMonth = cur ? (cur.from.endsWith("-01") ? cur.from.slice(0, 7) : shiftMonth(cur.from.slice(0, 7), 1)) : undefined;
  const orgSelected = orgId !== ALL;
  const dynamicsRows: ForecastRow[] = useMemo(() => {
    if (!orgSelected) {
      return forecastRows(predChart.data?.series, { from: fromMonth, incompleteMonth: asOf?.incompleteMonth });
    }
    return (statsCur.data?.monthly_series ?? [])
      .filter((m) => !fromMonth || m.month >= fromMonth)
      .map((m) => ({
        date: m.month,
        actual: m.month === asOf?.incompleteMonth ? null : m.count,
        predicted: null,
        lower: null,
        upper: null,
      }));
  }, [orgSelected, predChart.data, statsCur.data, fromMonth, asOf?.incompleteMonth]);

  /* ---------- Структура ---------- */
  const toItems = (rec: Record<string, number> | undefined, label: (k: string) => string = (k) => k): BarItem[] =>
    Object.entries(rec ?? {}).map(([k, v]) => ({ key: k, label: label(k), value: v }));
  const byType = toItems(statsCur.data?.by_type, (k) => tc(`common.incidentType.${incidentTypeKey(k)}`));
  const byOrg = toItems(statsCur.data?.by_org);
  const byLocation = toItems(statsCur.data?.by_location);
  const byCause = toItems(statsCur.data?.by_cause);

  const filtersActive = orgId !== ALL || type !== ALL || period !== "12";
  const reset = () => {
    setOrgId(ALL);
    setType(ALL);
    setPeriod("12");
  };

  const statsError = statsCur.error;
  const refetchStats = () => {
    statsCur.refetch();
    statsPrev.refetch();
  };

  const eyebrow = [companyName, asOf ? t("asOf", { date: f.date(asOf.date) }) : null].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader eyebrow={eyebrow || undefined} title={t("title")} description={t("subtitle")} />

      <div role="group" aria-label={t("filter.aria")} className="flex flex-wrap items-end gap-3">
        <FilterField id="f-org" label={t("filter.org")}>
          <Select value={orgId} onValueChange={setOrgId}>
            <SelectTrigger id="f-org" className="w-full bg-card sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value={ALL}>{t("filter.allOrgs")}</SelectItem>
              {(orgs.data?.organizations ?? [])
                .slice()
                .sort((a, b) => a.org_name.localeCompare(b.org_name, "ru"))
                .map((o) => (
                  <SelectItem key={o.org_id} value={o.org_id}>
                    {o.org_name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </FilterField>
        <FilterField id="f-type" label={t("filter.type")}>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger id="f-type" className="w-full bg-card sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value={ALL}>{t("filter.allTypes")}</SelectItem>
              {(types.data?.types ?? []).map((x) => (
                <SelectItem key={x} value={x}>
                  {tc(`common.incidentType.${incidentTypeKey(x)}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>
        <FilterField id="f-period" label={t("filter.period")}>
          <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <SelectTrigger id="f-period" className="w-full bg-card sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="12">{t("filter.period.12")}</SelectItem>
              <SelectItem value="24">{t("filter.period.24")}</SelectItem>
              <SelectItem value="all">{t("filter.period.all")}</SelectItem>
            </SelectContent>
          </Select>
        </FilterField>
        {filtersActive ? (
          <Button variant="ghost" onClick={reset}>
            <RotateCcw aria-hidden="true" />
            {t("filter.reset")}
          </Button>
        ) : null}
      </div>

      {kpiLoading ? (
        <KpiRowSkeleton count={4} />
      ) : (
        <section aria-label={t("title")} className={kpiGridClass(4)}>
          <KpiStat
            label={t("kpi.total")}
            value={total ?? "—"}
            delta={totalDelta !== undefined ? { value: totalDelta, kind: "percent", good: "down", label: t("kpi.vsPrevPeriod") } : undefined}
            hint={!months ? t("kpi.allTime") : totalPrev !== undefined && totalDelta === undefined ? t("kpi.prevValue", { value: f.number(totalPrev) }) : undefined}
          />
          <KpiStat
            label={t("kpi.accidents")}
            value={accidents ?? "—"}
            delta={
              accidents !== undefined && accidentsPrev !== undefined
                ? { value: accidents - accidentsPrev, kind: "number", good: "down" }
                : undefined
            }
            hint={accidentsPrev !== undefined ? t("kpi.prevValue", { value: f.number(accidentsPrev) }) : !months ? t("kpi.allTime") : undefined}
          />
          <KpiStat
            label={t("kpi.serious")}
            value={serious ?? "—"}
            hint={
              serious !== undefined && total
                ? t("kpi.seriousHint", { pct: f.percent((serious / total) * 100) })
                : undefined
            }
          />
          <KpiStat
            label={t("kpi.forecast3m")}
            value={pred3Data ? Math.round(pred3Data.summary.total_predicted) : "—"}
            hint={
              pred3Data
                ? [
                    t("kpi.forecastHint", {
                      lower: f.number(Math.round(pred3Data.summary.total_lower)),
                      upper: f.number(Math.round(pred3Data.summary.total_upper)),
                      period: forecastPeriod,
                    }),
                    orgSelected ? t("kpi.forecastAllOrgs") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : undefined
            }
          />
        </section>
      )}

      <div className="grid gap-3 xl:grid-cols-3">
        <ForecastChart
          className="xl:col-span-2"
          title={t("dynamics.title")}
          description={orgSelected ? t("dynamics.descriptionOrg") : t("dynamics.description", { months: horizon })}
          actions={
            orgSelected ? null : (
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={String(horizon)}
                onValueChange={(v) => v && setHorizon(Number(v) as Horizon)}
                aria-label={t("dynamics.horizon")}
              >
                {([3, 6, 12] as const).map((h) => (
                  <ToggleGroupItem key={h} value={String(h)} className="tabular-nums">
                    {t("dynamics.horizonValue", { months: h })}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )
          }
          rows={dynamicsRows}
          actualOnly={orgSelected}
          incompleteMonth={asOf?.incompleteMonth}
          loading={orgSelected ? statsCur.loading || !ready : predChart.loading}
          error={orgSelected ? statsError : predChart.error}
          onRetry={orgSelected ? refetchStats : predChart.refetch}
          height={280}
          ariaLabel={t("dynamics.aria")}
          footer={
            !orgSelected && predChart.data?.model_metrics ? (
              <span>
                {t("dynamics.accuracy", {
                  mae: f.number(predChart.data.model_metrics.mae, { decimals: 1 }),
                  months: f.number(predChart.data.model_metrics.backtest_months),
                })}
              </span>
            ) : undefined
          }
        />
        <BarListCard
          title={t("byType.title")}
          description={t("byType.description")}
          items={byType}
          total={total}
          loading={!ready || statsCur.loading}
          error={statsError}
          onRetry={refetchStats}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <BarListCard
          title={t("byOrg.title")}
          description={t("byOrg.description")}
          items={byOrg}
          total={total}
          loading={!ready || statsCur.loading}
          error={statsError}
          onRetry={refetchStats}
        />
        <BarListCard
          title={t("byLocation.title")}
          description={t("byLocation.description")}
          items={byLocation}
          total={total}
          loading={!ready || statsCur.loading}
          error={statsError}
          onRetry={refetchStats}
        />
        <BarListCard
          className="lg:col-span-2 xl:col-span-1"
          title={t("byCause.title")}
          description={t("byCause.description")}
          items={byCause}
          total={total}
          loading={!ready || statsCur.loading}
          error={statsError}
          onRetry={refetchStats}
        />
      </div>

      <RecentIncidentsCard data={recent.data} loading={!ready || recent.loading} error={recent.error} onRetry={recent.refetch} />

      <ClassifyCard />
    </>
  );
}

function FilterField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex w-full flex-col gap-1.5 sm:w-auto">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}
