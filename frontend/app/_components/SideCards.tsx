"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { EmptyState, LevelBadge, SectionCard } from "@/components/hse";
import { useFormat } from "@/lib/format";
import { incidentTypeKey } from "@/lib/incident-types";
import { useT } from "@/lib/i18n";
import { useMeasures } from "@/lib/measures";
import { cn } from "@/lib/utils";

import { incidentStatusKey, type Summary } from "./summary";

const LEVELS = ["critical", "high", "medium", "low"] as const;

const linkClass = "inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap text-brand hover:text-brand-strong hover:underline";

function MoreLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className={linkClass}>
      {children}
      <ChevronRight aria-hidden="true" className="size-3.5" />
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Организации светофором                                              */
/* ------------------------------------------------------------------ */

export function OrgsCard({ data }: { data: Summary }) {
  const t = useT("overview");
  const tc = useT();
  const f = useFormat();

  return (
    <SectionCard title={t("orgs.title")} actions={<MoreLink href="/orgs">{t("orgs.all")}</MoreLink>} flush>
      {data.orgs.length === 0 ? (
        <EmptyState compact title={t("orgs.empty")} description={null} />
      ) : (
        <>
          <ul aria-label={t("orgs.levels")} className="flex flex-wrap gap-x-4 gap-y-1.5 px-5 py-3 text-xs text-muted-foreground">
            {LEVELS.filter((l) => data.levels_count[l] > 0).map((l) => (
              <li key={l} className="inline-flex items-center gap-1.5">
                <LevelBadge level={l} variant="dot" className="text-xs text-muted-foreground" />
                <span className="font-semibold text-foreground tabular-nums">{f.number(data.levels_count[l])}</span>
              </li>
            ))}
          </ul>
          <ul>
            {data.orgs.map((o) => {
              const trend = Math.round(o.violations_trend_pct);
              return (
                <li key={o.org_id} className="border-t">
                  <Link
                    href={`/orgs/${encodeURIComponent(o.org_id)}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto_14px] items-center gap-3 px-5 py-2.5 outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{o.org_name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {t("orgs.perYear", { incidents: tc("common.count.incidents", { count: o.total_incidents }) })}
                        {" · "}
                        {trend === 0 ? t("orgs.trendSame") : t("orgs.trend", { pct: f.percent(trend, { signed: true }) })}
                      </span>
                    </span>
                    <LevelBadge level={o.level} />
                    <ChevronRight aria-hidden="true" className="size-3.5 text-subtle-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </SectionCard>
  );
}

/* ------------------------------------------------------------------ */
/* Меры                                                                */
/* ------------------------------------------------------------------ */

export function MeasuresCard({ data }: { data: Summary }) {
  const t = useT("overview");
  const f = useFormat();
  const list = useMeasures({});

  const open = list.data?.summary.open ?? data.measures.open;
  const overdue = list.data?.summary.overdue ?? data.measures.overdue;
  const top = (list.data?.items ?? []).filter((m) => m.status !== "done").slice(0, 3);

  return (
    <SectionCard title={t("measures.title")} actions={<MoreLink href="/measures">{t("measures.all")}</MoreLink>}>
      <Link
        href="/measures"
        className="grid grid-cols-2 divide-x rounded-lg border outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="px-4 py-2.5">
          <span className="block text-xs text-muted-foreground">{t("measures.open")}</span>
          <span className="mt-0.5 block text-xl font-semibold tabular-nums">{f.number(open)}</span>
        </span>
        <span className="px-4 py-2.5">
          <span className="block text-xs text-muted-foreground">{t("measures.overdue")}</span>
          <span className={cn("mt-0.5 block text-xl font-semibold tabular-nums", overdue > 0 && "text-destructive")}>
            {f.number(overdue)}
          </span>
        </span>
      </Link>
      {top.length ? (
        <ul className="mt-3 space-y-2.5">
          {top.map((m) => (
            <li key={m.id} className="min-w-0">
              <p className="line-clamp-2 text-[13px] leading-snug font-medium text-foreground">{m.title}</p>
              <p className={cn("mt-0.5 text-xs text-muted-foreground", m.overdue && "text-destructive")}>
                {m.owner}
                {" · "}
                {m.overdue ? t("measures.overdueDue", { date: f.date(m.due) }) : t("measures.due", { date: f.date(m.due) })}
              </p>
            </li>
          ))}
        </ul>
      ) : open === 0 ? (
        <p className="mt-3 text-[13px] text-muted-foreground">{t("measures.empty")}</p>
      ) : null}
    </SectionCard>
  );
}

/* ------------------------------------------------------------------ */
/* Новые происшествия                                                  */
/* ------------------------------------------------------------------ */

export function RecentIncidentsCard({ data }: { data: Summary }) {
  const t = useT("overview");
  const tc = useT();
  const f = useFormat();

  return (
    <SectionCard title={t("incidents.title")} actions={<MoreLink href="/incidents">{t("incidents.all")}</MoreLink>} flush>
      {data.recent_incidents.length === 0 ? (
        <EmptyState compact title={t("incidents.empty")} description={null} />
      ) : (
        <ul>
          {data.recent_incidents.map((inc, i) => {
            const typeKey = incidentTypeKey(inc.type);
            const typeLabel = typeKey === "nearMiss" ? tc("plain.term.nearMiss") : tc(`common.incidentType.${typeKey}`);
            const status = incidentStatusKey(inc.status);
            return (
              <li key={inc.id} className={cn(i > 0 && "border-t")}>
                <Link
                  href={`/incidents?id=${encodeURIComponent(inc.id)}`}
                  className="block px-5 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span className="min-w-0 truncate">
                      <span className="tabular-nums">{f.date(inc.date)}</span>
                      {inc.org_name ? ` · ${inc.org_name}` : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {inc.serious ? <span className="font-medium text-destructive">{t("incidents.serious")}</span> : null}
                      {status ? <span>{t(`incidents.status.${status}`)}</span> : null}
                    </span>
                  </span>
                  <span className="mt-1 line-clamp-2 text-[13px] leading-snug text-foreground">
                    <span className="font-medium">{typeLabel}</span>
                    {inc.description ? `: ${inc.description}` : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
