"use client";

import Link from "next/link";
import { CircleCheck, TrendingDown } from "lucide-react";

import { AskAIButton } from "@/components/ai";
import { EmptyState, UrgencyBadge } from "@/components/hse";
import { CreateMeasureButton } from "@/components/measures";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { usePlain, URGENCIES, urgencyRank } from "@/lib/plain";

import { DUE_DAYS, type Summary } from "./summary";

/** Заголовок меры из предложения: без точки в конце. */
const asTitle = (s: string | null | undefined) => (s ?? "").trim().replace(/\.$/, "");
const lowerFirst = (s: string) => (s ? s[0].toLocaleLowerCase() + s.slice(1) : s);

/** «Что сделать сегодня»: дела по срочности с «Создать меру» / «Мера назначена», внизу — хорошие новости. */
export function TodoCard({ data }: { data: Summary }) {
  const t = useT("overview");
  const tc = useT();
  const p = usePlain();

  const items = [...data.todo].sort((a, b) => urgencyRank(a.urgency) - urgencyRank(b.urgency));
  const parts = URGENCIES.map((u) => ({ u, n: items.filter((x) => x.urgency === u).length }))
    .filter((x) => x.n > 0)
    .map((x) => t(`todo.part.${x.u}`, { count: x.n }))
    .join(", ");

  return (
    <section aria-labelledby="todo-h" className="flex min-w-0 flex-col rounded-lg border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-4 pb-3">
        <div className="min-w-0">
          <h2 id="todo-h" className="text-lg leading-snug font-semibold tracking-tight">
            {t("todo.title")}
          </h2>
          {items.length ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{t("todo.count", { count: items.length, parts })}</p>
          ) : null}
        </div>
        {items.length ? <AskAIButton question={tc("ai.suggest.summary.1")} className="print:hidden" /> : null}
      </div>

      {items.length === 0 ? (
        <div className="border-t">
          <EmptyState compact icon={CircleCheck} title={t("todo.empty.title")} description={t("todo.empty.description")} />
        </div>
      ) : (
        <ul>
          {items.map((todo) => {
            const sentence = p.signalSentence(todo);
            const action = todo.recommended_action?.trim();
            return (
              <li key={todo.id} className="flex flex-col gap-3 border-t px-5 py-3.5 sm:flex-row sm:items-start sm:gap-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <UrgencyBadge urgency={todo.urgency} />
                    {todo.org_name ? (
                      <span className="text-xs font-semibold text-muted-foreground">{todo.org_name}</span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm leading-snug font-medium text-foreground">{sentence}</p>
                  {action ? (
                    <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{t("todo.action", { action })}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 sm:w-40 sm:flex-col print:hidden">
                  {todo.measure_id ? (
                    <Button asChild variant="outline" size="sm" className="sm:w-full">
                      <Link href="/measures">
                        <CircleCheck aria-hidden="true" />
                        {t("todo.assigned")}
                      </Link>
                    </Button>
                  ) : (
                    <CreateMeasureButton
                      variant="default"
                      className="sm:w-full"
                      source={{ kind: "signal", ref: todo.id, label: sentence }}
                      defaults={{
                        title: asTitle(action) || sentence,
                        org_id: todo.org_id,
                        org_name: todo.org_name,
                        due_days: DUE_DAYS[todo.urgency] ?? 7,
                      }}
                    />
                  )}
                  {todo.org_id ? (
                    <Button asChild variant="outline" size="sm" className="sm:w-full">
                      <Link href={`/orgs/${encodeURIComponent(todo.org_id)}`}>{t("todo.more")}</Link>
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {data.good_news.length ? (
        <div className="flex flex-col gap-1.5 rounded-b-lg border-t bg-muted/40 px-5 py-3.5 sm:flex-row sm:gap-3">
          <div className="flex shrink-0 items-center gap-1.5 text-[13px] leading-relaxed font-semibold text-brand">
            <TrendingDown aria-hidden="true" className="size-3.5" />
            {t("good.title")}
          </div>
          <ul className="min-w-0 flex-1 space-y-1 text-[13px] leading-relaxed text-foreground/80">
            {data.good_news.map((g) => (
              <li key={g.org_id}>
                <Link href={`/orgs/${encodeURIComponent(g.org_id)}`} className="font-semibold text-foreground hover:underline">
                  {g.org_name}
                </Link>
                {": "}
                {lowerFirst(p.signalSentence({ rule: "improvement", params: g.params }))}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
