"use client";

import { useCallback, useEffect, useState } from "react";

import { ApiError, DATASET_CHANGED_EVENT, apiFetch } from "@/lib/api";

/**
 * GET с кэшем в памяти вкладки. Вывод ИИ по происшествию занимает 10–40 секунд,
 * поэтому уже полученные ответы (и разбор без ИИ, и сам вывод) не запрашиваем повторно;
 * ответ, пришедший после переключения на другое происшествие, тоже попадает в кэш.
 * Кэш сбрасывается при смене набора данных.
 */
const cache = new Map<string, unknown>();
/** Запросы в полёте: возврат к происшествию до ответа не запускает второй разбор. */
const inflight = new Map<string, Promise<unknown>>();
/** Поколение кэша: ответ, начатый до смены набора данных, в кэш не попадает. */
let generation = 0;

function load(path: string): Promise<unknown> {
  let p = inflight.get(path);
  if (!p) {
    const gen = generation;
    p = apiFetch<unknown>(path).then(
      (data) => {
        if (gen === generation) cache.set(path, data);
        return data;
      },
    );
    p.finally(() => inflight.delete(path)).catch(() => undefined);
    inflight.set(path, p);
  }
  return p;
}

type Failure = { path: string; error: ApiError };

export function useCachedApi<T>(path: string | null) {
  const [, setVersion] = useState(0);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (path === null || cache.has(path)) return;
    let alive = true;
    load(path).then(
      () => {
        if (alive) setVersion((v) => v + 1);
      },
      (err: unknown) => {
        if (!alive) return;
        setFailure({ path, error: err instanceof ApiError ? err : new ApiError(0, String(err)) });
      },
    );
    return () => {
      alive = false;
    };
  }, [path, nonce]);

  useEffect(() => {
    const reset = () => {
      generation += 1;
      cache.clear();
      inflight.clear();
      setFailure(null);
      setNonce((n) => n + 1);
    };
    window.addEventListener(DATASET_CHANGED_EVENT, reset);
    return () => window.removeEventListener(DATASET_CHANGED_EVENT, reset);
  }, []);

  /** Повторить запрос, игнорируя кэш (например, если ИИ не ответил). */
  const refetch = useCallback(() => {
    if (path) cache.delete(path);
    setFailure(null);
    setNonce((n) => n + 1);
  }, [path]);

  const data = path !== null ? (cache.get(path) as T | undefined) : undefined;
  const error = failure && failure.path === path ? failure.error : undefined;
  return {
    data,
    error: data === undefined ? error : undefined,
    loading: path !== null && data === undefined && !error,
    refetch,
  };
}
