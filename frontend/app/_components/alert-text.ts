/**
 * Тексты алертов и эпизода опережающего индикатора приходят с бэкенда по-русски
 * (backend/ml/alerts.py, routers/korgau.py). Шаблоны там фиксированные, поэтому
 * разбираем их и собираем фразу через словарь — так казахская версия не остаётся русской.
 * Неизвестный формат — показываем текст как есть.
 */
import type { Formatters } from "@/lib/format";
import type { ScopedTFunction, TFunction } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/types";

import type { AuditAlert } from "./types";

type T = ScopedTFunction<"overview">;

const num = (s: string) => Number(s.replace(",", "."));

export function alertMessage(a: AuditAlert, t: T, tc: TFunction, f: Formatters): string {
  const msg = a.message ?? "";
  let m = /^(\d+)\s+\S+\s+за 30 дней — в ([\d.,]+) раза больше обычного \(([\d.,]+) в месяц\)/.exec(msg);
  if (m) {
    return t("alertMsg.spike", {
      violations: tc("common.count.violations", { count: Number(m[1]) }),
      ratio: f.number(num(m[2]), { decimals: 1 }),
      norm: f.number(num(m[3]), { decimals: 1 }),
    });
  }
  m = /^(\d+)\s+\S+\s+за 30 дней при отсутствии/.exec(msg);
  if (m) return t("alertMsg.spikeNew", { violations: tc("common.count.violations", { count: Number(m[1]) }) });
  m = /^Нарушения «(.+)» повторились (\d+)/.exec(msg);
  if (m) return t("alertMsg.repeat", { category: m[1], count: Number(m[2]) });
  m = /^Рост нарушений \+?(\d+)%/.exec(msg);
  if (m) return t("alertMsg.growth", { pct: f.percent(Number(m[1])) });
  m = /^Снижение нарушений на (\d+)%/.exec(msg);
  if (m) return t("alertMsg.decline", { pct: f.percent(Number(m[1])) });
  return msg;
}

export function alertAction(a: AuditAlert, t: T): string {
  const s = a.recommended_action ?? "";
  if (s.startsWith("Назначить внеплановую проверку")) return t("alertAction.inspection");
  const m = /целевой инструктаж по теме «(.+?)»/.exec(s);
  if (m) return t("alertAction.briefing", { category: m[1] });
  if (s.startsWith("Усилить плановый аудит")) return t("alertAction.audit");
  if (s.startsWith("Задокументировать лучшие практики")) return t("alertAction.share");
  return s;
}

/** Приоритет сигнала: CRITICAL/HIGH/… → critical/high/… */
export type Priority = "critical" | "high" | "medium" | "low";
export const PRIORITIES: Priority[] = ["critical", "high", "medium", "low"];

export function alertPriority(a: AuditAlert): Priority {
  const code = String(a.level_code || a.level || "").toLowerCase();
  return (PRIORITIES as string[]).includes(code) ? (code as Priority) : "low";
}

/* ------------------------------------------------------------------ */
/* Периоды эпизода: «феврале–марте 2025», «декабре 2025 – январе 2026» */
/* ------------------------------------------------------------------ */

const RU_LOC = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе",
  "сентябре", "октябре", "ноябре", "декабре"];

export type MonthRange = { from: string; to: string };

const pad = (n: number) => String(n).padStart(2, "0");

/** Разбор периода из /api/korgau/leading-indicator в диапазон месяцев "YYYY-MM". */
export function parseRuPeriod(s: string | undefined): MonthRange | null {
  if (!s) return null;
  const tokens = [...s.matchAll(/([а-яё]+)(?:\s+(\d{4}))?/gi)].map((m) => ({
    month: RU_LOC.indexOf(m[1].toLowerCase()) + 1,
    year: m[2] ? Number(m[2]) : undefined,
  }));
  const parts = tokens.filter((x) => x.month > 0);
  if (!parts.length) return null;
  const a = parts[0];
  const b = parts[parts.length - 1];
  const yb = b.year ?? a.year;
  const ya = a.year ?? yb;
  if (!ya || !yb) return null;
  return { from: `${ya}-${pad(a.month)}`, to: `${yb}-${pad(b.month)}` };
}

const KK_MONTHS = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым",
  "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];

/** Период для фразы: RU — как прислал бэкенд («феврале–марте 2025»), KK — «2025 ж. ақпан–наурыз айларында». */
export function periodPhrase(locale: Locale, raw: string, range: MonthRange | null): string {
  if (locale !== "kk" || !range) return raw;
  const [ya, ma] = range.from.split("-").map(Number);
  const [yb, mb] = range.to.split("-").map(Number);
  if (range.from === range.to) return `${ya} ж. ${KK_MONTHS[ma - 1]} айында`;
  if (ya === yb) return `${ya} ж. ${KK_MONTHS[ma - 1]}–${KK_MONTHS[mb - 1]} айларында`;
  return `${ya} ж. ${KK_MONTHS[ma - 1]} – ${yb} ж. ${KK_MONTHS[mb - 1]} айларында`;
}
