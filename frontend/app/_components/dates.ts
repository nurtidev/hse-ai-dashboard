"use client";

import { useDataSource } from "@/components/shell/DataSourceProvider";
import { parseDate } from "@/lib/format";

const pad = (n: number) => String(n).padStart(2, "0");

/** Date → "2026-12-10". */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Date → "2026-12". */
export function isoMonth(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** "2026-12" ± n месяцев → "2027-02". */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return isoMonth(d);
}

/** Окно [from, to] из `months` месяцев, заканчивающееся датой `end`; offset — сдвиг назад на столько же окон. */
export function windowDates(end: Date, months: number, offset = 0): { from: string; to: string } {
  const to = new Date(end.getFullYear(), end.getMonth() - months * offset, end.getDate());
  const from = new Date(to.getFullYear(), to.getMonth() - months, to.getDate() + 1);
  return { from: isoDay(from), to: isoDay(to) };
}

export type AsOf = {
  /** Последняя дата в данных (происшествия или аудиты). */
  date: Date;
  iso: string;
  /** Текущий месяц данных ("2026-12"), если он не завершён; иначе null. */
  incompleteMonth: string | null;
};

/**
 * Дата последней записи активного набора данных (max по происшествиям и аудитам)
 * из /api/data/status. undefined — статус ещё не загружен; null — в наборе нет данных
 * (или статус не получен: тогда страница работает без окна по датам).
 */
export function useAsOf(): AsOf | null | undefined {
  const { status, error } = useDataSource();
  if (!status) return error ? null : undefined;
  const set = status.dataset === "uploaded" ? status.uploaded : status.demo;
  const ends = [set.incidents?.period?.[1], set.audits?.period?.[1]]
    .map((v) => parseDate(v ?? null))
    .filter((d): d is Date => d !== null);
  if (!ends.length) return null;
  const date = new Date(Math.max(...ends.map((d) => d.getTime())));
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return {
    date,
    iso: isoDay(date),
    incompleteMonth: date.getDate() < lastDay ? isoMonth(date) : null,
  };
}
