"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CircleAlert,
  ClipboardList,
  Copy,
  LayoutDashboard,
  ListChecks,
  RotateCw,
  SquarePen,
  Sparkles,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Markdown } from "@/components/hse/Markdown";
import { CreateMeasureButton } from "@/components/measures/CreateMeasureButton";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useT, type TFunction, type TKey } from "@/lib/i18n";

import {
  useAskAIInternal,
  type ChatMessage,
  type ChatSource,
  type ChatSourceKind,
  type PageContext,
  type PageKey,
} from "./context";
import { suggestionKeys } from "./suggestions";

const PAGE_LABEL: Record<PageKey, TKey> = {
  summary: "common.nav.summary",
  orgs: "common.nav.orgs",
  org: "common.nav.orgs",
  incidents: "common.nav.incidents",
  incident: "common.nav.incidents",
  measures: "common.nav.measures",
  reports: "common.nav.reports",
};

/** Иконки источников — те же, что у разделов в сайдбаре; замечание — как в ленте событий организации. */
const SOURCE_ICON: Record<ChatSourceKind, LucideIcon> = {
  org: Building2,
  incident: TriangleAlert,
  remark: ClipboardList,
  measure: ListChecks,
  summary: LayoutDashboard,
};

const SOURCE_KIND_LABEL: Record<ChatSourceKind, TKey> = {
  org: "ai.sources.kind.org",
  incident: "ai.sources.kind.incident",
  remark: "ai.sources.kind.remark",
  measure: "ai.sources.kind.measure",
  summary: "ai.sources.kind.summary",
};

/** Название контекста для чипа: организация / происшествие или раздел. */
function contextName(ctx: PageContext, tc: TFunction): string {
  return ctx.title || tc(PAGE_LABEL[ctx.page]);
}

/** Sheet справа ~440px: контекст страницы, подсказки, диалог, поле ввода. */
export function AskAIPanel() {
  const t = useT("ai");
  const tc = useT();
  const ai = useAskAIInternal();
  const { chat, context } = ai;

  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Новое сообщение, ожидание или ошибка — прокрутка вниз (без плавной анимации).
  useEffect(() => {
    const el = scrollRef.current;
    if (el && (chat.messages.length > 0 || chat.pending)) el.scrollTop = el.scrollHeight;
  }, [chat.messages.length, chat.pending, chat.error, ai.isOpen]);

  // Ответ пришёл — фокус обратно в поле ввода (если панель открыта и фокус не ушёл в диалог меры).
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !chat.pending && ai.isOpen) {
      const active = document.activeElement;
      if (!active || active === document.body || scrollRef.current?.closest("[role=dialog]")?.contains(active)) {
        inputRef.current?.focus();
      }
    }
    wasPending.current = chat.pending;
  }, [chat.pending, ai.isOpen]);

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!input.trim() || chat.pending) return;
    ai.send(input);
    setInput("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  const useCtx = context && !chat.contextOff;
  const suggestions = suggestionKeys(context);
  const name = context?.title ?? "";

  return (
    <Sheet open={ai.isOpen} onOpenChange={ai.setOpen}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[440px]"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          ai.restoreFocus();
        }}
      >
        {/* Шапка */}
        <div className="flex flex-col gap-2.5 border-b px-5 pt-4 pb-3.5">
          <div className="flex items-center justify-between gap-3">
            <SheetTitle className="flex items-center gap-2 text-base font-semibold">
              <Sparkles aria-hidden="true" className="size-[18px] text-brand" />
              {t("title")}
            </SheetTitle>
            <div className="flex items-center gap-1">
              {chat.messages.length > 0 ? (
                <Button variant="ghost" size="sm" onClick={ai.reset} className="text-muted-foreground">
                  <SquarePen aria-hidden="true" />
                  {t("newDialog")}
                </Button>
              ) : null}
              <Button variant="ghost" size="icon-sm" onClick={ai.close} aria-label={tc("common.action.close")}>
                <X aria-hidden="true" />
              </Button>
            </div>
          </div>
          <SheetDescription className="sr-only">{t("description")}</SheetDescription>
          {context ? (
            <div className="flex flex-wrap items-center gap-2">
              {useCtx ? (
                <>
                  <span className="inline-flex h-6 max-w-full items-center gap-1 rounded-full bg-brand-muted py-0.5 pr-1 pl-2.5 text-xs font-medium text-brand-strong">
                    <span className="truncate">{t("context.label", { name: contextName(context, tc) })}</span>
                    <button
                      type="button"
                      onClick={() => ai.setContextOff(true)}
                      aria-label={t("context.remove")}
                      className="inline-flex size-4 shrink-0 items-center justify-center rounded-full outline-none hover:bg-brand/15 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X aria-hidden="true" className="size-3" strokeWidth={2.25} />
                    </button>
                  </span>
                  <span className="text-xs text-muted-foreground">{t("context.hint")}</span>
                </>
              ) : (
                <>
                  <span className="text-xs text-muted-foreground">{t("context.off")}</span>
                  <Button variant="link" size="xs" className="h-auto px-0 text-xs" onClick={() => ai.setContextOff(false)}>
                    {t("context.restore")}
                  </Button>
                </>
              )}
            </div>
          ) : null}
        </div>

        {/* Лента */}
        <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <section aria-labelledby="ask-ai-suggest">
            <h3 id="ask-ai-suggest" className="mb-2 text-xs font-normal text-muted-foreground">
              {t("suggest.title")}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((key) => {
                const text = t(key, { name });
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={chat.pending}
                    onClick={() => ai.send(text)}
                    className="rounded-full border border-input bg-card px-2.5 py-1.5 text-left text-xs text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    {text}
                  </button>
                );
              })}
            </div>
          </section>

          <div aria-live="polite" className="flex flex-col gap-4">
            {chat.messages.map((m) => (
              <MessageView key={m.id} message={m} context={context} onNavigate={ai.close} />
            ))}
            {chat.pending ? (
              <div className="flex flex-col gap-2" aria-busy="true">
                <span className="text-xs text-muted-foreground">{t("thinking")}</span>
                <Skeleton className="h-3.5 w-11/12" />
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3.5 w-2/3" />
              </div>
            ) : null}
            {chat.error ? (
              <div role="alert" className="flex flex-col gap-2 rounded-lg border px-3 py-3 text-[13px]">
                <div className="flex items-center gap-2 font-medium">
                  <CircleAlert aria-hidden="true" className="size-4 text-destructive" />
                  {t("error.title")}
                </div>
                <p className="text-muted-foreground">{t("error.description")}</p>
                <div>
                  <Button variant="outline" size="sm" onClick={ai.retry}>
                    <RotateCw aria-hidden="true" />
                    {tc("common.action.retry")}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Ввод */}
        <form onSubmit={submit} className="flex flex-col gap-2 border-t px-5 pt-3 pb-3.5">
          <div className="flex items-end gap-2 rounded-[10px] border border-input bg-card py-1.5 pr-1.5 pl-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
            <label htmlFor="ask-ai-input" className="sr-only">
              {t("input.label")}
            </label>
            <Textarea
              id="ask-ai-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t("input.placeholder")}
              rows={1}
              aria-describedby="ask-ai-hint"
              className="max-h-36 min-h-8 flex-1 resize-none border-0 bg-transparent px-0 py-1.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
            />
            <Button type="submit" size="icon" disabled={!input.trim() || chat.pending} aria-label={t("input.send")}>
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
          <p id="ask-ai-hint" className="text-[11px] text-muted-foreground">
            {t("disclaimer")} <span className="sr-only">{t("input.hint")}</span>
          </p>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** «На основе:» + чипы-ссылки на данные, которые смотрел ИИ. Клик — переход и закрытие панели. */
function SourcesRow({ sources, onNavigate }: { sources: ChatSource[]; onNavigate: () => void }) {
  const t = useT("ai");
  const tc = useT();
  if (!sources.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground">{t("sources.title")}</span>
      <ul className="contents">
        {sources.map((src, i) => {
          const Icon = SOURCE_ICON[src.kind] ?? LayoutDashboard;
          // Префикс вида («Организация: …») — только у конкретной записи; у списков (/orgs, /) подпись и так ясна.
          const kindKey = src.id ? SOURCE_KIND_LABEL[src.kind] : undefined;
          return (
            <li key={`${src.href}-${i}`} className="min-w-0 max-w-full">
              <Link
                href={src.href}
                onClick={onNavigate}
                title={kindKey ? `${tc(kindKey)}: ${src.label}` : src.label}
                className="inline-flex h-6 max-w-full items-center gap-1 rounded-full border border-input bg-card px-2 text-xs text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
                {kindKey ? <span className="sr-only">{tc(kindKey)}: </span> : null}
                <span className="truncate">{src.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MessageView({
  message,
  context,
  onNavigate,
}: {
  message: ChatMessage;
  context: PageContext | null;
  onNavigate: () => void;
}) {
  const t = useT("ai");
  if (message.role === "user") {
    return (
      <div className="max-w-[85%] self-end rounded-xl rounded-br-sm bg-muted px-3 py-2.5 text-sm leading-snug whitespace-pre-wrap">
        <span className="sr-only">{t("role.user")}: </span>
        {message.content}
      </div>
    );
  }

  const sm = message.suggested_measure;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      toast.success(t("copied"));
    } catch {
      /* буфер недоступен — молча */
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <span className="sr-only">{t("role.assistant")}: </span>
      <Markdown className="text-sm leading-relaxed">{message.content}</Markdown>
      {message.sources?.length ? <SourcesRow sources={message.sources} onNavigate={onNavigate} /> : null}
      {sm && sm.title ? (
        <div className="flex flex-col gap-2 rounded-lg border bg-card px-3 py-3">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ListChecks aria-hidden="true" className="size-3.5" />
            {t("measure.title")}
          </div>
          <div className="text-sm font-medium">{sm.title}</div>
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {sm.owner ? <span>{t("measure.owner", { owner: sm.owner })}</span> : null}
            {sm.due_days ? <span className="tabular-nums">{t("measure.due", { count: sm.due_days })}</span> : null}
          </div>
          <div>
            <CreateMeasureButton
              variant="default"
              size="sm"
              label={t("measure.create")}
              source={{ kind: "ai", ref: null, label: t("measure.source") }}
              defaults={{
                title: sm.title,
                org_id: sm.org_id ?? (context?.page === "org" ? context.org_id : null) ?? null,
                org_name:
                  sm.org_name ??
                  (context?.page === "org" && (!sm.org_id || sm.org_id === context.org_id) ? (context.title ?? null) : null),
                owner: sm.owner,
                due_days: sm.due_days || 7,
              }}
            />
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1">
        <Button variant="ghost" size="sm" onClick={copy} className="text-muted-foreground">
          <Copy aria-hidden="true" />
          {t("copy")}
        </Button>
      </div>
    </div>
  );
}
