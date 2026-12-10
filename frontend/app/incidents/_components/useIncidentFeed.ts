"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, DATASET_CHANGED_EVENT, apiFetch, withQuery } from "@/lib/api";

import type { IncidentListItem, IncidentListResponse } from "./types";

export type FeedFilters = {
  q: string;
  org_id: string | null;
  incident_type: string | null;
  serious_only: boolean;
};

export const FEED_PAGE = 30;

type FeedState = {
  key: string;
  items: IncidentListItem[];
  total: number;
  error?: ApiError;
};

const toError = (err: unknown) => (err instanceof ApiError ? err : new ApiError(0, String(err)));

/**
 * Лента /api/incidents/list с подгрузкой «Показать ещё» (offset). При смене фильтров
 * прежняя лента остаётся на экране (refreshing), пока не придёт новая; при смене набора данных — перезапрос.
 */
export function useIncidentFeed(filters: FeedFilters) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<FeedState | null>(null);
  const [more, setMore] = useState<{ key: string; loading: boolean; error?: ApiError } | null>(null);

  const base = withQuery("/api/incidents/list", {
    q: filters.q.trim() || null,
    org_id: filters.org_id,
    incident_type: filters.incident_type,
    serious_only: filters.serious_only || null,
    limit: FEED_PAGE,
  });
  const key = `${base}#${nonce}`;
  const keyRef = useRef(key);
  useEffect(() => {
    keyRef.current = key;
  }, [key]);

  useEffect(() => {
    const ctrl = new AbortController();
    apiFetch<IncidentListResponse>(base, { signal: ctrl.signal }).then(
      (data) => setState({ key, items: data.items, total: data.total }),
      (err: unknown) => {
        if (ctrl.signal.aborted) return;
        setState({ key, items: [], total: 0, error: toError(err) });
      },
    );
    return () => ctrl.abort();
  }, [base, key]);

  useEffect(() => {
    const bump = () => setNonce((n) => n + 1);
    window.addEventListener(DATASET_CHANGED_EVENT, bump);
    return () => window.removeEventListener(DATASET_CHANGED_EVENT, bump);
  }, []);

  const settled = state?.key === key;
  const items = state?.items ?? [];
  const moreLoading = more?.key === key && more.loading;

  const loadMore = useCallback(() => {
    if (!state || state.key !== key || moreLoading) return;
    const offset = state.items.length;
    setMore({ key, loading: true });
    apiFetch<IncidentListResponse>(`${base}&offset=${offset}`).then(
      (data) => {
        if (keyRef.current !== key) return;
        setState((prev) =>
          prev && prev.key === key
            ? { ...prev, items: [...prev.items, ...data.items.filter((i) => !prev.items.some((p) => p.id === i.id))], total: data.total }
            : prev,
        );
        setMore(null);
      },
      (err: unknown) => {
        if (keyRef.current === key) setMore({ key, loading: false, error: toError(err) });
      },
    );
  }, [base, key, state, moreLoading]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);

  return {
    items,
    total: state?.total ?? 0,
    /** Первая загрузка: показываем скелетон. */
    loading: state === null,
    /** Новые фильтры: старая лента ещё на экране. */
    refreshing: state !== null && !settled,
    error: settled ? state?.error : undefined,
    hasMore: settled && !state?.error && items.length < (state?.total ?? 0),
    moreLoading,
    moreError: more?.key === key ? more.error : undefined,
    loadMore,
    refetch,
  };
}
