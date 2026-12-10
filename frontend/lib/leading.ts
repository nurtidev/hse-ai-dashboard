/**
 * Опережающий индикатор (GET /api/korgau/leading-indicator): нарушения на аудитах → происшествия.
 * Сила связи — по `strength_code`, периоды эпизода — по `*_from` / `*_to` ("YYYY-MM"),
 * подписи собираются через словарь и lib/format.ts на языке интерфейса.
 */
import { formatMonthRange, formatNumber, formatPercent } from "@/lib/format";
import { translate } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/types";

export type LeadingStrength = "strong" | "moderate" | "weak";

export type LeadingEpisode = {
  violations_growth_pct: number;
  incidents_delta: number;
  violations_from: string;
  violations_to: string;
  incidents_from: string;
  incidents_to: string;
  /** Русская фраза бэкенда — не показываем. */
  violations_period?: string;
  incidents_period?: string;
};

export type LeadingIndicator =
  | { available: false; reason?: string }
  | {
      available: true;
      lag_months: number;
      correlation: number;
      /** Русская подпись бэкенда — не показываем, есть strength_code. */
      strength?: string;
      strength_code?: LeadingStrength;
      months_analyzed: number;
      episode?: LeadingEpisode | null;
    };

/** Сила связи: код с бэкенда, без него — по порогам r (0,5 / 0,3), как в routers/korgau.py. */
export function leadingStrength(d: { correlation?: number; strength_code?: string } | undefined): LeadingStrength {
  const code = d?.strength_code;
  if (code === "strong" || code === "moderate" || code === "weak") return code;
  const r = d?.correlation ?? 0;
  return r >= 0.5 ? "strong" : r >= 0.3 ? "moderate" : "weak";
}

export type MonthRange = { from: string; to: string };

export function episodeRanges(e: LeadingEpisode | null | undefined): { violations: MonthRange; incidents: MonthRange } | null {
  if (!e?.violations_from || !e.incidents_from) return null;
  return {
    violations: { from: e.violations_from, to: e.violations_to || e.violations_from },
    incidents: { from: e.incidents_from, to: e.incidents_to || e.incidents_from },
  };
}

/** «Пример из ваших данных: за февраль–март 2025 нарушения выросли на 94 %, а за май–июнь 2025…» */
export function leadingEpisodeText(e: LeadingEpisode | null | undefined, locale: Locale): string | null {
  const r = episodeRanges(e);
  if (!e || !r) return null;
  const vars = {
    vperiod: formatMonthRange(locale, r.violations.from, r.violations.to),
    iperiod: formatMonthRange(locale, r.incidents.from, r.incidents.to),
    pct: formatPercent(locale, e.violations_growth_pct),
    delta: formatNumber(locale, e.incidents_delta),
  };
  return translate(locale, e.incidents_delta > 0 ? "common.leading.episode" : "common.leading.episodeNoDelta", vars);
}
