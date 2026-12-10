"use client";

import { useT } from "@/lib/i18n";
import { normalizeRisk, type RiskLevel } from "@/lib/risk";
import { cn } from "@/lib/utils";

const FILL: Record<RiskLevel, string> = {
  critical: "bg-risk-critical",
  high: "bg-risk-high",
  medium: "bg-risk-medium",
  low: "bg-risk-low",
};

export type MeterBarProps = {
  /** Индекс 0–100. */
  value: number;
  /** Уровень риска для цвета (код, подпись или индекс); без него — по самому value. */
  level?: unknown;
  /** Отметка медианы; по умолчанию 50 (медианная организация). null — без отметки. */
  median?: number | null;
  className?: string;
};

/**
 * Полоса индекса риска 0–100 с отметкой медианы. Декоративная (aria-hidden):
 * число индекса рядом всегда выводится текстом. Ширина задаётся className (w-20, w-full…).
 */
export function MeterBar({ value, level, median = 50, className }: MeterBarProps) {
  const t = useT();
  const lvl = normalizeRisk(level ?? value) ?? normalizeRisk(value);
  const pct = Math.max(2, Math.min(100, value));
  return (
    <span
      aria-hidden="true"
      title={median !== null ? t("common.risk.median") : undefined}
      className={cn("relative inline-block h-1.5 w-20 shrink-0 rounded-full bg-muted", className)}
    >
      <span
        className={cn("absolute inset-y-0 left-0 rounded-full", lvl ? FILL[lvl] : "bg-muted-foreground")}
        style={{ width: `${pct}%` }}
      />
      {median !== null ? (
        <span
          className="absolute -top-1 h-3.5 w-px -translate-x-1/2 bg-foreground/45"
          style={{ left: `${median}%` }}
        />
      ) : null}
    </span>
  );
}
