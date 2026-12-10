/** Элемент GET /api/incidents/for-investigation → incidents[] */
export type IncidentItem = {
  id: string;
  date: string;
  type: string;
  org_name: string;
  org_id: string;
  location: string;
  description_short: string;
};

export type TimelineEvent = {
  date: string;
  days_before: number;
  event_type: "violation" | "incident";
  category: string;
  description: string;
  resolved: boolean;
  /** Статус устранения из данных: «Устранено» | «В работе» | «Просрочено» (только у нарушений). */
  status?: string;
};

/** GET /api/incidents/investigate/{id}?ai=false — ответ сразу, без вывода ИИ. */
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
  /** При ?ai=false — null: вывод ИИ запрашивается отдельно. */
  ai_analysis: string | null;
};

/** GET /api/incidents/investigate/{id}/analysis?lang= — 10–40 с. Пустая строка — ИИ недоступен. */
export type InvestigationAnalysis = { ai_analysis: string | null };
