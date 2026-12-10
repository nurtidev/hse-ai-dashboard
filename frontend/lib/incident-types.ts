/** Тип происшествия из API (русская строка из данных) → ключ словаря common.incidentType.*. */
export type IncidentTypeKey =
  | "accident" | "equipment" | "fire" | "traffic" | "environment"
  | "hazard" | "nearMiss" | "microtrauma" | "health" | "other";

const MAP: Record<string, IncidentTypeKey> = {
  "НС (несчастный случай)": "accident",
  "Несчастный случай": "accident",
  "Авария оборудования": "equipment",
  "Пожар/Возгорание": "fire",
  "ДТП": "traffic",
  "Экологическое нарушение": "environment",
  "Опасная ситуация": "hazard",
  "Near-miss": "nearMiss",
  "Микротравма": "microtrauma",
  "Ухудшение здоровья": "health",
};

export function incidentTypeKey(apiType: string | null | undefined): IncidentTypeKey {
  return (apiType && MAP[apiType.trim()]) || "other";
}

/** Пример: const t = useT(); t(`common.incidentType.${incidentTypeKey(row.type)}`) */
export const SERIOUS_TYPE_KEYS: IncidentTypeKey[] = ["accident", "equipment", "fire", "traffic", "environment"];
