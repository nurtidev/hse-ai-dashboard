/** Подписи раздела «Организации», которые собираются из данных (без русских строк бэкенда). */
import type { Formatters } from "@/lib/format";
import { incidentTypeKey } from "@/lib/incident-types";
import type { ScopedTFunction, TFunction } from "@/lib/i18n";

export type Tone = "worse" | "better" | "same";

/** Изменение замечаний за 3 месяца словами: «больше на 90 %», «почти вдвое больше», «меньше на 31 %». */
export function trendWords(pct: number | null | undefined, t: ScopedTFunction<"orgs">, f: Formatters): { text: string; tone: Tone } {
  const v = typeof pct === "number" && Number.isFinite(pct) ? pct : 0;
  if (v >= 90 && v <= 110) return { text: t("trend.double"), tone: "worse" };
  if (v > 110) return { text: t("trend.times", { ratio: f.number(1 + v / 100, { decimals: 1 }) }), tone: "worse" };
  if (v >= 5) return { text: t("trend.more", { pct: f.percent(v) }), tone: "worse" };
  if (v <= -5) return { text: t("trend.less", { pct: f.percent(Math.abs(v)) }), tone: "better" };
  return { text: t("trend.same"), tone: "same" };
}

/**
 * Вид происшествия простыми словами (раздел 2 NEW_IA): «Чуть не случилось» с подсказкой,
 * «Несчастный случай», «Опасная ситуация»; прочие — common.incidentType.*; неизвестный — как в данных.
 */
export function incidentTypeLabel(type: string | null | undefined, tc: TFunction): { label: string; hint?: string } {
  const key = incidentTypeKey(type);
  if (key === "nearMiss") return { label: tc("plain.term.nearMiss"), hint: tc("plain.term.nearMissHint") };
  if (key === "accident") return { label: tc("plain.term.accident") };
  if (key === "hazard") return { label: tc("plain.term.hazard") };
  if (key === "other" && type) return { label: type };
  return { label: tc(`common.incidentType.${key}`) };
}

/** Число несчастных случаев из incidents_by_type. */
export function accidentsCount(byType: Record<string, number> | null | undefined): number {
  return Object.entries(byType ?? {}).reduce((s, [type, n]) => (incidentTypeKey(type) === "accident" ? s + n : s), 0);
}
