/**
 * Сигналы поведенческих аудитов (GET /api/korgau/alerts).
 * Текст сигнала и рекомендуемое действие собираются из словаря по `rule` + `params`,
 * поэтому они одинаковы на всех страницах и есть на казахском. Русская фраза бэкенда
 * (`message`, `recommended_action`) — только запасной вариант для неизвестного правила.
 */
import { formatNumber, formatPercent } from "@/lib/format";
import { translate } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/types";

export type AlertEvidence = { date: string; category: string; resolved: boolean; status: string };

export type AlertRule = "spike" | "repeat" | "growth_yoy" | "improvement";

export type AlertParams = {
  /** spike */
  count?: number;
  norm_per_month?: number;
  ratio?: number | null;
  /** repeat */
  category?: string;
  days?: number;
  /** growth_yoy */
  growth_pct?: number;
  previous?: number;
  /** improvement */
  decline_pct?: number;
};

export type AuditAlert = {
  /** Срочность сигнала: CRITICAL | HIGH | MEDIUM | LOW */
  level: string;
  level_code?: string;
  label?: string;
  org_id: string;
  org_name: string;
  /** Готовая русская фраза бэкенда — запасной вариант. */
  message: string;
  count: number;
  unresolved_count: number | null;
  evidence?: AlertEvidence[];
  /** Готовая русская фраза бэкенда — запасной вариант. */
  recommended_action: string;
  rule?: AlertRule | string;
  params?: AlertParams;
  /** Уровень риска организации из рейтинга. */
  org_risk_level?: string | null;
  org_risk_label?: string | null;
  org_risk_index?: number | null;
};

export type AlertsResponse = { alerts: AuditAlert[] };

/** Приоритет сигнала (срочность реакции) — не уровень риска организации. */
export type Priority = "critical" | "high" | "medium" | "low";
export const PRIORITIES: readonly Priority[] = ["critical", "high", "medium", "low"] as const;

export function alertPriority(a: Pick<AuditAlert, "level" | "level_code">): Priority {
  const code = String(a.level_code || a.level || "").toLowerCase();
  return (PRIORITIES as readonly string[]).includes(code) ? (code as Priority) : "low";
}

/** Сигналы, отсортированные по приоритету (критические сверху), порядок внутри приоритета сохраняется. */
export function sortByPriority<T extends Pick<AuditAlert, "level" | "level_code">>(alerts: T[]): T[] {
  return [...alerts].sort((a, b) => PRIORITIES.indexOf(alertPriority(a)) - PRIORITIES.indexOf(alertPriority(b)));
}

/** Срочные сигналы: критический и высокий приоритет (их бот отправляет в Telegram). */
export function isUrgent(a: Pick<AuditAlert, "level" | "level_code">): boolean {
  const p = alertPriority(a);
  return p === "critical" || p === "high";
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Текст сигнала на языке locale. Telegram-превью передаёт "ru": бот пишет по-русски. */
export function alertMessage(a: AuditAlert, locale: Locale): string {
  const p = a.params ?? {};
  const n = (v: number, decimals = 0) => formatNumber(locale, v, { decimals });
  switch (a.rule) {
    case "spike":
      if (isNum(p.count) && isNum(p.ratio) && isNum(p.norm_per_month) && p.norm_per_month > 0) {
        return translate(locale, "common.alert.msg.spike", {
          violations: translate(locale, "common.count.violations", { count: p.count }),
          ratio: n(p.ratio, 1),
          norm: n(p.norm_per_month, 1),
        });
      }
      if (isNum(p.count)) {
        return translate(locale, "common.alert.msg.spikeNew", {
          violations: translate(locale, "common.count.violations", { count: p.count }),
        });
      }
      break;
    case "repeat":
      if (p.category && isNum(p.count)) {
        return translate(locale, "common.alert.msg.repeat", {
          category: p.category,
          count: p.count,
          days: n(p.days ?? 30),
        });
      }
      break;
    case "growth_yoy":
      if (isNum(p.growth_pct)) {
        return translate(locale, "common.alert.msg.growth", { pct: formatPercent(locale, p.growth_pct) });
      }
      break;
    case "improvement":
      if (isNum(p.decline_pct)) {
        return translate(locale, "common.alert.msg.improvement", { pct: formatPercent(locale, p.decline_pct) });
      }
      break;
  }
  return a.message ?? "";
}

/** Рекомендуемое действие на языке locale. */
export function alertAction(a: AuditAlert, locale: Locale): string {
  switch (a.rule) {
    case "spike":
      return translate(locale, "common.alert.action.spike");
    case "repeat":
      if (a.params?.category) return translate(locale, "common.alert.action.repeat", { category: a.params.category });
      break;
    case "growth_yoy":
      return translate(locale, "common.alert.action.growth");
    case "improvement":
      return translate(locale, "common.alert.action.improvement");
  }
  return a.recommended_action ?? "";
}
