/** Ответы /api/orgs и /api/orgs/{id} (docs/NEW_IA.md, 3.3 и 6). */
import type { AlertParams } from "@/lib/alerts";

export type OrgFactor = {
  key: string;
  ratio_to_median: number;
  weight?: number;
  contribution?: number;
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
  /** critical | high | medium | low */
  level: string;
  factors: OrgFactor[];
};

export type OrgListItem = OrgRating & { rank: number; measures_open: number };

export type OrgsResponse = { orgs: OrgListItem[] };

export type OrgMonth = { month: string; incidents: number; violations: number; partial?: boolean };

export type OrgEvent = {
  date: string;
  kind: "incident" | "violation";
  id?: string | null;
  type?: string | null;
  category?: string | null;
  description?: string | null;
  serious?: boolean | null;
  status?: string | null;
  resolved?: boolean | null;
};

export type OrgSignal = {
  id: string;
  urgency: string;
  org_id: string;
  org_name: string;
  rule: string;
  params: (AlertParams & { count?: number }) | null;
  count?: number | null;
  unresolved_count?: number | null;
  recommended_action?: string | null;
  measure_id?: string | null;
};

export type OrgDetail = {
  rating: OrgRating;
  rank: number;
  orgs_total: number;
  period?: { from: string; to: string } | null;
  monthly: OrgMonth[];
  events: OrgEvent[];
  top_categories: { category: string; count: number }[];
  signals: OrgSignal[];
  incidents_by_type: Record<string, number>;
};
