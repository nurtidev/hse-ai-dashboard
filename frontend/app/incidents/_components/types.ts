/** Элемент GET /api/incidents/list → items[] (тот же формат в /api/summary → recent_incidents). */
export type IncidentListItem = {
  id: string;
  date: string;
  time: string;
  type: string;
  serious: boolean;
  org_id: string;
  org_name: string;
  location: string;
  description: string;
  cause: string;
  /** «Открыто» | «Расследуется» | «Закрыто» */
  status: string;
};

export type IncidentListResponse = { total: number; offset: number; items: IncidentListItem[] };

export type IncidentStats = {
  total: number;
  by_type: Record<string, number>;
};

export type PredictSummary = {
  summary: { total_predicted: number; total_lower: number; total_upper: number };
};

export type OrgOption = { org_id: string; org_name: string };

/** GET /api/orgs → orgs[] (нужен только уровень организации). */
export type OrgsResponse = { orgs: { org_id: string; level: string; risk_index: number }[] };

export type TimelineEvent = {
  date: string;
  days_before: number;
  event_type: "violation" | "incident";
  category: string;
  description: string;
  resolved: boolean;
  /** «Устранено» | «В работе» | «Просрочено» (только у замечаний). */
  status?: string;
};

/** GET /api/incidents/investigate/{id}?ai=0 — сразу, без вывода ИИ. */
export type Investigation = {
  incident: {
    id: string;
    date: string;
    type: string;
    org_name: string;
    location: string;
    description: string;
    cause: string;
  };
  timeline: TimelineEvent[];
  stats: {
    violations_90d: number;
    unresolved: number;
    repeat_categories: Record<string, number>;
  };
  ai_analysis: string | null;
};

/** GET /api/incidents/investigate/{id}/analysis?lang= — 10–40 с. Пустая строка — ИИ недоступен. */
export type InvestigationAnalysis = { ai_analysis: string | null };

export type IncidentStatus = "open" | "investigating" | "closed";

/** Статус происшествия из данных → ключ словаря. Нераспознанный — null (показываем как есть). */
export function incidentStatusKey(value: string | null | undefined): IncidentStatus | null {
  const s = (value ?? "").trim().toLowerCase();
  if (s === "открыто") return "open";
  if (s === "расследуется") return "investigating";
  if (s === "закрыто") return "closed";
  return null;
}

/** Пустые значения из CSV («nan», «None») не показываем. */
export function clean(v: string | null | undefined): string {
  const s = (v ?? "").trim();
  return s && s.toLowerCase() !== "nan" && s.toLowerCase() !== "none" ? s : "";
}
