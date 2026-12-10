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
};

/** GET /api/incidents/investigate/{id}?lang= */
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
  /** Пустая строка — ИИ недоступен. */
  ai_analysis: string;
};
