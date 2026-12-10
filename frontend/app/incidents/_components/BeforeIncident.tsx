"use client";

import { useMemo } from "react";

import { EmptyState, SectionCard, StatusBadge, statusFromApi } from "@/components/hse";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { IncidentStatusBadge, TypeName } from "./labels";
import type { Investigation, TimelineEvent } from "./types";

const WINDOW_DAYS = 90;
const TICKS = [60, 30] as const;

/** Слева 90 дней до происшествия, справа — само происшествие. */
const pos = (daysBefore: number) => (1 - Math.min(Math.max(daysBefore, 0), WINDOW_DAYS) / WINDOW_DAYS) * 100;

type Remark = TimelineEvent & { repeat: number };

function useRemarks(data: Investigation) {
  return useMemo(() => {
    const seen = new Map<string, number>();
    const remarks: Remark[] = data.timeline
      .filter((e) => e.event_type === "violation")
      .map((e) => {
        const n = (seen.get(e.category) ?? 0) + 1;
        seen.set(e.category, n);
        return { ...e, repeat: n };
      });
    const byCategory = [...seen.entries()].sort((a, b) => b[1] - a[1]);
    return { remarks, byCategory };
  }, [data]);
}

/** «Что было до этого»: фраза, шкала 90 дней с замечаниями организации, легенда. */
export function BeforeIncident({ data }: { data: Investigation }) {
  const t = useT("incidents");
  const f = useFormat();
  const { remarks, byCategory } = useRemarks(data);
  const unresolved = remarks.filter((r) => !r.resolved).length;
  const [topCategory, topCount] = byCategory[0] ?? ["", 0];

  if (!remarks.length) {
    return (
      <SectionCard title={t("before.title")}>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("before.none")}</p>
      </SectionCard>
    );
  }

  const remarksText = t("before.remarks", { count: remarks.length });

  return (
    <SectionCard title={t("before.title")}>
      <p className="max-w-[70ch] text-sm leading-relaxed">
        {t("before.lead")} <b className="font-semibold tabular-nums">{remarksText}</b>,{" "}
        {unresolved ? (
          <b className="font-semibold text-destructive tabular-nums">{t("before.unresolved", { count: unresolved })}</b>
        ) : (
          t("before.allResolved")
        )}
        .
        {topCount >= 2 ? (
          <> {t("before.top", { category: topCategory, times: t("before.times", { count: topCount }) })}</>
        ) : null}
      </p>

      <DayScale remarks={remarks} incidentDate={data.incident.date} ariaLabel={t("before.scaleAria", { remarks: remarksText, unresolved })} />

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />
          {t("before.legendResolved")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full border-2 border-destructive bg-card" />
          {t("before.legendOpen")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rotate-45 bg-foreground" />
          {t("before.legendIncident")}
        </span>
        <span className="tabular-nums sm:ml-auto">
          {byCategory.map(([c, n]) => `${c} ${f.number(n)}`).join(" · ")}
        </span>
      </div>
    </SectionCard>
  );
}

function DayScale({ remarks, incidentDate, ariaLabel }: { remarks: Remark[]; incidentDate: string; ariaLabel: string }) {
  const t = useT("incidents");
  const f = useFormat();

  // Несколько замечаний в один день — столбиком.
  const stacked = useMemo(() => {
    const perDay = new Map<number, number>();
    return remarks.map((r) => {
      const level = perDay.get(r.days_before) ?? 0;
      perDay.set(r.days_before, level + 1);
      return { r, level };
    });
  }, [remarks]);
  const maxLevel = Math.max(0, ...stacked.map((s) => s.level));

  return (
    <div role="img" aria-label={ariaLabel} className="mt-4 px-2">
      <div className="relative" style={{ height: `${44 + maxLevel * 14}px` }}>
        {/* Ось */}
        <div className="absolute inset-x-0 bottom-3 h-0.5 rounded-full bg-border" />
        {TICKS.map((d) => (
          <div key={d} className="absolute top-0 bottom-3 w-px bg-border-subtle" style={{ left: `${pos(d)}%` }} />
        ))}
        {stacked.map(({ r, level }, i) => (
          <span
            key={`${r.date}-${i}`}
            title={`${f.date(r.date)} · ${r.category}`}
            className={cn(
              "absolute size-3 -translate-x-1/2 translate-y-1/2 rounded-full",
              r.resolved ? "bg-brand ring-2 ring-card" : "border-2 border-destructive bg-card",
            )}
            style={{ left: `${pos(r.days_before)}%`, bottom: `${13 + level * 14}px` }}
          />
        ))}
        <span
          aria-hidden="true"
          className="absolute right-0 size-3 translate-x-1/2 translate-y-1/2 rotate-45 bg-foreground"
          style={{ bottom: "13px" }}
        />
      </div>
      <div className="relative mt-1 h-4 text-[11px] text-muted-foreground tabular-nums">
        <span className="absolute left-0 -translate-x-1">{t("before.tickStart")}</span>
        {TICKS.map((d) => (
          <span key={d} className="absolute -translate-x-1/2 max-sm:hidden" style={{ left: `${pos(d)}%` }}>
            {t("before.tick", { days: d })}
          </span>
        ))}
        <span className="absolute right-0 translate-x-1 font-semibold text-foreground">
          {t("before.tickIncident", { date: f.date(incidentDate).slice(0, 5) })}
        </span>
      </div>
    </div>
  );
}

/** «Замечания по порядку»: каждое замечание с днями до происшествия, статусом и повтором темы. */
export function RemarksList({ data, time, status }: { data: Investigation; time?: string; status?: string }) {
  const t = useT("incidents");
  const f = useFormat();
  const { remarks } = useRemarks(data);
  if (!remarks.length) return null;
  const inc = data.incident;

  return (
    <SectionCard title={t("before.listTitle")} description={inc.org_name}>
      <ol className="flex flex-col">
        {remarks.map((r, i) => (
          <li key={`${r.date}-${i}`} className="flex gap-3 border-b border-border-subtle py-2.5 first:pt-0">
            <div className="w-20 shrink-0 text-xs text-muted-foreground tabular-nums">
              <div className="font-medium text-foreground">{f.date(r.date).slice(0, 5)}</div>
              <div>{t("before.daysBefore", { count: r.days_before })}</div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[13px] font-semibold">{r.category}</span>
                <StatusBadge status={r.status ? statusFromApi(r.status) : r.resolved ? "resolved" : "open"} />
                {r.repeat >= 2 ? (
                  <span className="inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-medium text-foreground tabular-nums">
                    {t("before.repeat", { n: r.repeat })}
                  </span>
                ) : null}
              </div>
              {r.description ? <p className="text-[13px] leading-relaxed text-muted-foreground">{r.description}</p> : null}
            </div>
          </li>
        ))}
        <li className="flex gap-3 pt-2.5">
          <div className="w-20 shrink-0 text-xs tabular-nums">
            <div className="font-semibold">{f.date(inc.date).slice(0, 5)}</div>
            {time ? <div className="text-muted-foreground">{time}</div> : null}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg border bg-muted/40 px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
              <span>{t("before.incidentRow")}:</span>
              <TypeName type={inc.type} />
              {status ? <IncidentStatusBadge value={status} /> : null}
            </div>
            {inc.description ? <p className="text-[13px] leading-relaxed text-muted-foreground">{inc.description}</p> : null}
          </div>
        </li>
      </ol>
    </SectionCard>
  );
}

export function BeforeSkeleton() {
  const t = useT("incidents");
  return (
    <SectionCard title={t("before.title")}>
      <div aria-busy="true" className="flex flex-col gap-4">
        <Skeleton className="h-4 w-full max-w-xl" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </SectionCard>
  );
}

export function BeforeUnavailable() {
  const t = useT("incidents");
  return (
    <SectionCard title={t("before.title")}>
      <EmptyState compact title={t("before.unavailable")} description={t("before.unavailableHint")} />
    </SectionCard>
  );
}
