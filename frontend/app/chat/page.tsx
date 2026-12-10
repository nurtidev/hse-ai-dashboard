"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CircleAlert, Copy, MessageSquareText, RotateCw, SendHorizontal, Sparkles, SquarePen } from "lucide-react";
import { toast } from "sonner";

import { Markdown, PageHeader } from "@/components/hse";
import { useCompany } from "@/components/shell/DataSourceProvider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiPost } from "@/lib/api";
import { useLocale, useT, type NsKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Role = "user" | "assistant";
type Message = { role: Role; content: string };
type ChatReply = { reply: string };

const SUGGESTIONS = [
  "suggest.priority",
  "suggest.leading",
  "suggest.repeated",
  "suggest.overdue",
  "suggest.trend",
  "suggest.actions",
] as const satisfies readonly NsKey<"chat">[];

export default function ChatPage() {
  const t = useT("chat");
  const tc = useT();
  const { locale } = useLocale();
  const company = useCompany();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);

  const dialogId = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Новое сообщение, ожидание или ошибка — прокручиваем ленту вниз (без плавной анимации).
  useEffect(() => {
    const el = scrollRef.current;
    if (el && (messages.length > 0 || pending)) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending, failed]);

  async function ask(history: Message[], text: string) {
    const id = dialogId.current;
    setPending(true);
    setFailed(null);
    try {
      const res = await apiPost<ChatReply>("/api/chat/", { message: text, history, lang: locale });
      if (id !== dialogId.current) return;
      setMessages((prev) => [...prev, { role: "assistant", content: res.reply }]);
    } catch (err) {
      if (id !== dialogId.current) return;
      setFailed(err);
    } finally {
      if (id === dialogId.current) {
        setPending(false);
        inputRef.current?.focus();
      }
    }
  }

  function send(raw: string) {
    const text = raw.trim();
    if (!text || pending) return;
    const history = messages;
    setMessages([...history, { role: "user", content: text }]);
    setInput("");
    void ask(history, text);
  }

  function retry() {
    const last = messages[messages.length - 1];
    if (!last || last.role !== "user" || pending) return;
    void ask(messages.slice(0, -1), last.content);
  }

  function reset() {
    dialogId.current += 1;
    setMessages([]);
    setInput("");
    setPending(false);
    setFailed(null);
    inputRef.current?.focus();
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  const isEmpty = messages.length === 0 && !pending;
  const errorText =
    failed instanceof ApiError && failed.status === 0 ? tc("common.error.network") : tc("common.error.ai");

  return (
    <div className="flex h-[calc(100svh-6rem)] min-h-[520px] flex-col gap-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <Button variant="outline" onClick={reset} disabled={messages.length === 0 && !pending}>
            <SquarePen aria-hidden="true" />
            {t("newDialog")}
          </Button>
        }
      />

      <section
        aria-label={t("title")}
        className="flex min-h-0 flex-1 flex-col rounded-lg border bg-card text-card-foreground shadow-xs"
      >
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto" aria-live="polite" aria-busy={pending}>
          {isEmpty ? (
            <div className="mx-auto flex h-full max-w-3xl flex-col justify-center gap-6 px-5 py-8">
              <div className="flex flex-col items-center gap-2 text-center">
                <div className="flex size-10 items-center justify-center rounded-lg bg-brand-muted text-brand-strong">
                  <MessageSquareText aria-hidden="true" className="size-5" />
                </div>
                <h2 className="text-[15px] font-semibold">{t("empty.title")}</h2>
                <p className="max-w-xl text-[13px] leading-relaxed text-muted-foreground">
                  {company ? t("empty.description", { company }) : t("empty.descriptionNoCompany")}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-xs font-medium text-muted-foreground">{t("empty.suggestions")}</div>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((key) => (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => send(t(key))}
                        className="flex h-full w-full items-start rounded-lg border bg-card px-3.5 py-3 text-left text-[13px] leading-snug transition-colors hover:border-brand/40 hover:bg-brand-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        {t(key)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <ol className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-6">
              {messages.map((m, i) =>
                m.role === "user" ? (
                  <li key={i} className="flex justify-end">
                    <div className="max-w-[85%] rounded-lg bg-muted px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">
                      <span className="sr-only">{t("role.user")}: </span>
                      {m.content}
                    </div>
                  </li>
                ) : (
                  <li key={i} className="flex flex-col gap-2">
                    <AssistantLabel label={t("role.assistant")} />
                    <Markdown className="pl-8">{m.content}</Markdown>
                    <div className="pl-8">
                      <Button
                        variant="ghost"
                        size="xs"
                        className="-ml-2 text-muted-foreground"
                        onClick={() => copy(m.content)}
                      >
                        <Copy aria-hidden="true" />
                        {t("copy")}
                      </Button>
                    </div>
                  </li>
                ),
              )}

              {pending ? (
                <li className="flex flex-col gap-2" aria-label={t("thinking")}>
                  <AssistantLabel label={t("role.assistant")} />
                  <div className="flex flex-col gap-2.5 pl-8">
                    <div className="text-[13px] text-muted-foreground">
                      {t("thinking")} <span className="text-subtle-foreground">{t("thinkingHint")}</span>
                    </div>
                    <Skeleton className="h-3.5 w-11/12" />
                    <Skeleton className="h-3.5 w-4/5" />
                    <Skeleton className="h-3.5 w-3/5" />
                  </div>
                </li>
              ) : null}

              {failed && !pending ? (
                <li role="alert" className="flex flex-col gap-2">
                  <AssistantLabel label={t("role.assistant")} />
                  <div className="ml-8 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-destructive/30 px-3.5 py-3">
                    <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-destructive" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium">{t("error.title")}</div>
                      <div className="text-[13px] text-muted-foreground">{errorText}</div>
                    </div>
                    <Button variant="outline" size="sm" onClick={retry}>
                      <RotateCw aria-hidden="true" />
                      {t("error.retry")}
                    </Button>
                  </div>
                </li>
              ) : null}
            </ol>
          )}
        </div>

        <form onSubmit={onSubmit} className="border-t px-4 pt-3 pb-3 md:px-5">
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            <div
              className={cn(
                "flex items-end gap-2 rounded-lg border border-input bg-background px-2 py-1.5 transition-colors",
                "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
              )}
            >
              <label htmlFor="chat-input" className="sr-only">
                {t("input.label")}
              </label>
              <Textarea
                id="chat-input"
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={t("input.placeholder")}
                rows={1}
                className="max-h-40 min-h-9 resize-none border-0 bg-transparent px-1.5 py-1.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
              />
              <Button
                type="submit"
                size="icon"
                disabled={!input.trim() || pending}
                aria-label={t("input.send")}
                className="mb-0.5"
              >
                <SendHorizontal aria-hidden="true" />
              </Button>
            </div>
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-subtle-foreground">
              <span>{t("input.hint")}</span>
              <span>{t("disclaimer")}</span>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}

function AssistantLabel({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-[13px] font-medium">
      <span className="flex size-6 items-center justify-center rounded-md bg-brand-muted text-brand-strong">
        <Sparkles aria-hidden="true" className="size-3.5" />
      </span>
      {label}
    </div>
  );
}
