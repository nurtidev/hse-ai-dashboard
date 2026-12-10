/**
 * Меры (docs/NEW_IA.md, 3.1): типы, загрузка и изменения.
 *
 *   const { data, loading, error, refetch, unavailable } = useMeasures({ org_id });
 *   await createMeasure({ title, org_id, source_kind: "signal", source_ref, source_label, owner, due });
 *   await updateMeasure(id, { status: "done", result });
 *   await deleteMeasure(id);
 *
 * После любого изменения рассылается событие MEASURES_CHANGED_EVENT — все useMeasures
 * (счётчик в сайдбаре, списки на страницах) перезапрашивают данные сами.
 */
"use client";

import { useEffect } from "react";

import { ApiError, apiFetch, apiPost, useApi, withQuery, type UseApiResult } from "@/lib/api";
import { isoDay } from "@/lib/dates";
import type { TKey } from "@/lib/i18n";

export type MeasureStatus = "new" | "in_progress" | "done";
export const MEASURE_STATUSES: readonly MeasureStatus[] = ["new", "in_progress", "done"] as const;

export type MeasureSourceKind = "signal" | "incident" | "ai" | "manual";

export type MeasureSource = {
  kind: MeasureSourceKind;
  /** id сигнала (`rule:org_id:category`), id происшествия и т. п. */
  ref: string | null;
  /** Подпись источника для карточки меры. */
  label: string;
};

export type Measure = {
  id: string;
  title: string;
  org_id: string | null;
  org_name: string | null;
  source: MeasureSource;
  /** Ответственный — должность или свой текст. */
  owner: string;
  /** "YYYY-MM-DD" */
  due: string;
  status: MeasureStatus;
  created_at: string;
  done_at: string | null;
  result: string | null;
  /** status != done и due < сегодня (считает бэкенд). */
  overdue: boolean;
  demo: boolean;
};

export type MeasureSummary = {
  open: number;
  overdue: number;
  new: number;
  in_progress: number;
  done: number;
  done_30d: number;
};

export type MeasuresResponse = { items: Measure[]; summary: MeasureSummary };

export type MeasureFilter = { org_id?: string | null; status?: MeasureStatus | null };

export type MeasureCreateInput = {
  title: string;
  org_id?: string | null;
  source_kind: MeasureSourceKind;
  source_ref?: string | null;
  source_label?: string | null;
  owner: string;
  due: string;
};

export type MeasureUpdateInput = {
  title?: string;
  owner?: string;
  due?: string;
  status?: MeasureStatus;
  result?: string | null;
};

/** Источник новой меры: передаётся в MeasureDialog / CreateMeasureButton пропсом, в форме не виден. */
export type MeasureSourceInput = { kind: MeasureSourceKind; ref?: string | null; label?: string | null };

/** Событие «меры изменились». */
export const MEASURES_CHANGED_EVENT = "hse-measures-changed";

export function notifyMeasuresChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(MEASURES_CHANGED_EVENT));
}

/** Подписка на изменения мер; возвращает отписку. */
export function onMeasuresChanged(callback: () => void): () => void {
  window.addEventListener(MEASURES_CHANGED_EVENT, callback);
  return () => window.removeEventListener(MEASURES_CHANGED_EVENT, callback);
}

const BASE = "/api/measures";

/**
 * Список мер и сводка. Перезапрашивается после create/update/delete и при смене набора данных.
 * filter = null — запрос не выполняется. unavailable — эндпоинта на сервере ещё нет (404).
 */
export function useMeasures(
  filter: MeasureFilter | null = {},
): UseApiResult<MeasuresResponse> & { unavailable: boolean } {
  const path = filter === null ? null : withQuery(BASE, { org_id: filter.org_id, status: filter.status });
  const result = useApi<MeasuresResponse>(path);
  const { refetch } = result;
  useEffect(() => onMeasuresChanged(refetch), [refetch]);
  return { ...result, unavailable: result.error?.status === 404 };
}

export async function createMeasure(input: MeasureCreateInput): Promise<Measure> {
  const m = await apiPost<Measure>(BASE, input);
  notifyMeasuresChanged();
  return m;
}

export async function updateMeasure(id: string, patch: MeasureUpdateInput): Promise<Measure> {
  const m = await apiFetch<Measure>(`${BASE}/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  notifyMeasuresChanged();
  return m;
}

export async function deleteMeasure(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`${BASE}/${encodeURIComponent(id)}`, { method: "DELETE" });
  notifyMeasuresChanged();
}

/** Эндпоинта мер на сервере ещё нет. */
export function isMeasuresUnavailable(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 404 || err.status === 405);
}

/** Срок через N дней от сегодня: "YYYY-MM-DD". */
export function dueInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.round(days));
  return isoDay(d);
}

/** Должности для выбора ответственного (подписи — measures.owner.*). */
export const OWNER_PRESET_KEYS = [
  "measures.owner.master",
  "measures.owner.engineer",
  "measures.owner.contractor",
  "measures.owner.shift",
] as const satisfies readonly TKey[];

/** Подпись статуса: t(measureStatusKey(m)) — просроченная открытая мера → «Просрочена». */
export function measureStatusKey(m: Pick<Measure, "status" | "overdue">): TKey {
  if (m.status !== "done" && m.overdue) return "measures.status.overdue";
  return `measures.status.${m.status}`;
}

/** Подпись вида источника: «Что требует внимания», «Происшествие», «Предложение ИИ», «Добавлена вручную». */
export function measureSourceKey(kind: MeasureSourceKind): TKey {
  return `measures.source.${kind}`;
}
