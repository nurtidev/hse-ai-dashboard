"use client";

import type { ReactNode } from "react";

import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type Status = "resolved" | "open" | "inProgress" | "overdue";

const STYLE: Record<Status, string> = {
  // зелёный — только «исправлено»
  resolved: "bg-status-resolved-muted text-status-resolved-foreground",
  open: "bg-secondary text-secondary-foreground",
  inProgress: "bg-brand-muted text-brand-strong",
  overdue: "border border-destructive/40 text-destructive",
};

/**
 * Статус устранения нарушения из данных («Устранено», «В работе», «Просрочено», «Открыто»)
 * → Status. Подпись всегда берётся из словаря, а не из данных.
 */
export function statusFromApi(value: string | boolean | null | undefined): Status {
  if (value === true) return "resolved";
  const s = String(value ?? "").trim().toLowerCase();
  if (s === "устранено" || s === "true" || s === "1") return "resolved";
  if (s === "в работе") return "inProgress";
  if (s === "просрочено") return "overdue";
  return "open";
}

export type StatusBadgeProps = {
  status: Status;
  label?: ReactNode;
  className?: string;
};

/** Статус замечания: Исправлено, Не исправлено, В работе, Просрочено (подпись из common.status.*). */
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

/**
 * Статус замечания на проверке — одинаково во всех экранах:
 * «Исправлено» / «Не исправлено» / «Не исправлено в срок» (KK: Түзетілді / Түзетілмеген / Мерзімінде түзетілмеген).
 * «В работе» из данных для замечания — тоже «Не исправлено».
 */
export function RemarkStatusBadge({
  resolved,
  status,
  className,
}: {
  resolved?: boolean | null;
  status?: string | null;
  className?: string;
}) {
  const t = useT();
  const api = statusFromApi(resolved === true ? true : (status ?? null));
  if (api === "overdue") return <StatusBadge status="overdue" label={t("plain.term.overdue")} className={className} />;
  return <StatusBadge status={api === "resolved" ? "resolved" : "open"} className={className} />;
}
