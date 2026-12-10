import type { AlertParams } from "@/lib/alerts";

/** /api/kpi/?reduction_pct=N */
export type KpiByType = {
  type: string;
  incidents_12m: number;
  cost_per_incident: number;
  prevented: number;
  direct_tenge: number;
  indirect_tenge: number;
  saved_tenge: number;
};

export type KpiScenario = {
  key: string;
  label: string;
  reduction_pct: number;
  saved_tenge_per_year: number;
  prevented_per_year: number;
};

export type KpiResponse = {
  period: { from: string; to: string };
  reduction_pct: number;
  summary: {
    incidents_12m: number;
    serious_12m: number;
    prevented_per_year: number;
    prevented_serious_per_year: number;
    saved_tenge_per_year: number;
    direct_tenge: number;
    indirect_tenge: number;
    predicted_incidents_next_year: number;
  };
  scenarios: KpiScenario[];
  by_type: KpiByType[];
  /** Русские формулировки — запасной вариант для неизвестного ключа. */
  assumptions: string[];
  /** Коды допущений параллельно assumptions[]: base, scenario, cost, indirect, excluded. */
  assumption_keys?: string[];
};

/** Пункт «Что требует внимания» из /api/summary (todo[]). */
export type TodoItem = {
  id: string;
  urgency: "today" | "week" | "watch";
  org_id: string;
  org_name: string;
  org_level?: string | null;
  rule: string;
  params?: AlertParams & { count?: number };
  count: number;
  unresolved_count: number | null;
  /** Действие простыми словами на языке запроса (lang). */
  recommended_action: string;
  measure_id: string | null;
};

/** /api/summary?lang= — только поля, нужные отчёту и рассылке. */
export type SummaryResponse = {
  period: { from: string; to: string };
  incidents_12m: number;
  accidents_12m: number;
  violations_12m: number;
  overdue_12m: number;
  /** Прогноз на ближайшие 3 месяца — тот же, что на «Сводке». null — данных мало. */
  forecast_3m: { expected: number; low: number; high: number; period?: { from: string; to: string } } | null;
  todo: TodoItem[];
  measures: { open: number; overdue: number };
};

/** /api/orgs */
export type OrgRow = {
  org_id: string;
  org_name: string;
  rank?: number;
  level: string;
  risk_index: number;
  total_incidents: number;
  total_violations: number;
  overdue_count: number;
  violations_trend_pct: number | null;
  measures_open?: number;
};

export type Briefing = { briefing: string; period: string };
