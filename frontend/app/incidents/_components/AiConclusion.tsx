"use client";

import type { ReactNode } from "react";
import { CircleAlert, RotateCw, Sparkles } from "lucide-react";

import { EmptyState, ErrorState, Markdown, SectionCard } from "@/components/hse";
import { CreateMeasureButton } from "@/components/measures";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/lib/i18n";
import type { MeasureSourceInput } from "@/lib/measures";

type Point = { title: string; body: string };

/**
 * Вывод ИИ приходит Markdown-списком из трёх пунктов «- **Сигналы:** …», «- **Что упустили:** …»,
 * «- **Что сделать:** …» (на KK — свои заголовки). Заголовки берём как пришли. Если формат другой
 * (например, «замечаний не было»), показываем текст целиком.
 */
export function parsePoints(text: string): Point[] | null {
  const points: Point[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(?:[-*•]|\d+[.)])\s+\*\*(.+?)\*\*\s*:?\s*(.*)$/.exec(line);
    if (m) {
      points.push({ title: m[1].replace(/[:：]\s*$/, "").trim(), body: m[2].trim() });
    } else if (points.length) {
      points[points.length - 1].body += `\n${line}`;
    } else {
      return null;
    }
  }
  return points.length >= 2 ? points : null;
}

/** Markdown → простой текст для названия меры. */
function plainText(md: string): string {
  return md
    .replace(/\*\*|__|`/g, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function AiCard({ children }: { children: ReactNode }) {
  const t = useT("incidents");
  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles aria-hidden="true" className="size-4 text-brand" />
          {t("ai.title")}
        </span>
      }
      description={t("ai.subtitle")}
    >
      {children}
    </SectionCard>
  );
}

export function AiConclusion({
  text,
  loading,
  error,
  onRetry,
  source,
  orgId,
  orgName,
}: {
  text: string | null | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  source: MeasureSourceInput;
  orgId?: string | null;
  orgName?: string | null;
}) {
  const t = useT("incidents");
  const tc = useT();

  if (error) {
    return (
      <AiCard>
        <ErrorState compact error={error} description={tc("common.error.ai")} onRetry={onRetry} />
      </AiCard>
    );
  }

  if (loading || text === undefined) {
    return (
      <AiCard>
        <div aria-busy="true" aria-live="polite" className="flex flex-col gap-3">
          <div>
            <div className="text-sm font-medium">{t("ai.pending")}</div>
            <div className="text-[13px] text-muted-foreground">{t("ai.pendingHint")}</div>
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-2 border-t border-border-subtle pt-3 sm:flex-row sm:gap-4">
              <Skeleton className="h-4 w-28 shrink-0" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      </AiCard>
    );
  }

  const body = (text ?? "").trim();
  if (!body) {
    return (
      <AiCard>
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
      </AiCard>
    );
  }

  const points = parsePoints(body);
  if (!points) {
    return (
      <AiCard>
        <Markdown className="max-w-[80ch] text-[14px]">{body}</Markdown>
      </AiCard>
    );
  }

  const last = points.length - 1;
  return (
    <AiCard>
      <dl className="flex flex-col">
        {points.map((p, i) => (
          <div
            key={`${p.title}-${i}`}
            className="flex flex-col gap-1.5 border-t border-border-subtle py-3 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:gap-4"
          >
            <dt className="text-[13px] font-semibold sm:w-36 sm:shrink-0">{p.title}</dt>
            <dd className="flex min-w-0 flex-1 flex-col items-start gap-2">
              <Markdown className="max-w-[72ch] text-[14px]">{p.body}</Markdown>
              {i === last && points.length === 3 ? (
                <CreateMeasureButton
                  source={source}
                  defaults={{ title: plainText(p.body).slice(0, 200), org_id: orgId ?? null, org_name: orgName ?? null }}
                  label={t("ai.addMeasure")}
                />
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </AiCard>
  );
}
