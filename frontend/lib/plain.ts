/**
 * Простые слова вместо технических терминов (docs/NEW_IA.md, раздел 2).
 *
 *   const p = usePlain();
 *   p.levelLabel(org.level)            // «Требует внимания»
 *   p.urgencyLabel(urgencyOf(alert))   // «Сегодня»
 *   p.signalSentence(alert)            // «Замечания «СИЗ» повторились 4 раза за 30 дней, 3 не исправлены»
 *   p.whyLines(rating)                 // 4 строки «Почему так» + положение на шкале
 *   p.forecastSentence(forecast_3m)    // «В ближайшие 3 месяца ожидаем около 45 происшествий (…)»
 *
 * Те же функции без хука принимают t (и locale для чисел): levelLabel(level, t), signalSentence(alert, t, locale).
 * Все тексты — из словаря plain (RU/KK). Русские фразы бэкенда — только запасной вариант.
 */
"use client";

import { useMemo } from "react";

import type { AlertParams } from "@/lib/alerts";
import { formatNumber, formatPercent } from "@/lib/format";
import { useLocale, useT, type TFunction, type TKey } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/types";
import { normalizeRisk, type RiskLevel } from "@/lib/risk";

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/* ------------------------------------------------------------------ */
/* Уровень опасности организации                                       */
/* ------------------------------------------------------------------ */

/** Ключ подписи уровня: «Опасно» / «Требует внимания» / «Под наблюдением» / «Спокойно». */
export function levelLabelKey(level: RiskLevel | null): TKey {
  return level ? (`plain.level.${level}` as const) : "plain.level.unknown";
}

/** Подпись уровня организации по-новому. level — любой вид: "high", "CRITICAL", «Высокий», 72. */
export function levelLabel(level: unknown, t: TFunction): string {
  return t(levelLabelKey(normalizeRisk(level)));
}

/* ------------------------------------------------------------------ */
/* Срочность                                                           */
/* ------------------------------------------------------------------ */

export type Urgency = "today" | "week" | "watch";
export const URGENCIES: readonly Urgency[] = ["today", "week", "watch"] as const;

export type UrgencySource = {
  /** Готовая срочность из /api/summary (todo[].urgency). */
  urgency?: string | null;
  /** Срочность сигнала: critical | high | medium | low. */
  level_code?: string | null;
  /** То же в верхнем регистре: CRITICAL | HIGH | MEDIUM | LOW. */
  level?: string | null;
};

/** Срочность: critical/high → «Сегодня», medium → «На этой неделе», low → «Держать на контроле». */
export function urgencyOf(alert: UrgencySource): Urgency {
  const ready = String(alert.urgency ?? "").toLowerCase();
  if ((URGENCIES as readonly string[]).includes(ready)) return ready as Urgency;
  const code = String(alert.level_code || alert.level || "").toLowerCase();
  if (code === "critical" || code === "high") return "today";
  if (code === "medium") return "week";
  return "watch";
}

/** Порядок для сортировки: today → week → watch. */
export function urgencyRank(u: Urgency): number {
  return URGENCIES.indexOf(u);
}

export function urgencyLabel(u: Urgency, t: TFunction): string {
  return t(`plain.urgency.${u}`);
}

/* ------------------------------------------------------------------ */
/* Фраза того, что требует внимания (rule + params)                    */
/* ------------------------------------------------------------------ */

export type SignalLike = {
  rule?: string | null;
  params?: (AlertParams & { count?: number }) | null;
  count?: number | null;
  unresolved_count?: number | null;
  /** Русская фраза бэкенда — запасной вариант для неизвестного правила. */
  message?: string | null;
};

/**
 * repeat: «Замечания «СИЗ» повторились 4 раза за 30 дней, 3 не исправлены»;
 * growth_yoy: «Замечаний в 2,5 раза больше, чем год назад (5 против 2)»;
 * spike: «Замечаний за месяц вдвое больше обычного»;
 * improvement: «Замечаний на 40 % меньше, чем год назад».
 */
export function signalSentence(alert: SignalLike, t: TFunction, locale: Locale = "ru"): string {
  const p = alert.params ?? {};
  const num = (v: number, decimals = 0) => formatNumber(locale, v, { decimals });
  const pct = (v: number) => formatPercent(locale, Math.abs(v));

  switch (alert.rule) {
    case "repeat": {
      const count = isNum(p.count) ? p.count : alert.count;
      if (!p.category || !isNum(count)) break;
      let text = t("plain.signal.repeat", { category: p.category, count, days: num(p.days ?? 30) });
      if (isNum(alert.unresolved_count) && alert.unresolved_count > 0) {
        text += `, ${t("plain.signal.unresolved", { count: alert.unresolved_count })}`;
      }
      return text;
    }
    case "growth_yoy": {
      const count = isNum(p.count) ? p.count : alert.count;
      if (isNum(count) && isNum(p.previous) && p.previous > 0) {
        const ratio = count / p.previous;
        if (ratio >= 2) {
          return t("plain.signal.growthTimes", { ratio: num(ratio, 1), count: num(count), previous: num(p.previous) });
        }
        return t("plain.signal.growthPct", {
          pct: pct(isNum(p.growth_pct) ? p.growth_pct : (ratio - 1) * 100),
          count: num(count),
          previous: num(p.previous),
        });
      }
      if (isNum(p.growth_pct)) return t("plain.signal.growthPctOnly", { pct: pct(p.growth_pct) });
      break;
    }
    case "spike": {
      if (isNum(p.ratio) && p.ratio > 0) {
        if (p.ratio >= 1.8 && p.ratio < 2.25) return t("plain.signal.spikeDouble");
        return t("plain.signal.spikeTimes", { ratio: num(p.ratio, 1) });
      }
      const count = isNum(p.count) ? p.count : alert.count;
      if (isNum(count)) {
        return t("plain.signal.spikeNew", { remarks: t("plain.count.remarks", { count }) });
      }
      break;
    }
    case "improvement":
      if (isNum(p.decline_pct)) return t("plain.signal.improvement", { pct: pct(p.decline_pct) });
      break;
  }
  return alert.message ?? "";
}

/* ------------------------------------------------------------------ */
/* «Почему так» — 4 строки из factors[]                                */
/* ------------------------------------------------------------------ */

export type FactorKey = "severity" | "violations" | "overdue" | "trend";
export const FACTOR_KEYS: readonly FactorKey[] = ["severity", "violations", "overdue", "trend"] as const;

export type RatingLike = {
  factors?: { key: string; ratio_to_median: number }[] | null;
  /** Доля замечаний, не исправленных в срок, 0–1. */
  overdue_share?: number | null;
  /** Изменение замечаний за 3 месяца к предыдущим 3, %. */
  violations_trend_pct?: number | null;
  total_violations?: number | null;
};

export type WhyLine = {
  key: FactorKey;
  /** Готовое предложение. */
  text: string;
  /** Во сколько раз больше типичной организации (1 — как у типичной); null — нет данных. */
  ratio: number | null;
  /** worse — хуже типичной, better — лучше, same — примерно как у типичной. */
  tone: "worse" | "better" | "same";
  /** Положение отметки на шкале 0–1: 0,5 — типичная организация, правее — хуже. */
  position: number;
};

/** «На 40 % больше / меньше, чем у типичной организации» по отношению к типичной (ratio_to_median). */
export function compareToTypical(ratio: number, t: TFunction, locale: Locale = "ru"): string {
  if (ratio > 1.05) return t("plain.compare.more", { pct: formatPercent(locale, diffPct(ratio)) });
  if (ratio < 0.95) return t("plain.compare.less", { pct: formatPercent(locale, diffPct(ratio)) });
  return t("plain.compare.same");
}

/** N = round(|r − 1| · 100). */
function diffPct(ratio: number): number {
  return Math.round(Math.abs(ratio - 1) * 100);
}

function toneOf(ratio: number | null): WhyLine["tone"] {
  if (ratio === null) return "same";
  if (ratio > 1.05) return "worse";
  if (ratio < 0.95) return "better";
  return "same";
}

/** Четыре предложения «Почему так» в порядке severity, violations, overdue, trend. */
export function whyLines(rating: RatingLike, t: TFunction, locale: Locale = "ru"): WhyLine[] {
  const ratios = new Map<string, number>();
  for (const f of rating.factors ?? []) {
    if (isNum(f.ratio_to_median)) ratios.set(f.key, f.ratio_to_median);
  }
  const pct = (n: number) => formatPercent(locale, n);

  return FACTOR_KEYS.map((key): WhyLine => {
    const ratio = ratios.get(key) ?? null;
    let text = "";
    switch (key) {
      case "severity":
      case "violations": {
        const r = ratio ?? 1;
        text =
          r > 1.05
            ? t(`plain.why.${key}.more`, { pct: pct(diffPct(r)) })
            : r < 0.95
              ? t(`plain.why.${key}.less`, { pct: pct(diffPct(r)) })
              : t(`plain.why.${key}.same`);
        break;
      }
      case "overdue": {
        const share = isNum(rating.overdue_share) ? rating.overdue_share : 0;
        if (share <= 0) {
          text = t(rating.total_violations === 0 ? "plain.why.overdue.noRemarks" : "plain.why.overdue.none");
        } else {
          const k = Math.round(1 / share);
          text = k <= 1 ? t("plain.why.overdue.most") : t("plain.why.overdue.share", { k });
        }
        break;
      }
      case "trend": {
        const tr = isNum(rating.violations_trend_pct) ? rating.violations_trend_pct : 0;
        if (tr >= 90 && tr <= 110) text = t("plain.why.trend.double");
        else if (tr > 110) text = t("plain.why.trend.times", { ratio: formatNumber(locale, 1 + tr / 100, { decimals: 1 }) });
        else if (tr >= 5) text = t("plain.why.trend.more", { pct: pct(tr) });
        else if (tr <= -5) text = t("plain.why.trend.less", { pct: pct(Math.abs(tr)) });
        else text = t("plain.why.trend.same");
        break;
      }
    }
    const position = ratio === null ? 0.5 : Math.min(1, Math.max(0, ratio / 2));
    return { key, text, ratio, tone: toneOf(ratio), position };
  });
}

/* ------------------------------------------------------------------ */
/* Прогноз простой фразой                                              */
/* ------------------------------------------------------------------ */

export type ForecastLike = { expected: number; low: number; high: number };

/** «В ближайшие 3 месяца ожидаем около 45 происшествий (скорее всего от 34 до 56)»; null — прогноза нет. */
export function forecastSentence(fc: ForecastLike | null | undefined, t: TFunction, locale: Locale = "ru"): string | null {
  if (!fc || !isNum(fc.expected)) return null;
  const n = (v: number) => formatNumber(locale, Math.round(v));
  return t("plain.forecast.sentence", { expected: n(fc.expected), low: n(fc.low), high: n(fc.high) });
}

/* ------------------------------------------------------------------ */
/* Хук: те же функции с текущим языком                                 */
/* ------------------------------------------------------------------ */

export function usePlain() {
  const t = useT();
  const { locale } = useLocale();
  return useMemo(
    () => ({
      levelLabel: (level: unknown) => levelLabel(level, t),
      urgencyLabel: (u: Urgency) => urgencyLabel(u, t),
      signalSentence: (alert: SignalLike) => signalSentence(alert, t, locale),
      whyLines: (rating: RatingLike) => whyLines(rating, t, locale),
      compareToTypical: (ratio: number) => compareToTypical(ratio, t, locale),
      forecastSentence: (fc: ForecastLike | null | undefined) => forecastSentence(fc, t, locale),
    }),
    [t, locale],
  );
}
