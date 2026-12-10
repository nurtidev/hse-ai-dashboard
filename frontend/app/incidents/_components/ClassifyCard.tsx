"use client";

import { useRef, useState, type ReactNode } from "react";
import { Sparkles, Tags, TextQuote } from "lucide-react";

import { EmptyState, ErrorState, RiskBadge, SectionCard } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api";
import { incidentTypeKey } from "@/lib/incident-types";
import { useLocale, useT } from "@/lib/i18n";
import { normalizeRisk, riskLabelKey } from "@/lib/risk";

/** POST /api/incidents/classify — поля фиксированы промптом в backend/routers/incidents.py. */
type ClassifyResult = {
  type: string;
  confidence: string;
  severity: string;
  clusters: string[];
  cause_category: string;
  recommendation: string;
};

const CONFIDENCE = { "высокая": "high", "средняя": "medium", "низкая": "low" } as const;
const CAUSE = {
  "нарушение процедур": "procedures",
  "неисправность оборудования": "equipment",
  "человеческий фактор": "human",
  "недостаточный надзор": "supervision",
  "условия среды": "environment",
  "иное": "other",
} as const;
const CLUSTER = {
  "Работа на высоте": "height",
  "СИЗ": "ppe",
  "LOTO/Изоляция энергии": "loto",
  "Транспорт": "transport",
  "Пожарная безопасность": "fire",
  "Химическая безопасность": "chemical",
  "Электробезопасность": "electrical",
  "Ручной труд": "manual",
  "Экология": "ecology",
  "Оборудование": "equipment",
} as const;

function lookup<V extends string>(map: Readonly<Record<string, V>>, v: string | undefined): V | undefined {
  if (!v) return undefined;
  const key = v.trim();
  return map[key] ?? map[key.toLowerCase()];
}

type State = { kind: "idle" } | { kind: "loading" } | { kind: "error"; error: unknown } | { kind: "done"; data: ClassifyResult };

export function ClassifyCard() {
  const t = useT("incidents");
  const tc = useT();
  const { locale } = useLocale();
  const [text, setText] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const reqId = useRef(0);

  const run = async () => {
    const body = text.trim();
    if (!body) return;
    const id = ++reqId.current;
    setState({ kind: "loading" });
    try {
      const data = await apiPost<ClassifyResult>("/api/incidents/classify", { text: body, lang: locale });
      if (id === reqId.current) setState({ kind: "done", data });
    } catch (error) {
      if (id === reqId.current) setState({ kind: "error", error });
    }
  };

  return (
    <SectionCard title={t("classify.title")} description={t("classify.description")}>
      <div className="grid gap-5 lg:grid-cols-2">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <label htmlFor="classify-text" className="text-xs font-medium text-muted-foreground">
            {t("classify.label")}
          </label>
          <Textarea
            id="classify-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("classify.placeholder")}
            rows={6}
            className="min-h-36 resize-y text-sm"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void run();
              }
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!text.trim() || state.kind === "loading"}>
              <Sparkles aria-hidden="true" />
              {t("classify.submit")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setText(t("classify.exampleText"))}>
              <TextQuote aria-hidden="true" />
              {t("classify.example")}
            </Button>
          </div>
        </form>

        <div className="min-h-56 rounded-lg border bg-muted/30" aria-live="polite" aria-busy={state.kind === "loading"}>
          {state.kind === "idle" ? (
            <EmptyState compact icon={Tags} title={t("classify.emptyTitle")} description={t("classify.emptyHint")} className="h-full" />
          ) : state.kind === "loading" ? (
            <div className="flex flex-col gap-4 p-4">
              <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <Sparkles aria-hidden="true" className="size-4 text-brand" />
                {t("classify.loading")}
              </div>
              <div className="grid grid-cols-2 gap-4">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} className="flex flex-col gap-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-4 w-36" />
                  </div>
                ))}
              </div>
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ) : state.kind === "error" ? (
            <ErrorState compact error={state.error} description={tc("common.error.ai")} onRetry={run} className="h-full" />
          ) : (
            <Result data={state.data} />
          )}
        </div>
      </div>
    </SectionCard>
  );
}

function Result({ data }: { data: ClassifyResult }) {
  const t = useT("incidents");
  const tc = useT();
  const severity = normalizeRisk(data.severity);
  const conf = lookup(CONFIDENCE, data.confidence);
  const cause = lookup(CAUSE, data.cause_category);

  return (
    <dl className="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2">
      <Field label={t("classify.field.type")}>
        <span className="font-semibold">{tc(`common.incidentType.${incidentTypeKey(data.type)}`)}</span>
      </Field>
      <Field label={t("classify.field.severity")}>
        <RiskBadge level={severity} size="md" label={tc(riskLabelKey(severity))} />
      </Field>
      <Field label={t("classify.field.cause")}>{cause ? t(`cause.${cause}`) : data.cause_category}</Field>
      <Field label={t("classify.field.confidence")}>{conf ? t(`confidence.${conf}`) : data.confidence}</Field>
      <Field label={t("classify.field.clusters")} className="sm:col-span-2">
        <div className="flex flex-wrap gap-1.5">
          {(data.clusters ?? []).map((c) => {
            const k = lookup(CLUSTER, c);
            return (
              <span key={c} className="inline-flex h-6 items-center rounded-full border bg-card px-2.5 text-xs">
                {k ? t(`cluster.${k}`) : c}
              </span>
            );
          })}
        </div>
      </Field>
      <Field label={t("classify.field.recommendation")} className="sm:col-span-2">
        <p className="leading-relaxed">{data.recommendation}</p>
      </Field>
    </dl>
  );
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm">{children}</dd>
    </div>
  );
}
