"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Database, Info } from "lucide-react";

import {
  DataTable,
  EmptyState,
  ErrorState,
  kpiGridClass,
  KpiRowSkeleton,
  KpiStat,
  PageHeader,
  SectionCard,
} from "@/components/hse";
import { useCompany } from "@/components/shell/DataSourceProvider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useApi, withQuery } from "@/lib/api";
import { useFormat, type Formatters } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { incidentTypeKey } from "@/lib/incident-types";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Схема /api/kpi/?reduction_pct=N                                     */
/* ------------------------------------------------------------------ */

type KpiByType = {
  type: string;
  incidents_12m: number;
  cost_per_incident: number;
  prevented: number;
  direct_tenge: number;
  indirect_tenge: number;
  saved_tenge: number;
};

type KpiScenario = {
  key: string;
  label: string;
  reduction_pct: number;
  saved_tenge_per_year: number;
  prevented_per_year: number;
};

type KpiResponse = {
  period: { from: string; to: string };
  reduction_pct: number;
  summary: {
    incidents_12m: number;
    serious_12m: number;
    prevented_per_year: number;
    prevented_serious_per_year: number;
    saved_tenge_per_year: number;
    direct_tenge: number;
    indirect_tenge: number;
    predicted_incidents_next_year: number;
  };
  scenarios: KpiScenario[];
  by_type: KpiByType[];
  /** Русские формулировки — запасной вариант для неизвестного ключа. */
  assumptions: string[];
  /** Коды допущений параллельно assumptions[]: base, scenario, cost, indirect, excluded. */
  assumption_keys?: string[];
};

/** Сценарии до первого ответа API; дальше список и проценты берутся из scenarios[] по key. */
const DEFAULT_SCENARIOS = [
  { key: "conservative", reduction_pct: 10 },
  { key: "base", reduction_pct: 20 },
  { key: "optimistic", reduction_pct: 30 },
] as const;
const SCENARIO_KEYS = ["conservative", "base", "optimistic"] as const;
type ScenarioKey = (typeof SCENARIO_KEYS)[number];
const isScenarioKey = (k: string): k is ScenarioKey => (SCENARIO_KEYS as readonly string[]).includes(k);

/** Допущения переводим по коду из assumption_keys[]; неизвестный код — русский текст из API. */
const ASSUMPTION_KEYS = ["base", "scenario", "cost", "indirect", "excluded"] as const;
type AssumptionKey = (typeof ASSUMPTION_KEYS)[number];
const isAssumptionKey = (k: string | undefined): k is AssumptionKey =>
  (ASSUMPTION_KEYS as readonly string[]).includes(k ?? "");

/** Дробные «предотвращённые» показываем с одним знаком только для малых чисел. */
function count(f: Formatters, v: number | null | undefined) {
  return f.number(v, {
    decimals: v !== null && v !== undefined && Math.abs(v) < 10 ? 1 : 0,
  });
}

export default function KpiPage() {
  const t = useT("kpi");
  const tc = useT();
  const f = useFormat();
  const company = useCompany();
  const [scenario, setScenario] = useState<string>("base");
  // При смене сценария держим прежние цифры до ответа, чтобы страница не мигала скелетонами.
  const [shown, setShown] = useState<KpiResponse | undefined>(undefined);
  const scenarioList: {
    key: string;
    reduction_pct: number;
    label?: string;
    saved_tenge_per_year?: number;
  }[] = shown?.scenarios?.length ? shown.scenarios : [...DEFAULT_SCENARIOS];
  const pct = scenarioList.find((s) => s.key === scenario)?.reduction_pct ?? 20;

  const { data, error, loading, refetch } = useApi<KpiResponse>(withQuery("/api/kpi/", { reduction_pct: pct }));
  if (data && data !== shown) setShown(data);
  const kpi = data ?? shown;
  const switching = !data && loading && Boolean(shown);

  const scenarioName = (key: string) =>
    isScenarioKey(key) ? t(`scenario.${key}`) : (scenarioList.find((s) => s.key === key)?.label ?? key);

  const rows = kpi?.by_type ?? [];
  const maxSaved = Math.max(1, ...rows.map((r) => r.saved_tenge));

  const columns = useMemo<ColumnDef<KpiByType>[]>(
    () => [
      {
        id: "type",
        accessorFn: (r) => tc(`common.incidentType.${incidentTypeKey(r.type)}`),
        header: t("table.type"),
        cell: (c) => <span className="font-medium whitespace-nowrap">{c.getValue<string>()}</span>,
      },
      {
        accessorKey: "incidents_12m",
        header: t("table.fact"),
        meta: { align: "right" },
        cell: (c) => f.number(c.getValue<number>()),
      },
      {
        accessorKey: "cost_per_incident",
        header: t("table.cost"),
        meta: { align: "right" },
        cell: (c) => f.money(c.getValue<number>(), { compact: true }),
      },
      {
        accessorKey: "prevented",
        header: t("table.prevented"),
        meta: { align: "right" },
        cell: (c) => count(f, c.getValue<number>()),
      },
      {
        accessorKey: "saved_tenge",
        header: t("table.saved"),
        meta: { align: "right" },
        cell: (c) => {
          const r = c.row.original;
          return (
            <div className="flex flex-col items-end gap-1">
              <span className="font-medium">{f.money(r.saved_tenge, { compact: true })}</span>
              <span aria-hidden="true" className="h-1 w-20 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-brand/70"
                  style={{
                    width: `${Math.max(2, (r.saved_tenge / maxSaved) * 100)}%`,
                  }}
                />
              </span>
            </div>
          );
        },
      },
    ],
    [t, tc, f, maxSaved],
  );

  const isEmpty = kpi !== undefined && kpi.summary.incidents_12m === 0;

  const header = (
    <PageHeader
      eyebrow={
        kpi
          ? [
              company,
              t("period", {
                from: f.date(kpi.period.from),
                to: f.date(kpi.period.to),
              }),
            ]
              .filter(Boolean)
              .join(" · ")
          : company || undefined
      }
      title={t("title")}
      description={t("subtitle")}
    />
  );

  if (error && !kpi) {
    return (
      <>
        {header}
        <SectionCard>
          <ErrorState error={error} onRetry={refetch} />
        </SectionCard>
      </>
    );
  }

  if (!kpi) {
    return (
      <>
        {header}
        <SectionCard>
          <div className="grid gap-6 lg:grid-cols-[1fr_auto]" aria-busy="true">
            <div className="flex flex-col gap-3">
              <Skeleton className="h-3 w-48" />
              <Skeleton className="h-10 w-56" />
              <Skeleton className="h-3 w-72" />
            </div>
            <Skeleton className="h-16 w-full lg:w-[480px]" />
          </div>
        </SectionCard>
        <KpiRowSkeleton count={4} />
      </>
    );
  }

  if (isEmpty) {
    return (
      <>
        {header}
        <SectionCard>
          <EmptyState
            icon={Database}
            title={t("empty.title")}
            description={t("empty.description")}
            action={
              <Button variant="outline" size="sm" asChild>
                <Link href="/data">{t("empty.action")}</Link>
              </Button>
            }
          />
        </SectionCard>
      </>
    );
  }

  const s = kpi.summary;
  const scenarioByKey = new Map(kpi.scenarios.map((x) => [x.key, x]));

  return (
    <>
      {header}

      {/* Итог по сценарию + переключатель */}
      <SectionCard>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className={cn("flex min-w-0 flex-col gap-2", switching && "opacity-60")} aria-busy={switching}>
            <div className="text-[13px] text-muted-foreground">{t("hero.label")}</div>
            <div className="text-[40px] leading-none font-semibold tracking-tight tabular-nums">
              {f.money(s.saved_tenge_per_year, { compact: true })}
            </div>
            <div className="text-[13px] text-foreground">
              {t("hero.scenario", {
                name: scenarioName(scenario),
                pct: f.percent(kpi.reduction_pct),
              })}
            </div>
            <div className="text-xs text-subtle-foreground tabular-nums">
              {t("hero.split", {
                direct: f.money(s.direct_tenge, { compact: true }),
                indirect: f.money(s.indirect_tenge, { compact: true }),
              })}
              {" · "}
              {t("hero.forecast", {
                count: tc("common.count.incidents", {
                  count: f.number(s.predicted_incidents_next_year),
                }),
              })}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-2">
            <div id="kpi-scenario-label" className="text-xs text-muted-foreground">
              {t("scenario.label")}
            </div>
            <ToggleGroup
              type="single"
              value={scenario}
              onValueChange={(v) => v && setScenario(v)}
              variant="outline"
              spacing={2}
              aria-labelledby="kpi-scenario-label"
              className="w-full flex-col items-stretch sm:flex-row lg:w-auto"
            >
              {scenarioList.map((sc) => {
                const info = scenarioByKey.get(sc.key);
                return (
                  <ToggleGroupItem
                    key={sc.key}
                    value={sc.key}
                    className="h-auto min-w-0 flex-col items-start gap-0.5 px-3 py-2 text-left data-[state=on]:border-brand/50 data-[state=on]:bg-brand-muted data-[state=on]:text-brand-strong sm:flex-1 lg:w-40 lg:flex-none"
                  >
                    <span className="text-[13px] font-medium">{scenarioName(sc.key)}</span>
                    <span className="text-xs font-normal text-muted-foreground tabular-nums">
                      {t("scenario.reduction", {
                        pct: f.percent(sc.reduction_pct),
                      })}
                    </span>
                    {info ? (
                      <span className="text-xs font-medium tabular-nums">
                        {f.money(info.saved_tenge_per_year, { compact: true })}
                      </span>
                    ) : null}
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>
          </div>
        </div>
      </SectionCard>

      <div className={cn(kpiGridClass(4), switching && "opacity-60")} aria-busy={switching}>
        <KpiStat
          label={t("stat.prevented")}
          value={count(f, s.prevented_per_year)}
          hint={t("stat.preventedHint", { count: f.number(s.incidents_12m) })}
        />
        <KpiStat
          label={t("stat.serious")}
          value={count(f, s.prevented_serious_per_year)}
          hint={t("stat.seriousHint", { count: f.number(s.serious_12m) })}
        />
        <KpiStat
          label={t("stat.direct")}
          value={f.money(s.direct_tenge, { compact: true })}
          hint={t("stat.directHint")}
        />
        <KpiStat
          label={t("stat.indirect")}
          value={f.money(s.indirect_tenge, { compact: true })}
          hint={t("stat.indirectHint")}
        />
      </div>

      <SectionCard
        title={t("table.title")}
        description={t("table.description")}
        flush
        className={cn(switching && "opacity-60")}
      >
        <DataTable
          columns={columns}
          data={rows}
          initialSort={[{ id: "saved_tenge", desc: true }]}
          emptyMessage={t("table.empty")}
        />
      </SectionCard>

      <SectionCard title={t("assumptions.title")} description={t("assumptions.description")}>
        <ol className="grid gap-x-8 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
          {kpi.assumptions.map((a, i) => {
            const key = kpi.assumption_keys?.[i];
            return (
              <li key={key ?? i} className="flex gap-2.5 text-[13px] leading-relaxed">
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>{isAssumptionKey(key) ? t(`assumption.${key}`) : a}</span>
              </li>
            );
          })}
        </ol>
      </SectionCard>
    </>
  );
}
