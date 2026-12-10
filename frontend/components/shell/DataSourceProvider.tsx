"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";

import { PROFILE_CHANGED_EVENT, useApi, type ApiError } from "@/lib/api";

/** Ответ /api/data/status (поля, которые использует интерфейс). */
export type DataStatus = {
  dataset: "demo" | "uploaded";
  label: string;
  profile: { company_name: string; industry: string };
  uploaded: { incidents: DatasetInfo | null; audits: DatasetInfo | null };
  demo: { incidents: DatasetInfo | null; audits: DatasetInfo | null };
};

export type DatasetInfo = { rows: number; period?: [string, string]; organizations?: number };

type DataSourceValue = {
  status: DataStatus | undefined;
  loading: boolean;
  error: ApiError | undefined;
  /** true — демо-набор (или статус ещё не загружен). */
  isDemo: boolean;
  /** Строк происшествий в активном наборе. */
  incidentRows: number | undefined;
  companyName: string;
  industry: string;
  refetch: () => void;
};

const DataSourceContext = createContext<DataSourceValue | null>(null);

/**
 * Источник данных и профиль предприятия из /api/data/status.
 * Обновляется по событиям hse-dataset-changed (через useApi) и hse-profile-changed.
 */
export function DataSourceProvider({ children }: { children: ReactNode }) {
  const { data, loading, error, refetch } = useApi<DataStatus>("/api/data/status");

  useEffect(() => {
    window.addEventListener(PROFILE_CHANGED_EVENT, refetch);
    return () => window.removeEventListener(PROFILE_CHANGED_EVENT, refetch);
  }, [refetch]);

  const isDemo = data?.dataset !== "uploaded";
  const value: DataSourceValue = {
    status: data,
    loading,
    error,
    isDemo,
    incidentRows: isDemo ? data?.demo.incidents?.rows : data?.uploaded.incidents?.rows,
    companyName: data?.profile.company_name ?? "",
    industry: data?.profile.industry ?? "",
    refetch,
  };

  return <DataSourceContext.Provider value={value}>{children}</DataSourceContext.Provider>;
}

export function useDataSource(): DataSourceValue {
  const ctx = useContext(DataSourceContext);
  if (!ctx) throw new Error("useDataSource: нет DataSourceProvider выше по дереву");
  return ctx;
}

/** Название предприятия из профиля; обновляется при сохранении профиля. */
export function useCompany(): string {
  return useDataSource().companyName;
}
