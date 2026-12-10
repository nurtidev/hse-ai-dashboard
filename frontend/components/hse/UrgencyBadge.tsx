"use client";

import { CalendarDays, Clock, Eye } from "lucide-react";

import { useT } from "@/lib/i18n";
import { urgencyOf, type Urgency, type UrgencySource } from "@/lib/plain";
import { cn } from "@/lib/utils";

const ICON = { today: Clock, week: CalendarDays, watch: Eye } as const;

export type UrgencyBadgeProps = {
  /** Срочность ("today" | "week" | "watch") или сигнал/пункт todo — срочность вычислится через urgencyOf. */
  urgency: Urgency | UrgencySource;
  /** С префиксом «Срочность:» (по умолчанию — только слово: «Сегодня»). */
  withLabel?: boolean;
  className?: string;
};

/**
 * Срочность реакции: «Сегодня», «На этой неделе», «Держать на контроле».
 * Это не уровень опасности организации — без цветов уровня; «Сегодня» выделено text-destructive.
 */
export function UrgencyBadge({ urgency, withLabel = false, className }: UrgencyBadgeProps) {
  const t = useT();
  const u: Urgency = typeof urgency === "string" ? urgency : urgencyOf(urgency);
  const Icon = ICON[u];
  const word = t(`plain.urgency.${u}`);
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap",
        u === "today"
          ? "border-destructive/30 text-destructive"
          : u === "week"
            ? "bg-card text-foreground"
            : "bg-card text-muted-foreground",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2} />
      {withLabel ? t("plain.urgency.label", { value: word }) : word}
    </span>
  );
}
