import type { Status } from "@/components/hse";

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

export type AlertEvidence = {
  date: string;
  category: string;
  resolved: boolean;
  status: string;
};

/** Элемент GET /api/korgau/alerts → alerts[] */
export type AuditAlert = {
  level: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | string;
  level_code?: string;
  org_id: string;
  org_name: string;
  message: string;
  count: number;
  unresolved_count: number | null;
  evidence: AlertEvidence[];
  recommended_action: string;
  org_risk_level: string | null;
  org_risk_label: string | null;
  org_risk_index: number | null;
};

/** GET /api/korgau/leading-indicator */
export type LeadingIndicator =
  | { available: false; reason?: string }
  | {
      available: true;
      lag_months: number;
      correlation: number;
      strength: string;
      months_analyzed: number;
    };

/** Статус устранения из данных («Устранено», «В работе», «Просрочено») → StatusBadge. */
export function statusFromApi(value: string | null | undefined): Status {
  const s = (value ?? "").trim().toLowerCase();
  if (s === "устранено") return "resolved";
  if (s === "в работе") return "inProgress";
  if (s === "просрочено") return "overdue";
  return "open";
}

/** «2026-12» — текущий календарный месяц (данные за него неполные). */
export function currentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** Сдвиг месяца «2026-03» на n месяцев. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Помесячный ряд только из завершённых месяцев. */
export function fullMonths<T extends { month: string }>(series: T[], now = new Date()): T[] {
  const current = currentMonthKey(now);
  return series.filter((p) => p.month < current);
}
