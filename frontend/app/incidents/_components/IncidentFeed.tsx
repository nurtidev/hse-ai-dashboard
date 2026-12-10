"use client";

import { useMemo } from "react";
import { RotateCcw, Search } from "lucide-react";

import { EmptyState, ErrorState } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { useApi } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { IncidentStatusBadge, TypeName, useTypeLabel } from "./labels";
import type { IncidentListItem, OrgOption } from "./types";
import type { useIncidentFeed } from "./useIncidentFeed";

const ALL = "all";

export type FeedControls = {
  search: string;
  setSearch: (v: string) => void;
  orgId: string | null;
  setOrgId: (v: string | null) => void;
  type: string | null;
  setType: (v: string | null) => void;
  serious: boolean;
  setSerious: (v: boolean) => void;
  reset: () => void;
};

/** Лента слева: фильтры, группировка по дням, «Показать ещё». */
export function IncidentFeed({
  feed,
  controls,
  selectedId,
  onSelect,
  className,
}: {
  feed: ReturnType<typeof useIncidentFeed>;
  controls: FeedControls;
  selectedId: string | null;
  onSelect: (item: IncidentListItem) => void;
  className?: string;
}) {
  const t = useT("incidents");
  const f = useFormat();
  const { locale } = useLocale();
  const typeLabel = useTypeLabel();

  const orgs = useApi<{ organizations: OrgOption[] }>("/api/incidents/organizations");
  const types = useApi<{ types: string[] }>("/api/incidents/types");

  const orgOptions = useMemo(
    () => (orgs.data?.organizations ?? []).slice().sort((a, b) => a.org_name.localeCompare(b.org_name, locale)),
    [orgs.data, locale],
  );

  const groups = useMemo(() => {
    const out: { date: string; items: IncidentListItem[] }[] = [];
    for (const item of feed.items) {
      const last = out[out.length - 1];
      if (last && last.date === item.date) last.items.push(item);
      else out.push({ date: item.date, items: [item] });
    }
    return out;
  }, [feed.items]);

  const filtered = Boolean(controls.search.trim() || controls.orgId || controls.type || controls.serious);

  return (
    <section
      aria-label={t("feed.title")}
      className={cn("flex min-w-0 flex-col rounded-lg border bg-card text-card-foreground shadow-xs", className)}
    >
      <div role="group" aria-label={t("filter.aria")} className="flex flex-col gap-2.5 border-b px-4 pt-4 pb-3">
        <h2 className="text-[15px] font-semibold">{t("feed.title")}</h2>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={controls.search}
            onChange={(e) => controls.setSearch(e.target.value)}
            placeholder={t("filter.search")}
            aria-label={t("filter.searchLabel")}
            className="h-8 pl-8"
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Select value={controls.orgId ?? ALL} onValueChange={(v) => controls.setOrgId(v === ALL ? null : v)}>
            <SelectTrigger size="sm" className="w-full min-w-0" aria-label={t("filter.org")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value={ALL}>{t("filter.allOrgs")}</SelectItem>
              {orgOptions.map((o) => (
                <SelectItem key={o.org_id} value={o.org_id}>
                  {o.org_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={controls.type ?? ALL} onValueChange={(v) => controls.setType(v === ALL ? null : v)}>
            <SelectTrigger size="sm" className="w-full min-w-0" aria-label={t("filter.type")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value={ALL}>{t("filter.allTypes")}</SelectItem>
              {(types.data?.types ?? []).map((x) => (
                <SelectItem key={x} value={x}>
                  {typeLabel(x)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Toggle
            variant="outline"
            size="sm"
            pressed={controls.serious}
            onPressedChange={controls.setSerious}
            title={t("filter.seriousHint")}
            className="data-[state=on]:border-brand data-[state=on]:bg-brand-muted data-[state=on]:text-brand-strong"
          >
            {t("filter.serious")}
          </Toggle>
          {filtered ? (
            <Button variant="ghost" size="sm" onClick={controls.reset}>
              <RotateCcw aria-hidden="true" />
              {t("filter.reset")}
            </Button>
          ) : null}
        </div>
        {!feed.loading && !feed.error ? (
          <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
            {t("feed.found", { count: f.number(feed.total) })}
          </p>
        ) : null}
      </div>

      <div
        className={cn("min-h-0 flex-1 overflow-y-auto", feed.refreshing && "opacity-60")}
        aria-busy={feed.loading || feed.refreshing || undefined}
      >
        {feed.loading ? (
          <FeedSkeleton />
        ) : feed.error ? (
          <ErrorState compact error={feed.error} onRetry={feed.refetch} />
        ) : !feed.items.length ? (
          filtered ? (
            <EmptyState
              compact
              title={t("feed.emptyFiltered")}
              description={t("feed.emptyFilteredHint")}
              action={
                <Button variant="outline" size="sm" onClick={controls.reset}>
                  {t("filter.reset")}
                </Button>
              }
            />
          ) : (
            <EmptyState compact title={t("feed.empty")} description={t("feed.emptyHint")} />
          )
        ) : (
          <>
            {groups.map((g) => (
              <section key={g.date} aria-label={f.dateLong(g.date)}>
                <h3 className="sticky top-0 z-10 border-b border-border-subtle bg-muted px-4 py-1.5 text-xs font-medium text-muted-foreground tabular-nums">
                  {f.dateLong(g.date)}
                </h3>
                <ul>
                  {g.items.map((item) => (
                    <FeedRow key={item.id} item={item} active={item.id === selectedId} onSelect={onSelect} />
                  ))}
                </ul>
              </section>
            ))}
            {feed.hasMore || feed.moreError ? (
              <div className="flex flex-col items-center gap-2 px-4 py-4">
                {feed.moreError ? (
                  <ErrorState compact error={feed.moreError} onRetry={feed.loadMore} className="py-2" />
                ) : (
                  <Button variant="outline" size="sm" onClick={feed.loadMore} disabled={feed.moreLoading}>
                    {t("feed.more")}
                  </Button>
                )}
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t("feed.shown", { shown: f.number(feed.items.length), total: f.number(feed.total) })}
                </span>
              </div>
            ) : null}
            {feed.moreLoading ? <FeedSkeleton rows={2} /> : null}
          </>
        )}
      </div>
    </section>
  );
}

function FeedRow({
  item,
  active,
  onSelect,
}: {
  item: IncidentListItem;
  active: boolean;
  onSelect: (item: IncidentListItem) => void;
}) {
  const t = useT("incidents");
  const place = [item.org_name, item.location].filter(Boolean).join(" · ");
  return (
    <li className="border-b border-border-subtle last:border-0">
      <button
        type="button"
        onClick={() => onSelect(item)}
        aria-current={active ? "true" : undefined}
        className={cn(
          "relative flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset",
          active && "bg-brand-muted hover:bg-brand-muted",
        )}
      >
        {active ? <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-brand" /> : null}
        <span className="flex items-start justify-between gap-2">
          <TypeName
            type={item.type}
            className={cn("text-[13px] leading-snug font-semibold", active && "text-brand-strong")}
          />
          {item.time ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{item.time}</span> : null}
        </span>
        {place ? <span className="truncate text-xs text-muted-foreground">{place}</span> : null}
        {item.description ? (
          <span className="line-clamp-2 text-xs leading-relaxed text-foreground/80">{item.description}</span>
        ) : null}
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <IncidentStatusBadge value={item.status} />
          {item.serious ? (
            <span className="inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-medium text-foreground">
              {t("feed.serious")}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

function FeedSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <ul aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex flex-col gap-2 border-b border-border-subtle px-4 py-3">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-full" />
        </li>
      ))}
    </ul>
  );
}
