"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { EmptyState, ErrorState } from "@/components/hse";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { incidentTypeKey, type IncidentTypeKey } from "@/lib/incident-types";
import { cn } from "@/lib/utils";

import type { IncidentItem } from "./types";

const ALL = "all";

export function IncidentList({
  incidents,
  loading,
  error,
  onRetry,
  selectedId,
  onSelect,
}: {
  incidents: IncidentItem[];
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const t = useT("investigate");
  const tc = useT();
  const f = useFormat();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<IncidentTypeKey | typeof ALL>(ALL);

  const typeLabel = (k: IncidentTypeKey) => tc(`common.incidentType.${k}`);

  const types = useMemo(() => {
    const counts = new Map<IncidentTypeKey, number>();
    for (const i of incidents) {
      const k = incidentTypeKey(i.type);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [incidents]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return incidents.filter((i) => {
      const k = incidentTypeKey(i.type);
      if (type !== ALL && k !== type) return false;
      if (!q) return true;
      return [i.org_name, i.location, i.description_short, tc(`common.incidentType.${k}`)]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [incidents, query, type, tc]);

  return (
    <section className="flex min-w-0 flex-col rounded-lg border bg-card text-card-foreground shadow-xs lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)]">
      <div className="flex flex-col gap-3 px-4 pt-4 pb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[15px] font-semibold">{t("list.title")}</h2>
          {!loading && !error ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              {tc("common.count.incidents", { count: filtered.length })}
            </span>
          ) : null}
        </div>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("list.search")}
            aria-label={t("list.searchLabel")}
            className="h-8 pl-8"
          />
        </div>
        <Select value={type} onValueChange={(v) => setType(v as IncidentTypeKey | typeof ALL)}>
          <SelectTrigger size="sm" className="w-full" aria-label={t("list.typeFilter")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("list.allTypes")}</SelectItem>
            {types.map(([k, n]) => (
              <SelectItem key={k} value={k}>
                {typeLabel(k)} <span className="text-muted-foreground tabular-nums">· {f.number(n)}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto border-t max-lg:max-h-[420px]">
        {loading ? (
          <ul aria-busy="true">
            {Array.from({ length: 7 }, (_, i) => (
              <li key={i} className="flex flex-col gap-2 border-b border-border-subtle px-4 py-3">
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-full" />
              </li>
            ))}
          </ul>
        ) : error ? (
          <ErrorState compact error={error} onRetry={onRetry} />
        ) : !incidents.length ? (
          <EmptyState compact title={t("list.empty")} description={t("list.emptyHint")} />
        ) : !filtered.length ? (
          <EmptyState compact title={tc("common.empty.search")} description="" />
        ) : (
          <ul>
            {filtered.map((i) => {
              const active = i.id === selectedId;
              return (
                <li key={i.id} className="border-b border-border-subtle last:border-0">
                  <button
                    type="button"
                    onClick={() => onSelect(i.id)}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "relative flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset",
                      active && "bg-brand-muted hover:bg-brand-muted",
                    )}
                  >
                    {active ? (
                      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-brand" />
                    ) : null}
                    <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="tabular-nums">{f.date(i.date)}</span>
                      <span className="truncate">{i.org_name}</span>
                    </span>
                    <span className={cn("text-[13px] font-semibold", active && "text-brand-strong")}>
                      {typeLabel(incidentTypeKey(i.type))}
                    </span>
                    <span className="text-xs text-muted-foreground">{i.location}</span>
                    <span className="line-clamp-2 text-xs leading-relaxed text-foreground/80">{i.description_short}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
