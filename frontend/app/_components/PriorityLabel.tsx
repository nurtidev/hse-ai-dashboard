"use client";

import { Signal, SignalHigh, SignalLow, SignalMedium } from "lucide-react";

import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import type { Priority } from "./alert-text";

const ICON = { critical: Signal, high: SignalHigh, medium: SignalMedium, low: SignalLow } as const;

/**
 * Приоритет сигнала (срочность алерта). Намеренно не цвета риска: риск организации
 * показывает RiskBadge рядом, а приоритет — «сила сигнала» иконкой и словом.
 */
export function PriorityLabel({ priority, className }: { priority: Priority; className?: string }) {
  const t = useT("overview");
  const Icon = ICON[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs whitespace-nowrap",
        priority === "critical" ? "font-medium text-destructive" : "text-muted-foreground",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
      {t("priority.label", { level: t(`priority.${priority}`) })}
    </span>
  );
}

/** Счётчик сигналов одного приоритета для полосы «Требует внимания». */
export function PriorityChip({ priority, count }: { priority: Priority; count: number }) {
  const t = useT("overview");
  const Icon = ICON[priority];
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border bg-card px-2.5 text-xs whitespace-nowrap",
        priority === "critical" ? "border-destructive/40 text-destructive" : "text-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" strokeWidth={2.25} />
      {t(`priority.chip.${priority}`)}
      <span className="font-semibold tabular-nums">{count}</span>
    </span>
  );
}
