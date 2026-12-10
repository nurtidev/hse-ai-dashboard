"use client";

import { useCallback, useSyncExternalStore } from "react";

import { useT } from "@/lib/i18n";
import { incidentTypeKey } from "@/lib/incident-types";
import { cn } from "@/lib/utils";

import { incidentStatusKey } from "./types";

/**
 * Вид происшествия простыми словами (раздел 2 NEW_IA): Near-miss → «Чуть не случилось»,
 * НС → «Несчастный случай». Подписи локальные: в common.incidentType.* у Near-miss старая формулировка.
 */
export function useTypeLabel() {
  const t = useT("incidents");
  return useCallback((apiType: string | null | undefined) => t(`type.${incidentTypeKey(apiType)}`), [t]);
}

/** Название вида; у «Чуть не случилось» — подсказка «потенциально опасное происшествие». */
export function TypeName({ type, className }: { type: string; className?: string }) {
  const t = useT("incidents");
  const label = useTypeLabel();
  const nearMiss = incidentTypeKey(type) === "nearMiss";
  return (
    <span className={className} title={nearMiss ? t("type.nearMissHint") : undefined}>
      {label(type)}
    </span>
  );
}

const STATUS_STYLE = {
  open: "bg-secondary text-secondary-foreground",
  investigating: "bg-brand-muted text-brand-strong",
  closed: "border text-muted-foreground",
} as const;

/** Статус происшествия: нейтральные цвета (зелёный в системе только у «Исправлено»). */
export function IncidentStatusBadge({ value, className }: { value: string; className?: string }) {
  const t = useT("incidents");
  const key = incidentStatusKey(value);
  if (!value.trim()) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-medium whitespace-nowrap",
        key ? STATUS_STYLE[key] : "bg-secondary text-secondary-foreground",
        className,
      )}
    >
      {key ? t(`status.${key}`) : value}
    </span>
  );
}

const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribe(cb: () => void) {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}

/** Две колонки (лента + история) — от lg; ниже история открывается в Sheet. На сервере считаем «широкий». */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
}
