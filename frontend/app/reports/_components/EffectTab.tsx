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

import type { KpiByType, KpiResponse } from "./types";

/** Варианты до первого ответа API; дальше проценты берутся из scenarios[]. */
const DEFAULT_OPTIONS = [10, 20, 30] as const;

/** Допущения переводим по коду из assumption_keys[]; неизвестный код — русский текст из API. */
const ASSUMPTION_KEYS = ["base", "scenario", "cost", "indirect", "excluded"] as const;
type AssumptionKey = (typeof ASSUMPTION_KEYS)[number];
const isAssumptionKey = (k: string | undefined): k is AssumptionKey =>
  (ASSUMPTION_KEYS as readonly string[]).includes(k ?? "");

/** Дробные «меньше на» показываем с одним знаком только для малых чисел. */
function count(f: Formatters, v: number | null | undefined) {
  return f.number(v, {
    decimals: v !== null && v !== undefined && Math.abs(v) < 10 ? 1 : 0,
  });
}

/** «Эффект»: если происшествий станет меньше на 10/20/30 %, предприятие сбережёт … (GET /api/kpi/?reduction_pct=). */
export function EffectTab() {
  const t = useT("kpi");
  const tc = useT();
  const f = useFormat();
  const company = useCompany();
  const [pct, setPct] = useState<number>(20);
  // При смене процента держим прежние цифры до ответа, чтобы вкладка не мигала скелетонами.
  const [shown, setShown] = useState<KpiResponse | undefined>(undefined);

  const { data, error, loading, refetch } = useApi<KpiResponse>(withQuery("/api/kpi/", { reduction_pct: pct }));
  if (data && data !== shown) setShown(data);
  const kpi = data ?? shown;
  const switching = !data && loading && Boolean(shown);

  const options: { pct: number; saved?: number }[] = kpi?.scenarios?.length
    ? kpi.scenarios.map((s) => ({ pct: s.reduction_pct, saved: s.saved_tenge_per_year }))
    : DEFAULT_OPTIONS.map((p) => ({ pct: p }));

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
                  style={{ width: `${Math.max(2, (r.saved_tenge / maxSaved) * 100)}%` }}
                />
              </span>
            </div>
          );
        },
      },
    ],
    [t, tc, f, maxSaved],
  );

  const intro = (
    <div className="flex flex-col gap-1">
      {kpi || company ? (
        <div className="text-xs text-muted-foreground tabular-nums">
          {[company, kpi ? t("period", { from: f.date(kpi.period.from), to: f.date(kpi.period.to) }) : null]
            .filter(Boolean)
            .join(" · ")}
        </div>
      ) : null}
      <h2 className="text-base font-semibold">{t("title")}</h2>
      <p className="max-w-3xl text-[13px] text-muted-foreground">{t("subtitle")}</p>
    </div>
  );

  if (error && !kpi) {
    return (
      <div className="flex flex-col gap-5">
        {intro}
        <SectionCard>
          <ErrorState error={error} onRetry={refetch} />
        </SectionCard>
      </div>
    );
  }

  if (!kpi) {
    return (
      <div className="flex flex-col gap-5">
        {intro}
        <SectionCard>
          <div className="grid gap-6 lg:grid-cols-[1fr_auto]" aria-busy="true">
            <div className="flex flex-col gap-3">
              <Skeleton className="h-3 w-64" />
              <Skeleton className="h-10 w-56" />
              <Skeleton className="h-3 w-72" />
            </div>
            <Skeleton className="h-16 w-full lg:w-[420px]" />
          </div>
        </SectionCard>
        <KpiRowSkeleton count={4} />
      </div>
    );
  }

  if (kpi.summary.incidents_12m === 0) {
    return (
      <div className="flex flex-col gap-5">
        {intro}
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
      </div>
    );
  }

  const s = kpi.summary;
  const pctLabel = f.percent(kpi.reduction_pct);

  return (
    <div className="flex flex-col gap-5">
      {intro}

      {/* Итог + выбор «на сколько меньше» */}
      <SectionCard>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className={cn("flex min-w-0 flex-col gap-2", switching && "opacity-60")} aria-busy={switching}>
            <div className="text-[13px] text-foreground">{t("hero.before", { pct: pctLabel })}</div>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-[40px] leading-none font-semibold tracking-tight tabular-nums">
                {f.money(s.saved_tenge_per_year, { compact: true })}
              </span>
              <span className="text-[15px] text-muted-foreground">{t("hero.after")}</span>
            </div>
            <div className="text-xs text-subtle-foreground tabular-nums">
              {t("hero.split", {
                direct: f.money(s.direct_tenge, { compact: true }),
                indirect: f.money(s.indirect_tenge, { compact: true }),
              })}
              {" · "}
              {t("hero.forecast", {
                count: tc("common.count.incidents", { count: f.number(s.predicted_incidents_next_year) }),
              })}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-2">
            <div id="effect-choice-label" className="text-xs text-muted-foreground">
              {t("choice.label")}
            </div>
            <ToggleGroup
              type="single"
              value={String(pct)}
              onValueChange={(v) => v && setPct(Number(v))}
              variant="outline"
              spacing={2}
              aria-labelledby="effect-choice-label"
              className="w-full flex-col items-stretch sm:flex-row lg:w-auto"
            >
              {options.map((o) => (
                <ToggleGroupItem
                  key={o.pct}
                  value={String(o.pct)}
                  className="h-auto min-w-0 flex-col items-start gap-0.5 px-3 py-2 text-left data-[state=on]:border-brand/50 data-[state=on]:bg-brand-muted data-[state=on]:text-brand-strong sm:flex-1 lg:w-36 lg:flex-none"
                >
                  <span className="text-[13px] font-medium tabular-nums">
                    {t("choice.option", { pct: f.percent(o.pct) })}
                  </span>
                  {typeof o.saved === "number" ? (
                    <span className="text-xs font-normal text-muted-foreground tabular-nums">
                      {f.money(o.saved, { compact: true })}
                    </span>
                  ) : null}
                </ToggleGroupItem>
              ))}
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
        <KpiStat label={t("stat.direct")} value={f.money(s.direct_tenge, { compact: true })} hint={t("stat.directHint")} />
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
    </div>
  );
}
