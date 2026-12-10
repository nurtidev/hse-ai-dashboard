"use client";

import type { ReactNode } from "react";
import { Building2, CircleAlert, MapPin, RotateCw, Sparkles, TriangleAlert } from "lucide-react";

import {
  EmptyState,
  ErrorState,
  kpiGridClass,
  KpiStat,
  Markdown,
  SectionCard,
  StatusBadge,
  statusFromApi,
} from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { incidentTypeKey } from "@/lib/incident-types";
import { cn } from "@/lib/utils";

import type { IncidentItem, Investigation, InvestigationAnalysis, TimelineEvent } from "./types";

const WINDOW_DAYS = 90;

export function InvestigationPanel({
  item,
  data,
  loading,
  error,
  onRetry,
  analysis,
  analysisLoading,
  analysisError,
  onRetryAnalysis,
}: {
  /** Элемент списка — карточку происшествия показываем сразу. */
  item: IncidentItem;
  /** Разбор без ИИ (?ai=false): статистика и лента, приходит за доли секунды. */
  data: Investigation | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  /** Вывод ИИ — отдельный запрос, 10–40 секунд. */
  analysis: InvestigationAnalysis | undefined;
  analysisLoading: boolean;
  analysisError: unknown;
  onRetryAnalysis: () => void;
}) {
  const t = useT("investigate");
  const tc = useT();

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <IncidentCard item={item} full={data?.incident} />

      {error ? (
        <SectionCard>
          <ErrorState compact error={error} title={t("detail.errorTitle")} onRetry={onRetry} />
        </SectionCard>
      ) : loading || !data ? (
        <StatsSkeleton />
      ) : (
        <StatsRow data={data} />
      )}

      {analysisError ? (
        <AiSection>
          <ErrorState compact error={analysisError} description={tc("common.error.ai")} onRetry={onRetryAnalysis} />
        </AiSection>
      ) : analysisLoading || !analysis ? (
        <AiPending />
      ) : (
        <AiConclusion text={analysis.ai_analysis ?? ""} onRetry={onRetryAnalysis} />
      )}

      {error ? null : loading || !data ? <TimelineSkeleton /> : <Timeline data={data} />}
    </div>
  );
}

function IncidentCard({ item, full }: { item: IncidentItem; full?: Investigation["incident"] }) {
  const t = useT("investigate");
  const tc = useT();
  const f = useFormat();
  const description = full?.description || item.description_short;
  const cause = full?.cause && full.cause !== "nan" ? full.cause : "";

  return (
    <SectionCard>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
              <TriangleAlert aria-hidden="true" className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="text-xs text-muted-foreground tabular-nums">{f.dateLong(item.date)}</div>
              <h2 className="text-lg leading-snug font-semibold">
                {tc(`common.incidentType.${incidentTypeKey(item.type)}`)}
              </h2>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Building2 aria-hidden="true" className="size-3.5" />
            <span className="sr-only">{tc("common.word.organization")}: </span>
            {item.org_name}
          </span>
          {item.location ? (
            <span className="inline-flex items-center gap-1.5">
              <MapPin aria-hidden="true" className="size-3.5" />
              <span className="sr-only">{t("incident.location")}: </span>
              {item.location}
            </span>
          ) : null}
        </div>
        <p className="text-sm leading-relaxed">{description}</p>
        {cause ? (
          <p className="text-[13px] text-muted-foreground">
            <span className="font-medium text-foreground">{t("incident.cause")}:</span> {cause}
          </p>
        ) : null}
      </div>
    </SectionCard>
  );
}

function StatsSkeleton() {
  return (
    <div aria-busy="true" className={kpiGridClass(3)}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4 shadow-xs">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-3 w-36" />
        </div>
      ))}
    </div>
  );
}

function AiSection({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const t = useT("investigate");
  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles aria-hidden="true" className="size-4 text-brand" />
          {t("ai.title")}
        </span>
      }
      footer={footer}
    >
      {children}
    </SectionCard>
  );
}

function AiPending() {
  const t = useT("investigate");
  return (
    <AiSection>
      <div aria-busy="true" aria-live="polite" className="flex flex-col gap-3">
        <div>
          <div className="text-sm font-medium">{t("ai.pending")}</div>
          <div className="text-[13px] text-muted-foreground">{t("ai.pendingHint")}</div>
        </div>
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-11/12" />
        <Skeleton className="h-3.5 w-4/5" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
    </AiSection>
  );
}

function TimelineSkeleton() {
  const t = useT("investigate");
  return (
    <SectionCard title={t("timeline.title")} description={t("timeline.subtitle")}>
      <div aria-busy="true" className="flex flex-col gap-4">
        <Skeleton className="h-10 w-full" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-3 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-3.5 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

function StatsRow({ data }: { data: Investigation }) {
  const t = useT("investigate");
  const f = useFormat();
  const { violations_90d: total, unresolved, repeat_categories } = data.stats;
  const repeats = Object.entries(repeat_categories ?? {})
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className={kpiGridClass(3)}>
      <KpiStat label={t("stats.violations90d")} value={total} hint={t("stats.violationsHint")} />
      <KpiStat
        label={t("stats.unresolved")}
        value={unresolved}
        hint={total ? t("stats.unresolvedHint", { share: f.percent((unresolved / total) * 100) }) : undefined}
      />
      <KpiStat
        label={t("stats.repeat")}
        value={repeats.length}
        hint={
          repeats.length
            ? repeats.map(([name, n]) => `${name} ×${f.number(n)}`).join(", ")
            : t("stats.repeatNone")
        }
      />
    </div>
  );
}

function AiConclusion({ text, onRetry }: { text: string; onRetry: () => void }) {
  const t = useT("investigate");
  const tc = useT();
  const hasText = Boolean(text && text.trim());

  return (
    <AiSection footer={hasText ? t("ai.disclaimer") : undefined}>
      {hasText ? (
        <Markdown className="max-w-[80ch] text-[14px]">{text}</Markdown>
      ) : (
        <EmptyState
          compact
          icon={CircleAlert}
          title={t("ai.unavailable")}
          description={t("ai.unavailableHint")}
          action={
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCw aria-hidden="true" />
              {tc("common.action.retry")}
            </Button>
          }
        />
      )}
    </AiSection>
  );
}

function Timeline({ data }: { data: Investigation }) {
  const t = useT("investigate");
  const tc = useT();
  const f = useFormat();
  const violations = data.timeline.filter((e) => e.event_type === "violation");
  const incident = data.timeline.find((e) => e.event_type === "incident");

  return (
    <SectionCard title={t("timeline.title")} description={t("timeline.subtitle")}>
      {violations.length ? <DayScale events={violations} /> : null}

      {violations.length ? (
        <ol className="mt-5 flex flex-col">
          {violations.map((e, i) => (
            <TimelineRow key={`${e.date}-${i}`} event={e} />
          ))}
          {incident ? (
            <li className="relative flex gap-4">
              <span className="relative flex w-6 shrink-0 justify-center">
                <span className="relative z-10 mt-0.5 flex size-6 items-center justify-center rounded-full bg-foreground text-background">
                  <TriangleAlert aria-hidden="true" className="size-3.5" />
                </span>
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg border bg-muted/40 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground tabular-nums">
                  <span>{f.date(incident.date)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-foreground">{t("timeline.incidentDay")}</span>
                </div>
                <div className="text-sm font-semibold">
                  {tc(`common.incidentType.${incidentTypeKey(incident.category)}`)}
                </div>
                {incident.description ? (
                  <p className="text-[13px] leading-relaxed text-muted-foreground">{incident.description}</p>
                ) : null}
              </div>
            </li>
          ) : null}
        </ol>
      ) : (
        <EmptyState compact title={t("timeline.empty")} description="" />
      )}
    </SectionCard>
  );
}

/** Статус нарушения в ленте: из поля status, без него — по resolved. */
function eventStatus(e: TimelineEvent) {
  return e.status ? statusFromApi(e.status) : e.resolved ? "resolved" : "open";
}

function TimelineRow({ event }: { event: TimelineEvent }) {
  const t = useT("investigate");
  const f = useFormat();
  return (
    <li className="relative flex gap-4 pb-4">
      <span className="relative flex w-6 shrink-0 justify-center">
        <span aria-hidden="true" className="absolute top-3 -bottom-1 w-px bg-border" />
        <span
          aria-hidden="true"
          className={cn(
            "relative z-10 mt-1.5 size-2.5 rounded-full ring-4 ring-card",
            event.resolved ? "bg-status-resolved" : "bg-foreground",
          )}
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-xs text-muted-foreground tabular-nums">
            {f.date(event.date)} · {t("timeline.daysBefore", { count: event.days_before })}
          </span>
          <span className="ml-auto">
            <StatusBadge status={eventStatus(event)} />
          </span>
        </div>
        <div className="text-[13px] font-semibold">{event.category}</div>
        {event.description ? (
          <p className="text-[13px] leading-relaxed text-muted-foreground">{event.description}</p>
        ) : null}
      </div>
    </li>
  );
}

/** Шкала 90 дней до происшествия: каждая отметка — нарушение, справа — само происшествие. */
function DayScale({ events }: { events: TimelineEvent[] }) {
  const t = useT("investigate");
  const ticks = [90, 60, 30];
  const pos = (days: number) => `${(1 - Math.min(days, WINDOW_DAYS) / WINDOW_DAYS) * 100}%`;

  return (
    <div role="img" aria-label={t("timeline.scaleAria")} className="px-1">
      <div className="relative h-8">
        <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
        {ticks.map((d) => (
          <div key={d} className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-border" style={{ left: pos(d) }} />
        ))}
        {events.map((e, i) => (
          <span
            key={`${e.date}-${i}`}
            className={cn(
              "absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card",
              e.resolved ? "bg-status-resolved" : "bg-foreground",
            )}
            style={{ left: pos(e.days_before) }}
          />
        ))}
        <span className="absolute top-1/2 right-0 flex size-5 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-foreground text-background">
          <TriangleAlert aria-hidden="true" className="size-3" />
        </span>
      </div>
      <div className="relative mt-1 h-4 text-[11px] text-muted-foreground tabular-nums">
        {ticks.map((d) => (
          <span key={d} className={cn("absolute", d === 90 ? "left-0" : "-translate-x-1/2")} style={d === 90 ? undefined : { left: pos(d) }}>
            {t("timeline.tick", { days: d })}
          </span>
        ))}
        <span className="absolute right-0">{t("timeline.tickIncident")}</span>
      </div>
    </div>
  );
}
