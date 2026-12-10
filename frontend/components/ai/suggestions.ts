import type { NsKey } from "@/lib/i18n";

import type { PageContext, PageKey } from "./context";

/** Готовые вопросы по страницам (словарь ai.suggest.<page>.<n>, {name} — название из контекста). */
const SUGGEST: Record<PageKey, readonly NsKey<"ai">[]> = {
  summary: ["suggest.summary.1", "suggest.summary.2", "suggest.summary.3", "suggest.summary.4"],
  orgs: ["suggest.orgs.1", "suggest.orgs.2", "suggest.orgs.3"],
  org: ["suggest.org.1", "suggest.org.2", "suggest.org.3", "suggest.org.4"],
  incidents: ["suggest.incidents.1", "suggest.incidents.2", "suggest.incidents.3"],
  incident: ["suggest.incident.1", "suggest.incident.2", "suggest.incident.3"],
  measures: ["suggest.measures.1", "suggest.measures.2", "suggest.measures.3"],
  reports: ["suggest.reports.1", "suggest.reports.2", "suggest.reports.3"],
};

/**
 * Подсказки для контекста. Подсказки организации подставляют её название — пока страница
 * его не сообщила, показываются общие подсказки раздела «Организации».
 */
export function suggestionKeys(ctx: PageContext | null): readonly NsKey<"ai">[] {
  if (!ctx) return SUGGEST.summary;
  if (ctx.page === "org" && !ctx.title) return SUGGEST.orgs;
  return SUGGEST[ctx.page];
}
