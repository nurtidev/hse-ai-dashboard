"use client";

import { useMemo } from "react";

import { EmptyState, ErrorState, SectionCard } from "@/components/hse";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";

import { IncidentStatusBadge, useTypeLabel } from "./labels";
import type { IncidentListItem, IncidentListResponse } from "./types";

const LIMIT = 4;

type Reason = "orgType" | "placeType" | "org" | "type";
const RANK: Record<Reason, number> = { orgType: 0, placeType: 1, org: 2, type: 3 };

/**
 * Похожие случаи до этого происшествия: та же организация и вид, то же место и вид,
 * та же организация, тот же вид. Считается на клиенте по двум запросам /api/incidents/list.
 */
export function SimilarCases({
  incident,
  onSelect,
}: {
  incident: { id: string; date: string; type: string; org_id: string | null; location: string };
  onSelect: (item: IncidentListItem) => void;
}) {
  const t = useT("incidents");
  const f = useFormat();
  const typeLabel = useTypeLabel();

  const byOrg = useApi<IncidentListResponse>(
    incident.org_id
      ? withQuery("/api/incidents/list", { org_id: incident.org_id, date_to: incident.date, limit: 30 })
      : null,
  );
  const byType = useApi<IncidentListResponse>(
    withQuery("/api/incidents/list", { incident_type: incident.type, date_to: incident.date, limit: 40 }),
  );

  const similar = useMemo(() => {
    const seen = new Map<string, { item: IncidentListItem; reason: Reason }>();
    const location = incident.location.trim().toLowerCase();
    for (const item of [...(byOrg.data?.items ?? []), ...(byType.data?.items ?? [])]) {
      if (item.id === incident.id || seen.has(item.id)) continue;
      const sameOrg = Boolean(incident.org_id) && item.org_id === incident.org_id;
      const sameType = item.type === incident.type;
      const samePlace = Boolean(location) && item.location.trim().toLowerCase() === location;
      const reason: Reason | null =
        sameOrg && sameType ? "orgType" : samePlace && sameType ? "placeType" : sameOrg ? "org" : sameType ? "type" : null;
      if (reason) seen.set(item.id, { item, reason });
    }
    return [...seen.values()]
      .sort((a, b) => RANK[a.reason] - RANK[b.reason] || b.item.date.localeCompare(a.item.date))
      .slice(0, LIMIT);
  }, [byOrg.data, byType.data, incident]);

  const loading = byType.loading || byOrg.loading;
  const error = byType.error ?? byOrg.error;

  return (
    <SectionCard title={t("similar.title")} description={t("similar.subtitle")} flush={similar.length > 0 && !loading}>
      {loading ? (
        <div aria-busy="true" className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="h-4 w-12" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState
          compact
          error={error}
          onRetry={() => {
            byOrg.refetch();
            byType.refetch();
          }}
        />
      ) : !similar.length ? (
        <EmptyState compact title={t("similar.empty")} description="" />
      ) : (
        <ul>
          {similar.map(({ item, reason }) => (
            <li key={item.id} className="border-b border-border-subtle last:border-0">
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="flex w-full gap-3 px-5 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
              >
                <span className="w-20 shrink-0 text-xs font-medium tabular-nums">{f.date(item.date)}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-[13px]">
                    <span className="font-semibold">{typeLabel(item.type)}</span>
                    <span className="text-muted-foreground">
                      {" · "}
                      {[item.org_name, item.location].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {item.description ? (
                    <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.description}</span>
                  ) : null}
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <IncidentStatusBadge value={item.status} />
                    {t(`similar.reason.${reason}`)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
