"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { AskAIButton } from "@/components/ai";
import { EmptyState, ErrorState, LevelBadge, SectionCard } from "@/components/hse";
import { CreateMeasureButton } from "@/components/measures";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import type { MeasureSourceInput } from "@/lib/measures";

import { AiConclusion } from "./AiConclusion";
import { BeforeIncident, BeforeSkeleton, BeforeUnavailable, RemarksList } from "./BeforeIncident";
import { IncidentStatusBadge, TypeName, useTypeLabel } from "./labels";
import { SimilarCases } from "./SimilarCases";
import { clean, type IncidentListItem, type IncidentListResponse, type Investigation, type InvestigationAnalysis } from "./types";
import { useCachedApi } from "./useCachedApi";

export type OrgLevel = { level: string; risk_index: number };

type Story = {
  id: string;
  date: string;
  time: string;
  type: string;
  org_id: string | null;
  org_name: string;
  location: string;
  description: string;
  cause: string;
  status: string;
};

/**
 * История выбранного происшествия: что случилось, замечания организации за 90 дней до него,
 * вывод ИИ (отдельный медленный запрос со скелетоном), похожие случаи, «Создать меру».
 * Разбор без ИИ и вывод ИИ кэшируются в памяти вкладки: повторный выбор не ждёт модель снова.
 */
export function IncidentStory({
  id,
  hint,
  orgLevels,
  onSelect,
}: {
  id: string;
  /** Строка ленты, если происшествие уже загружено: карточка показывается сразу. */
  hint?: IncidentListItem;
  orgLevels: Map<string, OrgLevel>;
  onSelect: (item: IncidentListItem) => void;
}) {
  const t = useT("incidents");
  const f = useFormat();
  const { locale } = useLocale();
  const typeLabel = useTypeLabel();

  const base = `/api/incidents/investigate/${encodeURIComponent(id)}`;
  const detail = useCachedApi<Investigation>(withQuery(base, { lang: locale, ai: 0 }));
  const analysis = useCachedApi<InvestigationAnalysis>(withQuery(`${base}/analysis`, { lang: locale }));

  // Пришли по ссылке ?id=, а в ленте его нет: время, статус и организацию берём из списка за тот же день.
  const day = !hint && detail.data ? detail.data.incident.date : null;
  const dayList = useApi<IncidentListResponse>(
    day ? withQuery("/api/incidents/list", { date_from: day, date_to: day, limit: 100 }) : null,
  );
  const row = hint ?? dayList.data?.items.find((i) => i.id === id);

  const inc = detail.data?.incident;
  const missing = detail.error?.status === 404;

  if (!row && !inc) {
    if (missing) {
      return (
        <SectionCard>
          <EmptyState compact title={t("story.notFound")} description={t("story.notFoundHint")} />
        </SectionCard>
      );
    }
    if (detail.error) {
      return (
        <SectionCard>
          <ErrorState compact error={detail.error} title={t("story.errorTitle")} onRetry={detail.refetch} />
        </SectionCard>
      );
    }
    return <StorySkeleton />;
  }

  const story: Story = {
    id,
    date: row?.date ?? inc!.date,
    time: clean(row?.time),
    type: row?.type ?? inc!.type,
    org_id: row?.org_id ?? null,
    org_name: row?.org_name ?? inc!.org_name,
    location: clean(row?.location ?? inc?.location),
    description: clean(inc?.description ?? row?.description),
    cause: clean(inc?.cause ?? row?.cause),
    status: clean(row?.status),
  };

  const source: MeasureSourceInput = {
    kind: "incident",
    ref: id,
    label: [typeLabel(story.type), f.date(story.date), story.location].filter(Boolean).join(", "),
  };
  const level = story.org_id ? orgLevels.get(story.org_id) : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <SectionCard ariaLabel={t("story.eyebrow")}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{t("story.eyebrow")}</span>
                {story.status ? <IncidentStatusBadge value={story.status} /> : null}
              </div>
              <h2 className="text-lg leading-snug font-semibold">
                <TypeName type={story.type} />
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <AskAIButton question={t("story.ask")} variant="outline" />
              <CreateMeasureButton
                source={source}
                variant="default"
                defaults={{ org_id: story.org_id, org_name: story.org_name }}
              />
            </div>
          </div>

          {story.description ? <p className="max-w-[75ch] text-sm leading-relaxed">{story.description}</p> : null}

          <dl className="grid gap-x-6 gap-y-3 border-t border-border-subtle pt-3 text-[13px] sm:grid-cols-2">
            <Field label={t("story.org")}>
              <span className="inline-flex flex-wrap items-center gap-2">
                {story.org_id ? (
                  <Link
                    href={`/orgs/${encodeURIComponent(story.org_id)}`}
                    aria-label={t("story.orgLink", { org: story.org_name })}
                    className="inline-flex items-center gap-0.5 font-medium text-brand hover:text-brand-strong hover:underline"
                  >
                    {story.org_name}
                    <ChevronRight aria-hidden="true" className="size-3.5" />
                  </Link>
                ) : (
                  <span className="font-medium">{story.org_name}</span>
                )}
                {level ? <LevelBadge level={level.level} value={level.risk_index} variant="dot" /> : null}
              </span>
            </Field>
            {story.location ? <Field label={t("story.location")}>{story.location}</Field> : null}
            <Field label={t("story.when")}>
              <span className="tabular-nums">
                {f.dateLong(story.date)}
                {story.time ? `, ${story.time}` : ""}
              </span>
            </Field>
            {story.cause ? <Field label={t("story.cause")}>{story.cause}</Field> : null}
          </dl>
        </div>
      </SectionCard>

      {missing ? (
        <BeforeUnavailable />
      ) : detail.error ? (
        <SectionCard title={t("before.title")}>
          <ErrorState compact error={detail.error} onRetry={detail.refetch} />
        </SectionCard>
      ) : detail.data ? (
        <BeforeIncident data={detail.data} />
      ) : (
        <BeforeSkeleton />
      )}

      {missing ? null : (
        <AiConclusion
          text={analysis.data?.ai_analysis}
          loading={analysis.loading}
          error={analysis.error}
          onRetry={analysis.refetch}
          source={source}
          orgId={story.org_id}
          orgName={story.org_name}
        />
      )}

      {detail.data ? <RemarksList data={detail.data} time={story.time} status={story.status} /> : null}

      <SimilarCases
        incident={{ id, date: story.date, type: story.type, org_id: story.org_id, location: story.location }}
        onSelect={onSelect}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function StorySkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-lg border bg-card px-5 py-5 shadow-xs">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-4 w-full" />
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-36" />
            </div>
          ))}
        </div>
      </div>
      <div className="h-48 rounded-lg border bg-card shadow-xs" />
    </div>
  );
}

export function StoryEmpty() {
  const t = useT("incidents");
  return (
    <SectionCard>
      <EmptyState compact title={t("story.empty")} description={t("story.emptyHint")} />
    </SectionCard>
  );
}
