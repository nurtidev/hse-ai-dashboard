"use client";

import { useId, useState } from "react";
import { ChevronDown, Database, RotateCw, Sparkles, Target, Users } from "lucide-react";

import {
  EmptyState,
  ErrorState,
  Markdown,
  PageHeader,
  PriorityLabel,
  SectionCard,
} from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import { normalizeRisk, riskRank } from "@/lib/risk";
import { cn } from "@/lib/utils";

type Recommendation = {
  priority: string;
  title: string;
  description: string;
  target: string;
  expected_effect: string;
};

type RecommendationsResponse = {
  recommendations: Recommendation[];
  context_summary: string;
  cached: boolean;
  /** Unix-время, секунды. */
  generated_at: number;
};

type Priority = "high" | "medium" | "low";

/** «Высокий» / «high» → high. Приоритет мер окрашиваем шкалой риска (critical сводим к high). */
function priorityOf(value: string): Priority | null {
  const r = normalizeRisk(value);
  if (r === "critical") return "high";
  return r;
}

export default function RecommendationsPage() {
  const t = useT("recommendations");
  const tc = useT();
  const { locale } = useLocale();

  // Принудительное обновление действует только для языка, на котором его запросили:
  // при смене RU/KK запрашиваем обычный путь — кэш на бэкенде свой для каждого языка.
  const [forced, setForced] = useState<{ locale: string; n: number } | null>(null);
  const force = forced?.locale === locale ? forced.n : 0;
  const path = withQuery("/api/recommendations/", {
    lang: locale,
    refresh: force ? true : undefined,
    nonce: force || undefined,
  });
  const { data, error, loading, refetch } = useApi<RecommendationsResponse>(path);

  const recs = [...(data?.recommendations ?? [])]
    .map((r, i) => ({ ...r, n: i + 1 }))
    .sort((a, b) => riskRank(priorityOf(a.priority)) - riskRank(priorityOf(b.priority)));

  return (
    <>
      <PageHeader
        eyebrow={data ? <GeneratedAt data={data} /> : undefined}
        title={t("title")}
        description={t("subtitle")}
        actions={
          <Button
            onClick={() => setForced((prev) => ({ locale, n: (prev?.locale === locale ? prev.n : 0) + 1 }))}
            disabled={loading}
          >
            <RotateCw aria-hidden="true" />
            {tc("common.action.refresh")}
          </Button>
        }
      />

      {loading ? (
        <PendingState />
      ) : error ? (
        <SectionCard>
          <ErrorState
            error={error}
            // Сервер недоступен — стандартный текст; ответил ошибкой — значит, не справился ИИ.
            description={error.status === 0 ? undefined : tc("common.error.ai")}
            onRetry={refetch}
          />
        </SectionCard>
      ) : !recs.length ? (
        <SectionCard>
          <EmptyState icon={Sparkles} title={t("empty")} description={t("emptyHint")} />
        </SectionCard>
      ) : data ? (
        <div className="grid items-start gap-3 lg:grid-cols-3">
          <ol className="flex flex-col gap-3 lg:col-span-2">
            {recs.map((r) => (
              <li key={r.n}>
                <RecommendationCard rec={r} n={r.n} />
              </li>
            ))}
          </ol>
          <div className="flex flex-col gap-3 lg:sticky lg:top-4">
            <SummaryCard recs={recs} />
            <ContextCard summary={data.context_summary} />
          </div>
        </div>
      ) : null}
    </>
  );
}

function GeneratedAt({ data }: { data: RecommendationsResponse }) {
  const t = useT("recommendations");
  const f = useFormat();
  if (!data.generated_at) return null;
  return (
    <span className="tabular-nums">
      {t("generatedAt", { time: f.dateTime(data.generated_at * 1000) })}
      {data.cached ? ` · ${t("cached")}` : null}
    </span>
  );
}

function PriorityBadge({ value }: { value: string }) {
  const t = useT("recommendations");
  const p = priorityOf(value);
  return p ? (
    <PriorityLabel priority={p} />
  ) : (
    <span className="text-xs text-muted-foreground">{t("priority.unknown")}</span>
  );
}

function RecommendationCard({ rec, n }: { rec: Recommendation; n: number }) {
  const t = useT("recommendations");
  return (
    <article className="flex flex-col gap-3 rounded-lg border bg-card px-5 py-4 text-card-foreground shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <PriorityBadge value={rec.priority} />
        <span className="text-xs text-subtle-foreground tabular-nums">{t("number", { n })}</span>
      </div>
      <h2 className="text-[15px] leading-snug font-semibold">{rec.title}</h2>
      {rec.description ? <p className="text-sm leading-relaxed text-foreground/90">{rec.description}</p> : null}
      {rec.target || rec.expected_effect ? (
        <dl className="mt-1 grid gap-x-6 gap-y-3 border-t border-border-subtle pt-3 sm:grid-cols-2">
          {rec.target ? (
            <div className="flex gap-2.5">
              <Users aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{t("target")}</dt>
                <dd className="text-[13px] leading-relaxed">{rec.target}</dd>
              </div>
            </div>
          ) : null}
          {rec.expected_effect ? (
            <div className="flex gap-2.5">
              <Target aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{t("effect")}</dt>
                <dd className="text-[13px] leading-relaxed">{rec.expected_effect}</dd>
              </div>
            </div>
          ) : null}
        </dl>
      ) : null}
    </article>
  );
}

function SummaryCard({ recs }: { recs: Recommendation[] }) {
  const t = useT("recommendations");
  const f = useFormat();
  const counts: Record<Priority, number> = { high: 0, medium: 0, low: 0 };
  for (const r of recs) {
    const p = priorityOf(r.priority);
    if (p) counts[p] += 1;
  }
  return (
    <SectionCard title={t("summary.title")} footer={t("disclaimer")}>
      <div className="flex flex-col gap-3">
        <div className="text-sm font-medium tabular-nums">
          {t("summary.total", { count: f.number(recs.length) })}
        </div>
        <ul className="flex flex-col gap-2">
          {(["high", "medium", "low"] as const).map((p) => (
            <li key={p} className="flex items-center justify-between gap-3">
              <PriorityLabel priority={p} />
              <span className="text-[13px] font-medium tabular-nums">{f.number(counts[p])}</span>
            </li>
          ))}
        </ul>
      </div>
    </SectionCard>
  );
}

function ContextCard({ summary }: { summary: string }) {
  const t = useT("recommendations");
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!summary) return null;
  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <Database aria-hidden="true" className="size-4 text-muted-foreground" />
          {t("context.title")}
        </span>
      }
      description={t("context.hint")}
    >
      <Button
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronDown aria-hidden="true" className={cn("transition-transform", open && "rotate-180")} />
        {open ? t("context.hide") : t("context.show")}
      </Button>
      {open ? (
        <div id={id} className="mt-3 rounded-lg border bg-muted/40 px-3 py-2.5">
          <Markdown className="text-[13px] [&_li]:leading-snug">{summary}</Markdown>
        </div>
      ) : null}
    </SectionCard>
  );
}

function PendingState() {
  const t = useT("recommendations");
  return (
    <div className="grid items-start gap-3 lg:grid-cols-3">
      <div className="flex flex-col gap-3 lg:col-span-2" aria-busy="true">
        <div
          aria-live="polite"
          className="flex items-start gap-3 rounded-lg border bg-card px-5 py-4 shadow-xs"
        >
          <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
          <div>
            <div className="text-sm font-medium">{t("pending")}</div>
            <div className="text-[13px] text-muted-foreground">{t("pendingHint")}</div>
          </div>
        </div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-lg border bg-card px-5 py-4 shadow-xs">
            <div className="flex justify-between">
              <Skeleton className="h-6 w-36 rounded-full" />
              <Skeleton className="h-3 w-6" />
            </div>
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-5/6" />
            <div className="grid gap-6 border-t border-border-subtle pt-3 sm:grid-cols-2">
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 rounded-lg border bg-card px-5 py-4 shadow-xs" aria-busy="true">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-7 w-16" />
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-full" />
      </div>
    </div>
  );
}
