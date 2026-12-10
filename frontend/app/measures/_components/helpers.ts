import type { Measure } from "@/lib/measures";

/** Сколько дней от сегодня до даты "YYYY-MM-DD" (отрицательное — дата прошла). */
export function daysFromToday(day: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return null;
  const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/** Выполнена за последние 30 дней. */
export function doneWithin30d(m: Measure): boolean {
  if (m.status !== "done" || !m.done_at) return false;
  const t = new Date(m.done_at).getTime();
  return Number.isFinite(t) && Date.now() - t <= 30 * 86_400_000;
}

/** Ссылка на источник меры: сигнал → организация, происшествие → его история, ИИ → предложения ниже. */
export function sourceHref(m: Measure): string | null {
  switch (m.source.kind) {
    case "signal":
      return m.org_id ? `/orgs/${encodeURIComponent(m.org_id)}` : null;
    case "incident":
      return m.source.ref ? `/incidents?id=${encodeURIComponent(m.source.ref)}` : null;
    case "ai":
      return "#ai-proposals";
    default:
      return null;
  }
}

/** Сравнение названий без регистра и лишних пробелов: «Уже в мерах». */
export function titleKey(title: string): string {
  return title.trim().replace(/\s+/g, " ").toLocaleLowerCase("ru");
}
