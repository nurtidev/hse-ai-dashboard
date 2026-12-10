/** Схемы ответов бэкенда, которые использует «Обзор» (и частично «Происшествия»). Сверено с backend/routers/*.py. */

export type MonthCount = { month: string; count: number };

/** GET /api/incidents/stats */
export type IncidentStats = {
  total: number;
  by_type: Record<string, number>;
  by_org: Record<string, number>;
  by_location: Record<string, number>;
  monthly_series: MonthCount[];
};

/** GET /api/korgau/stats */
export type AuditStats = {
  total_observations: number;
  total_violations: number;
  total_good_practices: number;
  total_proposals: number;
  by_category: Record<string, number>;
  by_org: Record<string, number>;
  /** «Устранено» | «В работе» | «Просрочено» → количество */
  resolution_status: Record<string, number>;
  monthly_series: MonthCount[];
};

export type ForecastPoint = {
  date: string;
  actual: number | null;
  predicted: number | null;
  lower: number | null;
  upper: number | null;
  is_forecast: boolean;
};

/** GET /api/incidents/predict?horizon=3|6|12&incident_type= */
export type PredictResponse = {
  horizon_months: number;
  incident_type: string | null;
  series: ForecastPoint[];
  summary: { total_predicted: number; total_lower: number; total_upper: number };
  model_metrics: { mae: number; rmse: number; r2: number; backtest_months: number; method: string };
};

/** GET /api/korgau/leading-indicator */
export type LeadingIndicator = {
  available: boolean;
  reason?: string;
  lag_months?: number;
  correlation?: number;
  strength?: string;
  months_analyzed?: number;
  episode?: {
    violations_period: string;
    violations_growth_pct: number;
    incidents_period: string;
    incidents_delta: number;
  } | null;
};

export type RiskFactorKey = "severity" | "violations" | "overdue" | "trend";

export type RiskFactor = {
  key: RiskFactorKey | string;
  label: string;
  weight: number;
  ratio_to_median: number;
  contribution: number;
};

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

/** GET /api/korgau/ratings */
export type RatingsResponse = { ratings: OrgRating[] };

export type AlertEvidence = { date: string; category: string; resolved: boolean; status: string };

export type AuditAlert = {
  /** Срочность сигнала: CRITICAL | HIGH | MEDIUM | LOW */
  level: string;
  level_code: string;
  label: string;
  org_id: string;
  org_name: string;
  message: string;
  count: number;
  unresolved_count: number | null;
  evidence: AlertEvidence[];
  recommended_action: string;
  /** Уровень риска организации из рейтинга. */
  org_risk_level: string | null;
  org_risk_label: string | null;
  org_risk_index: number | null;
};

/** GET /api/korgau/alerts */
export type AlertsResponse = { alerts: AuditAlert[] };

/** POST /api/briefing/generate?lang= */
export type BriefingResponse = {
  briefing: string;
  period: string;
  stats: { incidents: number; violations: number; critical_alerts: number };
};
