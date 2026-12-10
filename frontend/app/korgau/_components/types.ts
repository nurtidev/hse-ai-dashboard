/** GET /api/korgau/stats */
export type AuditStats = {
  total_observations: number;
  total_violations: number;
  total_good_practices: number;
  total_proposals: number;
  by_category: Record<string, number>;
  by_org: Record<string, number>;
  resolution_status: Record<string, number>;
  monthly_series: { month: string; count: number }[];
};

/** GET /api/incidents/stats (нужен только помесячный ряд) */
export type IncidentStats = {
  total: number;
  monthly_series: { month: string; count: number }[];
};

export type RiskFactorKey = "severity" | "violations" | "overdue" | "trend";

export type RiskFactor = {
  key: RiskFactorKey | string;
  label: string;
  weight: number;
  ratio_to_median: number;
  contribution: number;
};

/** Элемент GET /api/korgau/ratings → ratings[] */
export type OrgRating = {
  org_id: string;
  org_name: string;
  total_incidents: number;
  total_violations: number;
  overdue_count: number;
  overdue_share: number;
  violations_trend_pct: number;
  risk_index: number;
  risk_level: string;
  level: string;
  factors: RiskFactor[];
  window: string;
};

/** GET /api/korgau/passport/{org_id} */
export type OrgPassport = {
  org_id: string;
  org_name: string;
  risk_index: number | null;
  risk_level: string;
  total_incidents: number;
  incidents_last_3m: number;
  trend_pct: number | null;
  forecast_next_30d: number | null;
  total_violations: number;
  unresolved_recent: number;
  top_violations: Record<string, number>;
  recommendations: string[];
};

export type { AlertEvidence, AuditAlert } from "@/lib/alerts";

/** GET /api/korgau/leading-indicator */
export type { LeadingIndicator } from "@/lib/leading";

export { statusFromApi } from "@/components/hse";

/** «2026-12» — текущий календарный месяц (данные за него неполные). */
export function currentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export { shiftMonth } from "@/lib/dates";

/** Помесячный ряд только из завершённых месяцев. */
export function fullMonths<T extends { month: string }>(series: T[], now = new Date()): T[] {
  const current = currentMonthKey(now);
  return series.filter((p) => p.month < current);
}
