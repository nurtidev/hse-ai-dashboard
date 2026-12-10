"use client";

import { Signal, SignalHigh, SignalLow, SignalMedium } from "lucide-react";

import type { Priority } from "@/lib/alerts";
import { translate, useLocale } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/types";
import { cn } from "@/lib/utils";

const ICON = { critical: Signal, high: SignalHigh, medium: SignalMedium, low: SignalLow } as const;

export type PriorityLabelProps = {
  priority: Priority;
  /** Язык подписи, если он отличается от интерфейса (превью Telegram всегда на русском). */
  locale?: Locale;
  className?: string;
};

/**
 * Приоритет сигнала — срочность реакции на алерт. Намеренно не цвета риска: уровень риска
 * организации показывает RiskBadge рядом, а приоритет — «сила сигнала» иконкой и словом.
 * Выглядит одинаково на «Обзоре», в «Аудитах», «Отчёте» и превью Telegram.
 */
export function PriorityLabel({ priority, locale, className }: PriorityLabelProps) {
  const ctx = useLocale();
  const lang = locale ?? ctx.locale;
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
      {translate(lang, "common.priority.label", { level: translate(lang, `common.priority.${priority}`) })}
    </span>
  );
}

/** Счётчик сигналов одного приоритета (полоса «Требует внимания»). */
export function PriorityChip({ priority, count }: { priority: Priority; count: number }) {
  const { locale } = useLocale();
  const Icon = ICON[priority];
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border bg-card px-2.5 text-xs whitespace-nowrap",
        priority === "critical" ? "border-destructive/40 text-destructive" : "text-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" strokeWidth={2.25} />
      {translate(locale, `common.priority.chip.${priority}`)}
      <span className="font-semibold tabular-nums">{count}</span>
    </span>
  );
}
