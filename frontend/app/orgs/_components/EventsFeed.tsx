"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, ClipboardList, TriangleAlert } from "lucide-react";

import { EmptyState, SectionCard, StatusBadge, statusFromApi, type Status } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import type { OrgEvent } from "./types";
import { incidentTypeLabel } from "./words";

type Filter = "all" | "violation" | "incident";

const PAGE = 15;

/** Лента за 90 дней: происшествия и замечания вместе, новые сверху, по месяцам. */
export function EventsFeed({ events }: { events: OrgEvent[] }) {
  const t = useT("orgs");
  const tc = useT();
  const f = useFormat();
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);

  const counts = useMemo(
    () => ({
      all: events.length,
      violation: events.filter((e) => e.kind === "violation").length,
      incident: events.filter((e) => e.kind === "incident").length,
    }),
    [events],
  );

  const filtered = filter === "all" ? events : events.filter((e) => e.kind === filter);
  const shown = filtered.slice(0, limit);
  const rest = filtered.length - shown.length;

  // Группы по месяцам в порядке ленты.
  const groups: { month: string; items: OrgEvent[] }[] = [];
  for (const e of shown) {
    const m = e.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.month === m) last.items.push(e);
    else groups.push({ month: m, items: [e] });
  }

  const filterLabel: Record<Filter, string> = {
    all: t("events.filter.all"),
    violation: tc("plain.term.remarks"),
    incident: tc("plain.term.incidents"),
  };

  return (
    <SectionCard
      title={t("events.title")}
      flush
      actions={
        events.length ? (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            value={filter}
            onValueChange={(v) => {
              if (v) {
                setFilter(v as Filter);
                setLimit(PAGE);
              }
            }}
            aria-label={t("events.filter")}
          >
            {(["all", "violation", "incident"] as const).map((k) => (
              <ToggleGroupItem key={k} value={k} className="gap-1.5 px-2.5 text-xs">
                {filterLabel[k]}
                <span className="text-muted-foreground tabular-nums">{f.number(counts[k])}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null
      }
    >
      {shown.length === 0 ? (
        <EmptyState compact title={t("events.empty")} description={null} />
      ) : (
        <>
          {groups.map((g) => (
            <div key={g.month}>
              <div className="border-b bg-muted/40 px-5 py-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {f.month(`${g.month}-01`, "long")}
              </div>
              <ul className="divide-y border-b last:border-b-0">
                {g.items.map((e, i) => (
                  <li key={e.id ?? `${e.date}-${i}`}>
                    {e.kind === "incident" ? <IncidentRow e={e} /> : <RemarkRow e={e} />}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {rest > 0 ? (
            <div className="px-5 py-3">
              <Button type="button" variant="ghost" size="sm" className="text-brand" onClick={() => setLimit((n) => n + PAGE)}>
                {t("events.more", { count: Math.min(rest, PAGE) })}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </SectionCard>
  );
}

function DateCell({ date, strong }: { date: string; strong?: boolean }) {
  const f = useFormat();
  return (
    <span className={cn("w-20 shrink-0 pt-px text-xs tabular-nums", strong ? "font-semibold text-foreground" : "text-muted-foreground")}>
      {f.date(date)}
    </span>
  );
}

function RemarkRow({ e }: { e: OrgEvent }) {
  const t = useT("orgs");
  const tc = useT();
  const api = statusFromApi(e.resolved === true ? true : (e.status ?? null));
  const status: { kind: Status; label: string } =
    api === "resolved"
      ? { kind: "resolved", label: t("events.status.fixed") }
      : api === "overdue"
        ? { kind: "overdue", label: tc("plain.term.overdue") }
        : { kind: "open", label: t("events.status.notFixed") };
  return (
    <div className="flex items-start gap-3 px-5 py-2.5 text-[13px]">
      <DateCell date={e.date} />
      <ClipboardList aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 leading-snug">
        <span className="text-muted-foreground">
          {tc("plain.term.remark")}
          {e.category ? ` · ${e.category}` : ""}
          {e.description ? " — " : ""}
        </span>
        {e.description}
      </div>
      <StatusBadge status={status.kind} label={status.label} className="shrink-0" />
    </div>
  );
}

function IncidentRow({ e }: { e: OrgEvent }) {
  const t = useT("orgs");
  const tc = useT();
  const type = incidentTypeLabel(e.type, tc);
  const s = String(e.status ?? "").trim().toLowerCase();
  const status = s === "закрыто" ? t("events.status.closed") : s === "расследуется" ? t("events.status.investigating") : null;

  const body = (
    <>
      <DateCell date={e.date} strong />
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-foreground" />
      <div className="min-w-0 flex-1 leading-snug">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
          <span title={type.hint}>
            {tc("plain.term.incident")} · {type.label}
          </span>
          {e.serious ? (
            <span className="rounded-full border px-1.5 text-[11px] font-medium text-muted-foreground">{t("events.serious")}</span>
          ) : null}
        </div>
        {e.description ? <div className="mt-0.5 text-foreground/80">{e.description}</div> : null}
      </div>
      {status ? (
        <StatusBadge status={s === "закрыто" ? "open" : "inProgress"} label={status} className="shrink-0" />
      ) : null}
      {e.id ? <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> : null}
    </>
  );

  const cls = "flex items-start gap-3 bg-muted/40 px-5 py-2.5 text-[13px]";
  return e.id ? (
    <Link
      href={`/incidents?id=${encodeURIComponent(e.id)}`}
      className={cn(cls, "outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
