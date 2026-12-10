/**
 * Форматирование чисел и дат для ru-RU / kk-KZ.
 * Чистые функции принимают locale первым аргументом; в компонентах удобнее хук useFormat().
 * Названия месяцев — свои таблицы: не зависим от ICU браузера и сервера (нет расхождений при гидрации).
 */
import { useMemo } from "react";

import { useLocale } from "@/lib/i18n/provider";
import type { Locale } from "@/lib/i18n/types";

/**
 * Числа в обеих локалях форматируются по ru-RU: в Казахстане те же правила
 * (пробел между разрядами, запятая в дробях), а данных kk-KZ нет в части сборок
 * Chromium/Node — там Intl молча откатывается на en («87.5»).
 */
const INTL_LOCALE: Record<Locale, string> = { ru: "ru-RU", kk: "ru-RU" };

const MONTHS_SHORT: Record<Locale, string[]> = {
  ru: ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
  kk: ["қаң", "ақп", "нау", "сәу", "мам", "мау", "шіл", "там", "қыр", "қаз", "қар", "жел"],
};

const MONTHS_LONG: Record<Locale, string[]> = {
  ru: [
    "январь", "февраль", "март", "апрель", "май", "июнь",
    "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь",
  ],
  kk: [
    "қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым",
    "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан",
  ],
};

/** Родительный падеж для «10 декабря 2026». В казахском форма та же. */
const MONTHS_GENITIVE: Record<Locale, string[]> = {
  ru: [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
  ],
  kk: MONTHS_LONG.kk,
};

export type DateInput = string | number | Date;

/**
 * Разбор даты без сдвига часового пояса: "2026-12-10", "2026-12", "2026-12-10T08:00:00".
 * Возвращает null, если дату не распознать.
 */
export function parseDate(value: DateInput | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number") return new Date(value);
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value.trim());
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3]) : 1);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const pad = (n: number) => String(n).padStart(2, "0");

const numberFormatCache = new Map<string, Intl.NumberFormat>();
function nf(locale: Locale, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = numberFormatCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(INTL_LOCALE[locale], options);
    numberFormatCache.set(key, f);
  }
  return f;
}

const DASH = "—";

function isNum(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** 1234.5 → «1 234,5». */
export function formatNumber(
  locale: Locale,
  value: number | null | undefined,
  options: { decimals?: number; minDecimals?: number } = {},
): string {
  if (!isNum(value)) return DASH;
  const { decimals = 0, minDecimals = 0 } = options;
  return nf(locale, { maximumFractionDigits: decimals, minimumFractionDigits: minDecimals }).format(value);
}

/**
 * Проценты. По умолчанию value уже в процентах (12.3 → «12,3 %»);
 * fraction: true — доля (0.123 → «12,3 %»). signed: true — «+12 %».
 */
export function formatPercent(
  locale: Locale,
  value: number | null | undefined,
  options: { decimals?: number; fraction?: boolean; signed?: boolean } = {},
): string {
  if (!isNum(value)) return DASH;
  const { decimals = 0, fraction = false, signed = false } = options;
  const pct = fraction ? value * 100 : value;
  const body = nf(locale, { maximumFractionDigits: decimals }).format(Math.abs(pct));
  const sign = pct < 0 ? "−" : signed && pct > 0 ? "+" : "";
  return `${sign}${body} %`;
}

/** Тенге: «1 234 567 ₸»; compact: «1,2 млн ₸». */
export function formatMoney(
  locale: Locale,
  value: number | null | undefined,
  options: { compact?: boolean } = {},
): string {
  if (!isNum(value)) return DASH;
  if (options.compact) {
    const abs = Math.abs(value);
    const units: [number, Record<Locale, string>][] = [
      [1e9, { ru: "млрд", kk: "млрд" }],
      [1e6, { ru: "млн", kk: "млн" }],
      [1e3, { ru: "тыс.", kk: "мың" }],
    ];
    for (const [base, label] of units) {
      if (abs >= base) {
        const n = nf(locale, { maximumFractionDigits: abs / base < 10 ? 1 : 0 }).format(value / base);
        return `${n} ${label[locale]} ₸`;
      }
    }
  }
  return `${nf(locale, { maximumFractionDigits: 0 }).format(value)} ₸`;
}

/** «10.12.2026». */
export function formatDate(locale: Locale, value: DateInput | null | undefined): string {
  const d = parseDate(value);
  if (!d) return DASH;
  void locale;
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** ru: «10 декабря 2026», kk: «2026 ж. 10 желтоқсан». */
export function formatDateLong(locale: Locale, value: DateInput | null | undefined): string {
  const d = parseDate(value);
  if (!d) return DASH;
  const month = MONTHS_GENITIVE[locale][d.getMonth()];
  return locale === "kk"
    ? `${d.getFullYear()} ж. ${d.getDate()} ${month}`
    : `${d.getDate()} ${month} ${d.getFullYear()}`;
}

/** «10.12.2026, 14:05». */
export function formatDateTime(locale: Locale, value: DateInput | null | undefined): string {
  const d = parseDate(value);
  if (!d) return DASH;
  return `${formatDate(locale, d)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Месяц для осей и подписей. Принимает "2026-03", "2026-03-01", Date.
 * style: "short" → «мар 2026» / «нау 2026»; "long" → «март 2026» / «2026 ж. наурыз»;
 * "shortNoYear" → «мар» / «нау» (для плотных осей).
 */
export function formatMonth(
  locale: Locale,
  value: DateInput | null | undefined,
  style: "short" | "long" | "shortNoYear" = "short",
): string {
  const d = parseDate(value);
  if (!d) return DASH;
  const i = d.getMonth();
  if (style === "shortNoYear") return MONTHS_SHORT[locale][i];
  if (style === "long") {
    return locale === "kk"
      ? `${d.getFullYear()} ж. ${MONTHS_LONG.kk[i]}`
      : `${MONTHS_LONG.ru[i]} ${d.getFullYear()}`;
  }
  return `${MONTHS_SHORT[locale][i]} ${d.getFullYear()}`;
}

/**
 * Диапазон месяцев "YYYY-MM" для подписей периодов («февраль–март 2025»).
 * ru: «февраль 2025», «февраль–март 2025», «декабрь 2025 – январь 2026»;
 * kk: «2025 ж. ақпан», «2025 ж. ақпан–наурыз», «2025 ж. желтоқсан – 2026 ж. қаңтар».
 */
export function formatMonthRange(
  locale: Locale,
  from: DateInput | null | undefined,
  to: DateInput | null | undefined,
): string {
  const a = parseDate(from);
  const b = parseDate(to ?? from);
  if (!a || !b) return DASH;
  const name = (d: Date) => MONTHS_LONG[locale][d.getMonth()];
  const sameYear = a.getFullYear() === b.getFullYear();
  if (sameYear && a.getMonth() === b.getMonth()) return formatMonth(locale, a, "long");
  if (sameYear) {
    return locale === "kk"
      ? `${a.getFullYear()} ж. ${name(a)}–${name(b)}`
      : `${name(a)}–${name(b)} ${a.getFullYear()}`;
  }
  return `${formatMonth(locale, a, "long")} – ${formatMonth(locale, b, "long")}`;
}

/** Название месяца по номеру 1–12. */
export function monthName(locale: Locale, month1to12: number, style: "short" | "long" = "long"): string {
  const table = style === "short" ? MONTHS_SHORT : MONTHS_LONG;
  return table[locale][(month1to12 - 1 + 12) % 12] ?? DASH;
}

/** Хук: все форматтеры, привязанные к текущей локали. */
export function useFormat() {
  const { locale } = useLocale();
  return useMemo(
    () => ({
      locale,
      number: (v: number | null | undefined, o?: Parameters<typeof formatNumber>[2]) => formatNumber(locale, v, o),
      percent: (v: number | null | undefined, o?: Parameters<typeof formatPercent>[2]) => formatPercent(locale, v, o),
      money: (v: number | null | undefined, o?: Parameters<typeof formatMoney>[2]) => formatMoney(locale, v, o),
      date: (v: DateInput | null | undefined) => formatDate(locale, v),
      dateLong: (v: DateInput | null | undefined) => formatDateLong(locale, v),
      dateTime: (v: DateInput | null | undefined) => formatDateTime(locale, v),
      month: (v: DateInput | null | undefined, style?: Parameters<typeof formatMonth>[2]) =>
        formatMonth(locale, v, style),
      monthRange: (from: DateInput | null | undefined, to?: DateInput | null) => formatMonthRange(locale, from, to),
      monthName: (m: number, style?: "short" | "long") => monthName(locale, m, style),
    }),
    [locale],
  );
}

export type Formatters = ReturnType<typeof useFormat>;
