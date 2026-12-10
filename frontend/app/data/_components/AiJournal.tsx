"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { CircleAlert, RefreshCw, ShieldCheck } from "lucide-react";

import { DataTable, ErrorState, KpiRowSkeleton, KpiStat, SectionCard, kpiGridClass } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useApi, withQuery } from "@/lib/api";
import { useFormat, type Formatters } from "@/lib/format";
import { useT, type TFunction, type TKey } from "@/lib/i18n";

/* ------------------------------------------------------------------ */
/* Контракт: docs/NEW_IA.md §7.2                                       */
/* ------------------------------------------------------------------ */

type Endpoint = "chat" | "briefing" | "recommendations" | "investigate" | "classify";

export type AiJournalEntry = {
  ts: string;
  endpoint: Endpoint | string;
  backend: "api" | "cli" | string;
  model: string;
  model_reason?: string | null;
  lang: string;
  question: string | null;
  question_len: number;
  tools: string[];
  plan?: string[];
  steps: number;
  duration_ms: number;
  tokens_in: number | null;
  tokens_out: number | null;
  cost_usd: number | null;
  injection: boolean;
  injection_where: string[];
  error: string | null;
};

type JournalResponse = { items: AiJournalEntry[]; total: number };

type JournalStats = {
  days: number;
  since: string;
  calls: number;
  avg_duration_ms: number | null;
  cost_usd: number | null;
  calls_with_cost: number;
  errors: number;
  injections: number;
};

const DAYS = 7;
const LIMIT = 50;
const QUESTION_MAX = 90;

const ENDPOINT_KEY: Record<Endpoint, TKey> = {
  chat: "data.ai.where.chat",
  investigate: "data.ai.where.investigate",
  briefing: "data.ai.where.briefing",
  recommendations: "data.ai.where.recommendations",
  classify: "data.ai.where.classify",
};

/** Инструменты чата → человеческие названия. Неизвестные — «Другие данные». */
const TOOL_KEY: Record<string, TKey> = {
  summary: "data.ai.tool.summary",
  list_orgs: "data.ai.tool.list_orgs",
  get_org: "data.ai.tool.get_org",
  list_incidents: "data.ai.tool.list_incidents",
  list_remarks: "data.ai.tool.list_remarks",
  list_measures: "data.ai.tool.list_measures",
};

function whereLabel(endpoint: string, tc: TFunction): string {
  const key = ENDPOINT_KEY[endpoint as Endpoint];
  return key ? tc(key) : tc("data.ai.where.other");
}

function toolsLabel(tools: string[], tc: TFunction): string {
  const names: string[] = [];
  for (const tool of tools) {
    const key = TOOL_KEY[tool];
    const name = key ? tc(key) : tc("data.ai.tool.other");
    if (!names.includes(name)) names.push(name);
  }
  return names.join(", ");
}

/** Быстрая модель: выбрана роутером для простого вопроса или по имени (haiku и т. п.). */
function isFastModel(e: AiJournalEntry): boolean {
  const reason = (e.model_reason ?? "").toLowerCase();
  if (reason.includes("fallback")) return /haiku|flash|mini|fast/i.test(e.model);
  return reason.startsWith("простой вопрос") || /haiku|flash|mini|fast/i.test(e.model);
}

/** Где нашли подозрительный текст: «в вопросе», «в истории диалога», «в данных». */
function injectionWhere(where: string[], tc: TFunction): string {
  const parts: string[] = [];
  for (const w of where) {
    const key: TKey =
      w === "user"
        ? "data.ai.guard.where.user"
        : w === "history"
          ? "data.ai.guard.where.history"
          : w.startsWith("page:")
            ? "data.ai.guard.where.page"
            : "data.ai.guard.where.data";
    const text = tc(key);
    if (!parts.includes(text)) parts.push(text);
  }
  return parts.join(", ");
}

/** «0,4 с», «17,8 с», «1 мин 05 с». */
function durationLabel(ms: number | null | undefined, f: Formatters, tc: TFunction): string {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "—";
  const sec = ms / 1000;
  if (sec < 60) return tc("data.ai.duration.sec", { value: f.number(sec, { decimals: 1, minDecimals: 1 }) });
  const min = Math.floor(sec / 60);
  const rest = Math.round(sec - min * 60);
  return tc("data.ai.duration.min", { min: f.number(min), sec: f.number(rest) });
}

function costLabel(cost: number, f: Formatters): string {
  if (cost > 0 && cost < 0.01) return `< $${f.number(0.01, { decimals: 2, minDecimals: 2 })}`;
  return `$${f.number(cost, { decimals: 2, minDecimals: 2 })}`;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/* ------------------------------------------------------------------ */
/* Секция «Журнал ИИ» на странице «Данные предприятия»                 */
/* ------------------------------------------------------------------ */

export function AiJournal() {
  const t = useT("data");
  const tc = useT();
  const f = useFormat();

  const stats = useApi<JournalStats>(withQuery("/api/ai/journal/stats", { days: DAYS }), {
    refetchOnDatasetChange: false,
  });
  const journal = useApi<JournalResponse>(withQuery("/api/ai/journal", { limit: LIMIT }), {
    refetchOnDatasetChange: false,
  });

  const refresh = () => {
    stats.refetch();
    journal.refetch();
  };

  const columns = useMemo<ColumnDef<AiJournalEntry>[]>(
    () => [
      {
        accessorKey: "ts",
        header: t("ai.col.time"),
        cell: (c) => <span className="whitespace-nowrap tabular-nums">{f.dateTime(c.getValue<string>())}</span>,
      },
      {
        id: "where",
        accessorFn: (e) => whereLabel(e.endpoint, tc),
        header: t("ai.col.where"),
        cell: (c) => <span className="whitespace-nowrap">{c.getValue<string>()}</span>,
      },
      {
        id: "model",
        accessorFn: (e) => (isFastModel(e) ? t("ai.model.fast") : t("ai.model.smart")),
        header: t("ai.col.model"),
        cell: (c) => <span className="whitespace-nowrap text-muted-foreground">{c.getValue<string>()}</span>,
      },
      {
        id: "question",
        accessorFn: (e) => e.question ?? "",
        header: t("ai.col.question"),
        enableSorting: false,
        meta: { cellClassName: "min-w-48 max-w-80" },
        cell: (c) => {
          const q = c.getValue<string>();
          if (!q) return <span className="text-subtle-foreground">{t("ai.noQuestion")}</span>;
          return (
            <span className="line-clamp-2 leading-snug" title={q.length > QUESTION_MAX ? q : undefined}>
              {truncate(q, QUESTION_MAX)}
            </span>
          );
        },
      },
      {
        id: "data",
        accessorFn: (e) => toolsLabel(e.tools ?? [], tc),
        header: t("ai.col.data"),
        enableSorting: false,
        meta: { cellClassName: "min-w-36 max-w-56" },
        cell: (c) => {
          const v = c.getValue<string>();
          return v ? (
            <span className="leading-snug text-muted-foreground">{v}</span>
          ) : (
            <span className="text-subtle-foreground">—</span>
          );
        },
      },
      {
        accessorKey: "duration_ms",
        header: t("ai.col.duration"),
        meta: { align: "right" },
        cell: (c) => <span className="whitespace-nowrap tabular-nums">{durationLabel(c.getValue<number>(), f, tc)}</span>,
      },
      {
        id: "marks",
        header: t("ai.col.marks"),
        enableSorting: false,
        meta: { cellClassName: "w-40 min-w-36" },
        cell: (c) => <Marks entry={c.row.original} />,
      },
    ],
    [t, tc, f],
  );

  const s = stats.data;
  const hasCost = Boolean(s && s.cost_usd !== null && s.calls_with_cost > 0);
  const items = journal.data?.items ?? [];
  const total = journal.data?.total ?? 0;

  const callsHint = s
    ? [
        s.errors > 0 ? t("ai.stats.errors", { count: f.number(s.errors) }) : null,
        s.injections > 0 ? t("ai.stats.guarded", { count: f.number(s.injections) }) : null,
      ]
        .filter(Boolean)
        .join(" · ") || t("ai.stats.callsHint")
    : null;

  return (
    <section aria-labelledby="ai-journal-h" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <h2 id="ai-journal-h" className="text-[15px] font-semibold text-foreground">
            {t("ai.title")}
          </h2>
          <p className="max-w-3xl text-[13px] leading-snug text-muted-foreground">{t("ai.subtitle")}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={journal.loading || stats.loading}
          className="shrink-0"
        >
          <RefreshCw aria-hidden="true" />
          {tc("common.action.refresh")}
        </Button>
      </div>

      {stats.error && !s ? (
        <SectionCard>
          <ErrorState compact error={stats.error} onRetry={stats.refetch} />
        </SectionCard>
      ) : !s ? (
        <KpiRowSkeleton count={3} />
      ) : (
        <div className={kpiGridClass(3)}>
          <KpiStat label={t("ai.stats.calls", { days: DAYS })} value={s.calls} hint={callsHint} />
          <KpiStat
            label={t("ai.stats.avg")}
            value={s.calls > 0 ? durationLabel(s.avg_duration_ms, f, tc) : "—"}
            hint={t("ai.stats.avgHint")}
          />
          <KpiStat
            label={t("ai.stats.cost", { days: DAYS })}
            value={hasCost && s.cost_usd !== null ? costLabel(s.cost_usd, f) : "—"}
            hint={hasCost ? t("ai.stats.costHint") : t("ai.stats.costNone")}
          />
        </div>
      )}

      <SectionCard
        title={t("ai.table.title")}
        description={
          journal.data && total > items.length
            ? t("ai.table.shown", { shown: f.number(items.length), total: f.number(total) })
            : t("ai.table.description")
        }
        flush
      >
        {journal.error && !journal.data ? (
          <ErrorState compact error={journal.error} onRetry={journal.refetch} />
        ) : (
          <DataTable
            columns={columns}
            data={items}
            loading={journal.loading && !journal.data}
            pageSize={10}
            getRowId={(e, i) => `${e.ts}-${i}`}
            emptyMessage={t("ai.empty")}
          />
        )}
      </SectionCard>
    </section>
  );
}

/** Отметки строки: защита от подмены инструкций и ошибка. Технических слов на экране нет. */
function Marks({ entry }: { entry: AiJournalEntry }) {
  const t = useT("data");
  const tc = useT();
  if (!entry.injection && !entry.error) return <span className="text-subtle-foreground">—</span>;
  const where = injectionWhere(entry.injection_where ?? [], tc);
  return (
    <div className="flex flex-col items-start gap-1">
      {entry.injection ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              tabIndex={0}
              className="inline-flex items-start gap-1 rounded-lg border px-2 py-0.5 text-[11px] leading-snug font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ShieldCheck aria-hidden="true" className="mt-px size-3 shrink-0 text-brand" />
              {t("ai.guard.badge")}
              <span className="sr-only">. {t("ai.guard.hint", { where })}</span>
            </span>
          </TooltipTrigger>
          <TooltipContent>{t("ai.guard.hint", { where })}</TooltipContent>
        </Tooltip>
      ) : null}
      {entry.error ? (
        <span className="inline-flex items-start gap-1 rounded-lg border border-destructive/40 px-2 py-0.5 text-[11px] leading-snug font-medium text-destructive">
          <CircleAlert aria-hidden="true" className="mt-px size-3 shrink-0" />
          {t("ai.error")}
        </span>
      ) : null}
    </div>
  );
}
