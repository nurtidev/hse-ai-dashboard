"use client";

import Link from "next/link";
import { ListChecks } from "lucide-react";

import { EmptyState, ErrorState, SectionCard } from "@/components/hse";
import { CreateMeasureButton } from "@/components/measures";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { measureStatusKey, type Measure } from "@/lib/measures";
import { cn } from "@/lib/utils";

const STATUS_STYLE = {
  new: "border text-foreground",
  in_progress: "bg-brand-muted text-brand-strong",
  done: "bg-status-resolved-muted text-status-resolved-foreground",
  overdue: "border border-destructive/40 text-destructive",
} as const;

/** Меры этой организации: клик открывает MeasureDialog, внизу — «Добавить меру» (kind "manual"). */
export function OrgMeasures({
  orgId,
  orgName,
  items,
  loading,
  error,
  unavailable,
  onRetry,
  onOpen,
}: {
  orgId: string;
  orgName: string;
  items: Measure[];
  loading: boolean;
  error: unknown;
  unavailable: boolean;
  onRetry: () => void;
  onOpen: (m: Measure) => void;
}) {
  const t = useT("orgs");
  const tc = useT();
  const f = useFormat();

  let body;
  if (loading) {
    body = (
      <div className="flex flex-col gap-4 px-5 py-4" aria-busy="true">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    );
  } else if (unavailable) {
    body = <EmptyState compact icon={ListChecks} title={t("measures.unavailable")} description={null} />;
  } else if (error) {
    body = <ErrorState compact error={error} onRetry={onRetry} />;
  } else if (!items.length) {
    body = <EmptyState compact icon={ListChecks} title={t("measures.empty")} description={t("measures.emptyHint")} />;
  } else {
    body = (
      <ul className="divide-y">
        {items.map((m) => {
          const key = m.status !== "done" && m.overdue ? "overdue" : m.status;
          return (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => onOpen(m)}
                aria-haspopup="dialog"
                className="flex w-full flex-col gap-1.5 px-5 py-3 text-left outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="flex w-full items-start justify-between gap-3">
                  <span className={cn("text-[13px] leading-snug font-medium", m.status === "done" && "text-muted-foreground")}>
                    {m.title}
                  </span>
                  <span
                    className={cn(
                      "inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-medium whitespace-nowrap",
                      STATUS_STYLE[key],
                    )}
                  >
                    {tc(measureStatusKey(m))}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {m.owner} ·{" "}
                  <span className={cn("tabular-nums", key === "overdue" && "font-medium text-destructive")}>
                    {m.status === "done" && m.done_at
                      ? t("measures.doneAt", { date: f.date(m.done_at) })
                      : t("measures.due", { date: f.date(m.due) })}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <SectionCard
      title={t("measures.title")}
      flush
      actions={
        <Link href="/measures" className="text-xs font-medium text-brand hover:text-brand-strong">
          {t("measures.all")}
        </Link>
      }
      footer={
        unavailable ? null : (
          <CreateMeasureButton
            source={{ kind: "manual" }}
            defaults={{ org_id: orgId, org_name: orgName }}
            label={t("measures.add")}
            className="w-full border-dashed"
          />
        )
      }
    >
      {body}
    </SectionCard>
  );
}
