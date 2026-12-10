"use client";

import type { ReactNode } from "react";

import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type Status = "resolved" | "open" | "inProgress" | "overdue";

const STYLE: Record<Status, string> = {
  // зелёный — только «устранено»
  resolved: "bg-status-resolved-muted text-status-resolved-foreground",
  open: "bg-secondary text-secondary-foreground",
  inProgress: "bg-brand-muted text-brand-strong",
  overdue: "border border-destructive/40 text-destructive",
};

export type StatusBadgeProps = {
  status: Status;
  label?: ReactNode;
  className?: string;
};

/** Статус мероприятия/нарушения: Устранено, Открыто, В работе, Просрочено. */
export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const t = useT();
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium whitespace-nowrap",
        STYLE[status],
        className,
      )}
    >
      {label ?? t(`common.status.${status}`)}
    </span>
  );
}
