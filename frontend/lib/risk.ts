/**
 * Уровни риска. Бэкенд отдаёт их в разных видах: "CRITICAL", "critical", «Критический»,
 * «высокий», индекс 0–100. Здесь всё сводится к одному коду и одной подписи через i18n.
 */
import type { TKey } from "@/lib/i18n/dictionaries";

export type RiskLevel = "critical" | "high" | "medium" | "low";

export const RISK_LEVELS: readonly RiskLevel[] = ["critical", "high", "medium", "low"] as const;

/** Пороги индекса риска 0–100 — как в backend/ml/risk_scorer.py. */
export const RISK_THRESHOLDS = { critical: 80, high: 60, medium: 40 } as const;

const ALIASES: Record<string, RiskLevel> = {
  critical: "critical",
  crit: "critical",
  "критический": "critical",
  "критичный": "critical",
  "критично": "critical",
  "сыни": "critical",
  high: "high",
  "высокий": "high",
  "высокая": "high",
  "жоғары": "high",
  medium: "medium",
  moderate: "medium",
  "средний": "medium",
  "средняя": "medium",
  "орташа": "medium",
  low: "low",
  "низкий": "low",
  "низкая": "low",
  "төмен": "low",
};

/** Индекс риска 0–100 → уровень. */
export function riskLevelFromIndex(index: number): RiskLevel {
  if (index >= RISK_THRESHOLDS.critical) return "critical";
  if (index >= RISK_THRESHOLDS.high) return "high";
  if (index >= RISK_THRESHOLDS.medium) return "medium";
  return "low";
}

/**
 * Нормализатор: "CRITICAL" | "high" | «Критический» | «  средний » | 72 | "72" → RiskLevel.
 * Нераспознанное значение → null.
 */
export function normalizeRisk(value: unknown): RiskLevel | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? riskLevelFromIndex(value) : null;
  }
  if (typeof value !== "string") return null;
  const s = value.trim().toLowerCase();
  if (!s) return null;
  if (s in ALIASES) return ALIASES[s];
  const n = Number(s.replace(",", "."));
  if (Number.isFinite(n)) return riskLevelFromIndex(n);
  return null;
}

/** Ключ подписи уровня для t(): t(riskLabelKey("high")) → «Высокий» / «Жоғары». */
export function riskLabelKey(level: RiskLevel | null): TKey {
  return level ? (`common.risk.${level}` as const) : "common.risk.unknown";
}

/** Порядок для сортировки: critical → low. */
export function riskRank(level: RiskLevel | null): number {
  return level ? RISK_LEVELS.indexOf(level) : RISK_LEVELS.length;
}

/** CSS-переменные уровня — для графиков и SVG (в классах используйте bg-risk-*, text-risk-*). */
export function riskColorVar(level: RiskLevel, variant: "solid" | "muted" | "foreground" = "solid"): string {
  const suffix = variant === "solid" ? "" : `-${variant}`;
  return `var(--risk-${level}${suffix})`;
}
