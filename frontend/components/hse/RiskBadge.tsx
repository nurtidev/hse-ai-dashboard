"use client";

import type { ReactNode } from "react";

import { useT } from "@/lib/i18n";
import { normalizeRisk, riskLabelKey, type RiskLevel } from "@/lib/risk";
import { cn } from "@/lib/utils";

const SOFT: Record<RiskLevel, string> = {
  critical: "bg-risk-critical-muted text-risk-critical-foreground",
  high: "bg-risk-high-muted text-risk-high-foreground",
  medium: "bg-risk-medium-muted text-risk-medium-foreground",
  low: "bg-risk-low-muted text-risk-low-foreground",
};

const DOT: Record<RiskLevel, string> = {
  critical: "bg-risk-critical",
  high: "bg-risk-high",
  medium: "bg-risk-medium",
  low: "bg-risk-low",
};

export type RiskBadgeProps = {
  /** Любое значение уровня: "CRITICAL", "high", «Критический», индекс 0–100. */
  level: unknown;
  /** Своя подпись вместо «Высокий» (например, «Высокий · 72»). */
  label?: ReactNode;
  /** soft — плашка с подложкой (по умолчанию); dot — точка + текст, для плотных таблиц. */
  variant?: "soft" | "dot";
  size?: "sm" | "md";
  className?: string;
};

/** Бейдж уровня риска. Единственный способ показать уровень риска в интерфейсе. */
export function RiskBadge({ level, label, variant = "soft", size = "sm", className }: RiskBadgeProps) {
  const t = useT();
  const norm = normalizeRisk(level);
  const text = label ?? t(riskLabelKey(norm));

  if (variant === "dot") {
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap", className)}>
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", norm ? DOT[norm] : "bg-muted-foreground")} />
        {text}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap",
        size === "sm" ? "h-5 px-2 text-[11px]" : "h-6 px-2.5 text-xs",
        norm ? SOFT[norm] : "bg-muted text-muted-foreground",
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", norm ? DOT[norm] : "bg-muted-foreground")} />
      {text}
    </span>
  );
}
