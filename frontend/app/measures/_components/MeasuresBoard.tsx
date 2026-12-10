"use client";

import { useT } from "@/lib/i18n";
import { type Measure, type MeasureStatus } from "@/lib/measures";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { MeasureCard } from "./MeasureCard";

const COLUMNS: readonly MeasureStatus[] = ["new", "in_progress", "done"] as const;

export type MeasuresBoardProps = {
  items: Measure[];
  busyId: string | null;
  onOpen: (measure: Measure, opener: HTMLElement) => void;
  onMove: (measure: Measure, status: MeasureStatus) => void;
};

/** Доска «Новые / В работе / Выполнены». Открытые — по порядку бэкенда (просроченные, затем по сроку), выполненные — свежие сверху. */
export function MeasuresBoard({ items, busyId, onOpen, onMove }: MeasuresBoardProps) {
  const t = useT("measures");

  return (
    <section aria-label={t("page.board")} className="grid items-start gap-3 lg:grid-cols-3">
      {COLUMNS.map((status) => {
        let list = items.filter((m) => m.status === status);
        if (status === "done") {
          list = [...list].sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));
        }
        const overdue = list.filter((m) => m.overdue).length;
        const headingId = `measures-col-${status}`;
        return (
          <div
            key={status}
            role="region"
            aria-labelledby={headingId}
            className="flex min-w-0 flex-col gap-2.5 rounded-lg bg-muted/60 p-2.5"
          >
            <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
              <h2 id={headingId} className="text-sm font-semibold">
                {t(`page.column.${status}`)}
                <span className="ml-1.5 font-medium text-muted-foreground tabular-nums">{list.length}</span>
              </h2>
              {status !== "done" && overdue > 0 ? (
                <span className="text-xs font-medium text-destructive tabular-nums">
                  {t("page.summary.overdue", { count: overdue })}
                </span>
              ) : null}
            </div>
            {list.length ? (
              <ul className="flex flex-col gap-2.5">
                {list.map((m) => (
                  <li key={m.id}>
                    <MeasureCard measure={m} busy={busyId === m.id} onOpen={onOpen} onMove={onMove} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed px-3 py-5 text-center text-xs text-muted-foreground">
                {t(`page.column.empty.${status}`)}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function BoardSkeleton() {
  return (
    <div className="grid items-start gap-3 lg:grid-cols-3" aria-busy="true">
      {[2, 2, 1].map((n, i) => (
        <div key={i} className="flex flex-col gap-2.5 rounded-lg bg-muted/60 p-2.5">
          <Skeleton className="mx-1 h-4 w-24" />
          {Array.from({ length: n }, (_, j) => (
            <div key={j} className={cn("flex flex-col gap-2 rounded-lg border bg-card p-3.5")}>
              <Skeleton className="h-5 w-32 rounded-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="mt-1 h-3.5 w-1/2" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
