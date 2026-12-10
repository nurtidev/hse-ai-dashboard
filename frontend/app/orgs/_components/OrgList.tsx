"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, Minus, TrendingDown, TrendingUp } from "lucide-react";

import { LevelBadge, SectionCard } from "@/components/hse";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { normalizeRisk, RISK_LEVELS, type RiskLevel } from "@/lib/risk";
import { cn } from "@/lib/utils";

import type { OrgListItem } from "./types";
import { trendWords } from "./words";

/** Колонки строки: название, происшествия, замечания, тренд, меры, стрелка. */
const GRID =
  "sm:grid sm:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.3fr)_minmax(0,0.9fr)_1rem] sm:items-center sm:gap-4";

const TREND_ICON = { worse: TrendingUp, better: TrendingDown, same: Minus } as const;

/** Организации, сгруппированные по уровню опасности (Опасно → Спокойно), внутри — от опасных к спокойным. */
export function OrgList({ orgs }: { orgs: OrgListItem[] }) {
  const tc = useT();

  const groups = RISK_LEVELS.map((level) => ({
    level,
    items: orgs
      .filter((o) => normalizeRisk(o.level ?? o.risk_index) === level)
      .sort((a, b) => b.risk_index - a.risk_index),
  })).filter((g) => g.items.length > 0);

  const unknown = orgs.filter((o) => !normalizeRisk(o.level ?? o.risk_index));

  return (
    <>
      {groups.map((g) => (
        <LevelGroup key={g.level} level={g.level} items={g.items} />
      ))}
      {unknown.length ? (
        <SectionCard title={tc("plain.level.unknown")} flush>
          <Rows items={unknown} />
        </SectionCard>
      ) : null}
    </>
  );
}

function LevelGroup({ level, items }: { level: RiskLevel; items: OrgListItem[] }) {
  const tc = useT();
  return (
    <SectionCard
      flush
      title={
        <span className="flex flex-wrap items-center gap-2">
          <LevelBadge level={level} size="md" />
          <span className="text-[13px] font-normal text-muted-foreground tabular-nums">
            {tc("common.count.organizations", { count: items.length })}
          </span>
        </span>
      }
    >
      <Rows items={items} />
    </SectionCard>
  );
}

function Rows({ items }: { items: OrgListItem[] }) {
  const t = useT("orgs");
  const f = useFormat();
  return (
    <>
      <div
        aria-hidden="true"
        className={cn("hidden border-b px-5 py-2 text-xs text-muted-foreground", GRID)}
      >
        <span>{t("list.col.org")}</span>
        <span className="text-right">{t("list.col.incidents")}</span>
        <span className="text-right">{t("list.col.remarks")}</span>
        <span>{t("list.col.trend")}</span>
        <span className="text-right">{t("list.col.measures")}</span>
        <span />
      </div>
      <ul className="divide-y">
        {items.map((o) => {
          const trend = trendWords(o.violations_trend_pct, t, f);
          const Icon = TREND_ICON[trend.tone];
          return (
            <li key={o.org_id}>
              <Link
                href={`/orgs/${encodeURIComponent(o.org_id)}`}
                className={cn(
                  "flex flex-col gap-2 px-5 py-3 text-[13px] outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  GRID,
                )}
              >
                <span className="flex min-w-0 items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-foreground">{o.org_name}</span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground sm:hidden" />
                </span>
                <span className="flex flex-wrap gap-x-4 gap-y-1 sm:contents">
                  <Cell label={t("list.col.incidents")} className="sm:text-right">
                    <span className="font-medium tabular-nums">{f.number(o.total_incidents)}</span>
                  </Cell>
                  <Cell label={t("list.col.remarks")} className="sm:text-right">
                    <span className="font-medium tabular-nums">{f.number(o.total_violations)}</span>
                  </Cell>
                  <Cell label={t("list.col.trend")}>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1",
                        trend.tone === "worse" && "text-destructive",
                        trend.tone === "better" && "text-brand",
                        trend.tone === "same" && "text-muted-foreground",
                      )}
                    >
                      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                      {trend.text}
                    </span>
                  </Cell>
                  <Cell label={t("list.col.measures")} className="sm:text-right">
                    {o.measures_open > 0 ? (
                      <span className="font-medium tabular-nums">{f.number(o.measures_open)}</span>
                    ) : (
                      <span className="text-muted-foreground">{t("list.measuresNone")}</span>
                    )}
                  </Cell>
                </span>
                <ChevronRight aria-hidden="true" className="hidden size-4 text-muted-foreground sm:block" />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Ячейка: на узком экране — с подписью, на широком подпись только для скринридера (её заменяет шапка). */
function Cell({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-baseline gap-1.5 sm:block", className)}>
      <span className="text-xs text-muted-foreground sm:sr-only">{label}:</span>
      {children}
    </span>
  );
}

export function OrgListSkeleton() {
  return (
    <div className="rounded-lg border bg-card shadow-xs" aria-busy="true">
      <div className="px-5 pt-4 pb-3">
        <Skeleton className="h-6 w-40" />
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center justify-between gap-4 border-t px-5 py-3.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-48" />
        </div>
      ))}
    </div>
  );
}
