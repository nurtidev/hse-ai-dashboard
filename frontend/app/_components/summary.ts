/** Ответ GET /api/summary?lang= (backend/routers/summary.py) и мелкие помощники экрана «Сводка». */
import { shiftMonth } from "@/lib/dates";
import type { AlertParams } from "@/lib/alerts";
import type { Urgency } from "@/lib/plain";

export type SummaryOrg = {
  org_id: string;
  org_name: string;
  level: string;
  risk_index: number;
  total_incidents: number;
  total_violations: number;
  violations_trend_pct: number;
};

export type SummaryTodo = {
  id: string;
  urgency: Urgency;
  org_id: string | null;
  org_name: string | null;
  org_level?: string | null;
  rule: string;
  params: (AlertParams & { count?: number }) | null;
  count: number | null;
  unresolved_count: number | null;
  recommended_action: string | null;
  measure_id: string | null;
};

export type SummaryIncident = {
  id: string;
  date: string;
  time?: string | null;
  type: string;
  serious: boolean;
  org_id: string | null;
  org_name: string | null;
  location?: string | null;
  description?: string | null;
  status?: string | null;
};

export type Summary = {
  period: { from: string; to: string };
  data_end: string | null;
  incidents_12m: number;
  incidents_prev_12m: number;
  change_pct: number | null;
  accidents_12m: number;
  accidents_prev_12m: number;
  near_miss_12m: number;
  violations_12m: number;
  overdue_12m: number;
  last_3m_vs_prev_3m_pct: number | null;
  last_3m?: { from: string; to: string; incidents: number; prev_incidents: number } | null;
  forecast_3m: { expected: number; low: number; high: number; period?: { from: string; to: string } } | null;
  orgs: SummaryOrg[];
  levels_count: { critical: number; high: number; medium: number; low: number };
  todo: SummaryTodo[];
  good_news: { org_id: string; org_name: string; params: AlertParams }[];
  recent_incidents: SummaryIncident[];
  measures: { open: number; overdue: number };
};

export type MonthCount = { month: string; count: number };

/** Незавершённый месяц по последней дате данных ("2026-12-10" → "2026-12"); null — месяц завершён. */
export function incompleteMonthOf(dataEnd: string | null | undefined): string | null {
  if (!dataEnd || !/^\d{4}-\d{2}-\d{2}/.test(dataEnd)) return null;
  const [y, m, d] = dataEnd.slice(0, 10).split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return d < lastDay ? dataEnd.slice(0, 7) : null;
}

/** Последние n завершённых месяцев ряда. */
export function lastCompleteMonths(series: MonthCount[] | undefined, incomplete: string | null, n: number): MonthCount[] {
  return (series ?? []).filter((x) => !incomplete || x.month < incomplete).slice(-n);
}

/** Месяцы от from до to включительно ("YYYY-MM"). */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let m = from; m <= to && out.length < 240; m = shiftMonth(m, 1)) out.push(m);
  return out;
}

/** Срок меры по срочности: сегодня → 3 дня, на этой неделе → 7, на контроле → 14. */
export const DUE_DAYS: Record<Urgency, number> = { today: 3, week: 7, watch: 14 };

/** Статус происшествия из данных → ключ словаря overview.incidents.status.*. */
export function incidentStatusKey(status: string | null | undefined): "closed" | "open" | "investigating" | null {
  const s = (status ?? "").trim().toLowerCase();
  if (s.startsWith("закрыт")) return "closed";
  if (s.startsWith("откры")) return "open";
  if (s.startsWith("расслед")) return "investigating";
  return null;
}
