"use client";

import Link from "next/link";
import { CalendarDays, CheckCircle2, MoreHorizontal, Sparkles, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { measureSourceKey, type Measure, type MeasureStatus } from "@/lib/measures";
import { cn } from "@/lib/utils";

import { daysFromToday, sourceHref } from "./helpers";

export type MeasureCardProps = {
  measure: Measure;
  busy?: boolean;
  onOpen: (measure: Measure, opener: HTMLElement) => void;
  onMove: (measure: Measure, status: MeasureStatus) => void;
};

/** Карточка меры на доске. Клик по карточке — MeasureDialog, статус — кнопкой или меню. */
export function MeasureCard({ measure: m, busy, onOpen, onMove }: MeasureCardProps) {
  const t = useT("measures");
  const tc = useT();
  const f = useFormat();
  const done = m.status === "done";
  const overdue = !done && m.overdue;
  const href = sourceHref(m);

  return (
    <article
      className={cn(
        "relative flex flex-col gap-2 rounded-lg border bg-card p-3.5 text-card-foreground shadow-xs",
        "hover:border-foreground/20",
        overdue && "border-destructive/40",
        busy && "opacity-60",
      )}
      aria-busy={busy || undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <SourceChip kind={m.source.kind} label={tc(measureSourceKey(m.source.kind))} />
        {m.org_id && m.org_name ? (
          <Link
            href={`/orgs/${encodeURIComponent(m.org_id)}`}
            className="relative z-10 truncate text-xs text-muted-foreground hover:text-brand hover:underline"
          >
            {m.org_name}
          </Link>
        ) : m.org_name ? (
          <span className="truncate text-xs text-muted-foreground">{m.org_name}</span>
        ) : null}
      </div>

      <h3 className="flex items-start gap-2 text-sm leading-snug font-semibold">
        {done ? (
          <CheckCircle2 aria-hidden="true" className="mt-px size-4 shrink-0 text-status-resolved" />
        ) : null}
        <button
          type="button"
          onClick={(e) => onOpen(m, e.currentTarget)}
          aria-label={`${t("page.card.open")}: ${m.title}`}
          className="text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {m.title}
        </button>
      </h3>

      {m.source.label ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          <span>{t("page.card.basis")}: </span>
          {href ? (
            <Link href={href} className="relative z-10 text-brand hover:underline">
              {m.source.label}
            </Link>
          ) : (
            m.source.label
          )}
        </p>
      ) : null}

      {done ? (
        m.result ? (
          <p className="rounded-md bg-status-resolved-muted px-2.5 py-2 text-xs leading-relaxed text-status-resolved-foreground">
            <span className="font-semibold">{t("page.card.result")}: </span>
            {m.result}
          </p>
        ) : (
          <p className="text-xs text-subtle-foreground">{t("page.card.noResult")}</p>
        )
      ) : null}

      <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-border-subtle pt-2.5 text-xs">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-foreground/90">
          <UserRound aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="sr-only">{t("page.card.owner")}: </span>
          <span className="truncate">{m.owner}</span>
        </span>
        {done ? (
          <span className="font-medium text-status-resolved-foreground tabular-nums">
            {t("page.doneAt", { date: f.date(m.done_at ?? m.due) })}
          </span>
        ) : (
          <DueLabel due={m.due} overdue={overdue} />
        )}
        <span className="relative z-10 ml-auto flex items-center gap-1">
          <StatusActions measure={m} busy={busy} onMove={onMove} />
        </span>
      </div>
    </article>
  );
}

function SourceChip({ kind, label }: { kind: Measure["source"]["kind"]; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-medium whitespace-nowrap",
        kind === "ai" ? "bg-brand-muted text-brand-strong" : "bg-muted text-muted-foreground",
      )}
    >
      {kind === "ai" ? <Sparkles aria-hidden="true" className="size-3" /> : null}
      {label}
    </span>
  );
}

function DueLabel({ due, overdue }: { due: string; overdue: boolean }) {
  const t = useT("measures");
  const f = useFormat();
  const days = daysFromToday(due);
  let rel: string | null = null;
  if (days !== null) {
    if (days < 0) rel = t("page.due.overdue", { count: -days });
    else if (days === 0) rel = t("page.due.today");
    else if (days === 1) rel = t("page.due.tomorrow");
    else rel = t("page.due.in", { count: days });
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 tabular-nums",
        overdue ? "font-medium text-destructive" : "text-foreground/90",
      )}
    >
      <CalendarDays aria-hidden="true" className={cn("size-3.5 shrink-0", !overdue && "text-muted-foreground")} />
      <span className="sr-only">{t("page.card.due")}: </span>
      {t("page.due.until", { date: f.date(due) })}
      {rel ? ` · ${rel}` : null}
    </span>
  );
}

const NEXT: Record<MeasureStatus, MeasureStatus | null> = { new: "in_progress", in_progress: "done", done: null };

function StatusActions({
  measure: m,
  busy,
  onMove,
}: {
  measure: Measure;
  busy?: boolean;
  onMove: (measure: Measure, status: MeasureStatus) => void;
}) {
  const t = useT("measures");
  const next = NEXT[m.status];
  const others = (["new", "in_progress", "done"] as const).filter((s) => s !== m.status && s !== next);
  const moveLabel = (s: MeasureStatus) =>
    s === "new"
      ? t("page.move.toNew")
      : s === "in_progress"
        ? t(m.status === "new" ? "page.move.start" : "page.move.toWork")
        : t("page.move.toDone");

  return (
    <>
      {next ? (
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={busy}
          onClick={() => onMove(m, next)}
          aria-label={`${next === "in_progress" ? t("page.move.start") : t("page.move.done")}: ${m.title}`}
        >
          {next === "in_progress" ? t("page.move.start") : t("page.move.done")}
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={busy}
            aria-label={`${t("page.move.menu")}: ${m.title}`}
          >
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuLabel className="text-xs text-muted-foreground">{t("page.move.menu")}</DropdownMenuLabel>
          {(next ? [next, ...others] : others).map((s) => (
            <DropdownMenuItem key={s} onSelect={() => onMove(m, s)}>
              {moveLabel(s)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
