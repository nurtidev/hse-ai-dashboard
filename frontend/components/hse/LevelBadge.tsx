"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { levelLabelKey } from "@/lib/plain";
import { normalizeRisk, type RiskLevel } from "@/lib/risk";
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

export type LevelBadgeProps = {
  /** Уровень организации в любом виде: "high", "CRITICAL", «Высокий», число 0–100. */
  level: unknown;
  /**
   * Число уровня опасности (risk_index). На экране не выводится — только в подсказке
   * «Уровень опасности: 60,2 из 100. У типичной организации — 50».
   */
  value?: number | null;
  /** soft — плашка (по умолчанию), dot — точка + текст для плотных списков. */
  variant?: "soft" | "dot";
  size?: "sm" | "md";
  className?: string;
};

/** Уровень организации по-новому: «Опасно», «Требует внимания», «Под наблюдением», «Спокойно». */
export function LevelBadge({ level, value, variant = "soft", size = "sm", className }: LevelBadgeProps) {
  const t = useT();
  const f = useFormat();
  const norm = normalizeRisk(level ?? value);
  const text = t(levelLabelKey(norm));

  const badge =
    variant === "dot" ? (
      <span className={cn("inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap", className)}>
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", norm ? DOT[norm] : "bg-muted-foreground")} />
        {text}
      </span>
    ) : (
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

  if (typeof value !== "number" || !Number.isFinite(value)) return badge;

  const hint = t("plain.level.hint", { value: f.number(value, { decimals: 1, minDecimals: 1 }) });
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} aria-label={`${text}. ${hint}`} className="inline-flex rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {badge}
        </span>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}
