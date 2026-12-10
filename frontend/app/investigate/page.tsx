"use client";

import { useState } from "react";

import { PageHeader } from "@/components/hse";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi, withQuery } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";

import { IncidentList } from "./_components/IncidentList";
import { InvestigationPanel } from "./_components/InvestigationPanel";
import type { IncidentItem, Investigation } from "./_components/types";
import { useCachedApi } from "./_components/useCachedApi";

export default function InvestigatePage() {
  const t = useT("investigate");
  const { locale } = useLocale();

  const list = useApi<{ incidents: IncidentItem[] }>("/api/incidents/for-investigation");
  const incidents = list.data?.incidents ?? [];

  // Пока пользователь ничего не выбрал — открыт первый в списке, чтобы экран не был пустым.
  const [picked, setPicked] = useState<string | null>(null);
  const selected = incidents.find((i) => i.id === picked) ?? incidents[0] ?? null;

  const detail = useCachedApi<Investigation>(
    selected
      ? withQuery(`/api/incidents/investigate/${encodeURIComponent(selected.id)}`, { lang: locale })
      : null,
  );

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <div className="grid items-start gap-3 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)]">
        <IncidentList
          incidents={incidents}
          loading={list.loading}
          error={list.error}
          onRetry={list.refetch}
          selectedId={selected?.id ?? null}
          onSelect={setPicked}
        />
        {selected ? (
          <InvestigationPanel
            key={selected.id}
            item={selected}
            data={detail.data}
            loading={detail.loading}
            error={detail.error}
            onRetry={detail.refetch}
          />
        ) : list.loading ? (
          <div aria-busy="true" className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 rounded-lg border bg-card px-5 py-5 shadow-xs">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-3.5 w-full" />
            </div>
            <div className="h-64 rounded-lg border bg-card shadow-xs" />
          </div>
        ) : null}
      </div>
    </>
  );
}
