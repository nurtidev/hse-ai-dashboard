"use client";

/**
 * Клиент к бэкенду (FastAPI). Базовый URL — NEXT_PUBLIC_API_URL.
 *   const { data, error, loading, refetch } = useApi<KpiResponse>("/api/kpi/");
 *   const res = await apiPost<ChatResponse>("/api/chat/", { message, lang: locale });
 */
import { useCallback, useEffect, useState } from "react";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

/** Событие смены набора данных (демо ↔ предприятие). useApi перезапрашивает данные сам. */
export const DATASET_CHANGED_EVENT = "hse-dataset-changed";
/** Событие сохранения профиля предприятия. */
export const PROFILE_CHANGED_EVENT = "hse-profile-changed";

export class ApiError extends Error {
  /** HTTP-статус; 0 — сеть недоступна. */
  readonly status: number;
  /** detail из ответа FastAPI, если есть. */
  readonly detail?: string;

  constructor(status: number, message: string, detail?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

/** Полный URL: apiUrl("/api/report/pdf") — для ссылок на скачивание. */
export function apiUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Добавить query-параметры: withQuery("/api/x", { lang: "kk", refresh: true }). */
export function withQuery(
  path: string,
  params: Record<string, string | number | boolean | null | undefined>,
): string {
  const entries = Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (!entries.length) return path;
  const qs = new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
  return `${path}${path.includes("?") ? "&" : "?"}${qs}`;
}

async function parseError(res: Response): Promise<ApiError> {
  let detail: string | undefined;
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") detail = body.detail;
  } catch {
    /* тело не JSON */
  }
  return new ApiError(res.status, `HTTP ${res.status}`, detail);
}

/** fetch + JSON + ApiError. */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "Network error");
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** POST JSON (или FormData — тогда без Content-Type). */
export function apiPost<T>(path: string, body?: unknown, init?: RequestInit): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  return apiFetch<T>(path, {
    method: "POST",
    ...init,
    headers: isForm ? init?.headers : { "Content-Type": "application/json", ...init?.headers },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
}

export type UseApiOptions = {
  /** Перезапрашивать при смене набора данных (по умолчанию да). */
  refetchOnDatasetChange?: boolean;
};

export type UseApiResult<T> = {
  data: T | undefined;
  error: ApiError | undefined;
  /** Первая загрузка: данных ещё нет — показывайте скелетон. */
  loading: boolean;
  /** Повторная загрузка поверх уже показанных данных. */
  refreshing: boolean;
  refetch: () => void;
};

type State<T> = { key: string | null; path: string | null; data?: T; error?: ApiError };

/**
 * GET-запрос с состояниями. path = null — запрос не выполняется (ждём параметров).
 * При смене path старые данные не показываются; при refetch того же path — показываются до ответа.
 */
export function useApi<T>(path: string | null, options: UseApiOptions = {}): UseApiResult<T> {
  const { refetchOnDatasetChange = true } = options;
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<State<T>>({ key: null, path: null });

  const key = path === null ? null : `${path}#${nonce}`;

  useEffect(() => {
    if (key === null || path === null) return;
    const ctrl = new AbortController();
    apiFetch<T>(path, { signal: ctrl.signal }).then(
      (data) => setState({ key, path, data }),
      (err: unknown) => {
        if (ctrl.signal.aborted) return;
        const error = err instanceof ApiError ? err : new ApiError(0, String(err));
        setState((prev) => ({ key, path, data: prev.path === path ? prev.data : undefined, error }));
      },
    );
    return () => ctrl.abort();
  }, [key, path]);

  useEffect(() => {
    if (!refetchOnDatasetChange) return;
    const bump = () => setNonce((n) => n + 1);
    window.addEventListener(DATASET_CHANGED_EVENT, bump);
    return () => window.removeEventListener(DATASET_CHANGED_EVENT, bump);
  }, [refetchOnDatasetChange]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);

  const samePath = state.path === path;
  const settled = state.key === key;
  const data = samePath ? state.data : undefined;
  const error = settled ? state.error : undefined;
  const pending = key !== null && !settled;

  return {
    data,
    error,
    loading: pending && data === undefined,
    refreshing: pending && data !== undefined,
    refetch,
  };
}
