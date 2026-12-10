"use client";

import { useState } from "react";
import { Check, RotateCw, Sparkles } from "lucide-react";

import { EmptyState, ErrorState, SectionCard, UrgencyBadge } from "@/components/hse";
import { CreateMeasureButton } from "@/components/measures";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import type { Measure } from "@/lib/measures";
import { urgencyOf, urgencyRank } from "@/lib/plain";
import { normalizeRisk } from "@/lib/risk";

import { titleKey } from "./helpers";

type Recommendation = {
  /** «Высокий» | «Средний» | «Низкий» (или high/medium/low). */
  priority: string;
  title: string;
  description: string;
  target: string;
  expected_effect: string;
  org_id?: string | null;
  org_name?: string | null;
};

type RecommendationsResponse = {
  recommendations: Recommendation[];
  context_summary: string;
  cached: boolean;
  /** Unix-время, секунды. */
  generated_at: number;
};

/** Приоритет предложения → срочность: высокий — «Сегодня», средний — «На этой неделе», низкий — «Держать на контроле». */
function urgencyOfRec(r: Recommendation) {
  return urgencyOf({ level_code: normalizeRisk(r.priority) });
}

export type AiProposalsProps = {
  /** Все меры (без фильтра) — чтобы отметить предложения, которые уже в мерах. */
  measures: Measure[];
  onOpenMeasure: (measure: Measure, opener: HTMLElement) => void;
};

/** «Предложения ИИ» из /api/recommendations/?lang= с кнопкой «Добавить в меры». */
export function AiProposals({ measures, onOpenMeasure }: AiProposalsProps) {
  const t = useT("measures");
  const tc = useT();
  const f = useFormat();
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

  const byTitle = new Map(measures.map((m) => [titleKey(m.title), m]));
  const recs = (data?.recommendations ?? [])
    .map((r, i) => ({ ...r, n: i, urgency: urgencyOfRec(r), measure: byTitle.get(titleKey(r.title)) ?? null }))
    .sort((a, b) => urgencyRank(a.urgency) - urgencyRank(b.urgency) || a.n - b.n);
  const inMeasures = recs.filter((r) => r.measure).length;

  const meta = data
    ? [
        data.generated_at ? t("page.ai.generatedAt", { time: f.dateTime(data.generated_at * 1000) }) : null,
        data.cached ? t("page.ai.cached") : null,
        inMeasures > 0 ? t("page.ai.inMeasures", { count: inMeasures }) : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <section id="ai-proposals" aria-labelledby="ai-proposals-title" className="scroll-mt-20">
      <SectionCard
        title={
          <span id="ai-proposals-title" className="inline-flex items-center gap-2">
            <Sparkles aria-hidden="true" className="size-4 text-brand" />
            {t("page.ai.title")}
          </span>
        }
        description={
          <>
            {t("page.ai.description")}
            {meta ? <span className="block tabular-nums">{meta}</span> : null}
          </>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => setForced((prev) => ({ locale, n: (prev?.locale === locale ? prev.n : 0) + 1 }))}
          >
            <RotateCw aria-hidden="true" />
            {tc("common.action.refresh")}
          </Button>
        }
        footer={recs.length ? t("page.ai.disclaimer") : undefined}
      >
        {loading ? (
          <Pending />
        ) : error ? (
          <ErrorState
            compact
            error={error}
            // Сервер недоступен — стандартный текст; ответил ошибкой — значит, не справился ИИ.
            description={error.status === 0 ? undefined : tc("common.error.ai")}
            onRetry={refetch}
          />
        ) : !recs.length ? (
          <EmptyState compact icon={Sparkles} title={t("page.ai.empty")} description={t("page.ai.emptyHint")} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {recs.map((r) => (
              <li key={r.n} className="flex">
                <article className="flex w-full flex-col gap-2 rounded-lg border p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <UrgencyBadge urgency={r.urgency} />
                    {r.org_name ? (
                      <span className="truncate text-xs text-muted-foreground">{r.org_name}</span>
                    ) : null}
                  </div>
                  <h3 className="text-sm leading-snug font-semibold">{r.title}</h3>
                  {r.description ? (
                    <p className="text-[13px] leading-relaxed text-foreground/90">{r.description}</p>
                  ) : null}
                  {r.target || r.expected_effect ? (
                    <dl className="flex flex-col gap-1.5 text-xs leading-relaxed">
                      {r.target ? (
                        <div>
                          <dt className="inline text-muted-foreground">{t("page.ai.target")}: </dt>
                          <dd className="inline">{r.target}</dd>
                        </div>
                      ) : null}
                      {r.expected_effect ? (
                        <div>
                          <dt className="inline text-muted-foreground">{t("page.ai.effect")}: </dt>
                          <dd className="inline">{r.expected_effect}</dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : null}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                    {r.measure ? (
                      <>
                        <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-brand-muted px-2.5 text-xs font-medium text-brand-strong">
                          <Check aria-hidden="true" className="size-3.5" />
                          {t("page.ai.already")}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => r.measure && onOpenMeasure(r.measure, e.currentTarget)}
                        >
                          {t("page.ai.openMeasure")}
                        </Button>
                      </>
                    ) : (
                      <CreateMeasureButton
                        source={{ kind: "ai", ref: null, label: r.target || r.title }}
                        defaults={{
                          title: r.title,
                          org_id: r.org_id ?? null,
                          org_name: r.org_name ?? null,
                          due_days: r.urgency === "today" ? 3 : r.urgency === "week" ? 7 : 30,
                        }}
                        label={t("page.ai.add")}
                      />
                    )}
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </section>
  );
}

function Pending() {
  const t = useT("measures");
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <div aria-live="polite" className="flex items-start gap-3 rounded-lg border px-4 py-3">
        <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
        <div>
          <div className="text-sm font-medium">{t("page.ai.pending")}</div>
          <div className="text-[13px] text-muted-foreground">{t("page.ai.pendingHint")}</div>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-2.5 rounded-lg border p-3.5">
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-5/6" />
            <Skeleton className="mt-1 h-7 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}
