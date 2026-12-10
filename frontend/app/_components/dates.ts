"use client";

import { useDataSource } from "@/components/shell/DataSourceProvider";
import { isoDay, isoMonth } from "@/lib/dates";
import { parseDate } from "@/lib/format";

export { isoDay, isoMonth, shiftMonth, windowDates } from "@/lib/dates";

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
