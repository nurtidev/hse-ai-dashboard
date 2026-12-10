"use client";

/**
 * «Спросить ИИ» — не страница, а панель справа (Sheet) поверх любого раздела.
 *
 *   const ai = useAskAI();  ai.open();  ai.open({ question: "Что сделать сегодня?" });  ai.close();
 *   usePageContext({ page: "org", org_id, title: org.org_name });   // страница сообщает, что открыто
 *   <AskAIButton question="Почему так?" />                           // маленькая кнопка с готовым вопросом
 *
 * Открывается также кнопкой в верхней панели, Ctrl K / ⌘K и адресом ?ask=1. Escape закрывает,
 * фокус возвращается туда, откуда панель открыли. История диалога живёт в провайдере и
 * сбрасывается при смене контекста (другая страница, организация, происшествие).
 */
import {
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { apiPost } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { AskAIPanel } from "./AskAIPanel";
import {
  AskAIContext,
  SetPageContext,
  useAskAIInternal as useInternal,
  type AskAIApi,
  type AskAIInternal,
  type ChatMessage,
  type ChatReply,
  type ChatState,
  type PageContext,
} from "./context";

export type { AskAIApi, ChatMessage, PageContext, PageKey, SuggestedMeasure } from "./context";

/* ------------------------------------------------------------------ */
/* Публичные хуки                                                      */
/* ------------------------------------------------------------------ */

/** Открыть / закрыть панель. open({ question }) сразу задаёт вопрос. */
export function useAskAI(): AskAIApi {
  const { open, close } = useInternal();
  return useMemo(() => ({ open, close }), [open, close]);
}

/**
 * Страница сообщает контекст: какая организация или происшествие открыто, и его название.
 * Название попадает в хлебные крошки («Организации / НефтеМонтаж»), чип контекста и подсказки.
 */
export function usePageContext(ctx: PageContext): void {
  const set = useContext(SetPageContext);
  const [token] = useState(() => Symbol("page-context"));
  const { page, org_id, incident_id, title } = ctx;
  useEffect(() => {
    if (!set) return;
    set(token, { page, org_id, incident_id, title });
    return () => set(token, null);
  }, [set, token, page, org_id, incident_id, title]);
}

/** Действующий контекст страницы (для верхней панели). */
export function useCurrentPageContext(): PageContext | null {
  return useInternal().context;
}

/* ------------------------------------------------------------------ */
/* Контекст по адресу, если страница его не сообщила                   */
/* ------------------------------------------------------------------ */

export function contextFromPath(pathname: string): PageContext | null {
  if (pathname === "/") return { page: "summary" };
  const parts = pathname.split("/").filter(Boolean);
  switch (parts[0]) {
    case "orgs":
      return parts[1] ? { page: "org", org_id: decodeURIComponent(parts[1]) } : { page: "orgs" };
    case "incidents":
      return { page: "incidents" };
    case "measures":
      return { page: "measures" };
    case "reports":
      return { page: "reports" };
    default:
      return null;
  }
}

function contextKey(ctx: PageContext | null): string {
  return ctx ? `${ctx.page}|${ctx.org_id ?? ""}|${ctx.incident_id ?? ""}` : "none";
}

/* ------------------------------------------------------------------ */
/* Провайдер                                                           */
/* ------------------------------------------------------------------ */

export function AskAIProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { locale } = useLocale();

  const [isOpen, setIsOpen] = useState(false);
  const [pageCtx, setPageCtx] = useState<{ token: symbol; ctx: PageContext } | null>(null);

  const setFromPage = useCallback((token: symbol, ctx: PageContext | null) => {
    setPageCtx((prev) => {
      if (ctx) return { token, ctx };
      return prev?.token === token ? null : prev;
    });
  }, []);

  const routeCtx = useMemo(() => contextFromPath(pathname), [pathname]);
  const context = pageCtx?.ctx ?? routeCtx;
  const key = contextKey(context);

  const [chat, setChat] = useState<ChatState>({ key, messages: [], pending: false, error: null, contextOff: false });
  // Смена контекста — новый диалог (подтверждение не нужно). Сброс во время рендера, без лишнего прохода.
  if (chat.key !== key) {
    setChat({ key, messages: [], pending: false, error: null, contextOff: false });
  }

  const dialogId = useRef(0);
  const nextId = useRef(1);
  useEffect(() => {
    dialogId.current += 1; // ответы на вопросы прошлого контекста не показываем
  }, [key]);

  const latest = useRef({ chat, context, locale });
  useEffect(() => {
    latest.current = { chat, context, locale };
  });

  const ask = useCallback(async (history: ChatMessage[], text: string) => {
    const id = dialogId.current;
    const { context: ctx, locale: lang, chat: st } = latest.current;
    try {
      const res = await apiPost<ChatReply>("/api/chat/", {
        message: text,
        history: history.map((m) => ({ role: m.role, content: m.content })),
        lang,
        context:
          ctx && !st.contextOff
            ? { page: ctx.page, org_id: ctx.org_id, incident_id: ctx.incident_id }
            : undefined,
      });
      if (id !== dialogId.current) return;
      setChat((prev) => ({
        ...prev,
        pending: false,
        messages: [
          ...prev.messages,
          {
            id: nextId.current++,
            role: "assistant",
            content: res.reply ?? "",
            suggested_measure: res.suggested_measure ?? null,
            sources: Array.isArray(res.sources) ? res.sources.filter((s) => s && s.href && s.label) : [],
          },
        ],
      }));
    } catch (err) {
      if (id !== dialogId.current) return;
      setChat((prev) => ({ ...prev, pending: false, error: err }));
    }
  }, []);

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim();
      const st = latest.current.chat;
      if (!text || st.pending) return;
      const history = st.messages;
      const userMsg: ChatMessage = { id: nextId.current++, role: "user", content: text };
      const next = { ...st, messages: [...history, userMsg], pending: true, error: null };
      latest.current = { ...latest.current, chat: next };
      setChat(next);
      void ask(history, text);
    },
    [ask],
  );

  const retry = useCallback(() => {
    const st = latest.current.chat;
    const last = st.messages[st.messages.length - 1];
    if (!last || last.role !== "user" || st.pending) return;
    const next = { ...st, pending: true, error: null };
    latest.current = { ...latest.current, chat: next };
    setChat(next);
    void ask(st.messages.slice(0, -1), last.content);
  }, [ask]);

  const reset = useCallback(() => {
    dialogId.current += 1;
    setChat((prev) => ({ ...prev, messages: [], pending: false, error: null }));
  }, []);

  const setContextOff = useCallback((off: boolean) => {
    setChat((prev) => ({ ...prev, contextOff: off }));
  }, []);

  /* --- открытие, закрытие, фокус --- */
  const opener = useRef<HTMLElement | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const isOpenRef = useRef(false);
  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const rememberOpener = useCallback(() => {
    if (isOpenRef.current) return;
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
  }, []);

  const open = useCallback(
    (opts?: { question?: string }) => {
      rememberOpener();
      setIsOpen(true);
      if (opts?.question) send(opts.question);
    },
    [rememberOpener, send],
  );
  const close = useCallback(() => setIsOpen(false), []);
  const setOpen = useCallback(
    (v: boolean) => {
      if (v) rememberOpener();
      setIsOpen(v);
    },
    [rememberOpener],
  );

  const restoreFocus = useCallback(() => {
    const target = opener.current?.isConnected ? opener.current : trigger.current;
    target?.focus();
  }, []);

  const registerTrigger = useCallback((el: HTMLElement | null) => {
    trigger.current = el;
  }, []);

  /* --- Ctrl K / ⌘K --- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (e.code !== "KeyK" && e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      if (isOpenRef.current) {
        setIsOpen(false);
      } else {
        rememberOpener();
        setIsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rememberOpener]);

  const value = useMemo<AskAIInternal>(
    () => ({
      isOpen,
      setOpen,
      open,
      close,
      context,
      chat,
      send,
      retry,
      reset,
      setContextOff,
      registerTrigger,
      restoreFocus,
    }),
    [isOpen, setOpen, open, close, context, chat, send, retry, reset, setContextOff, registerTrigger, restoreFocus],
  );

  return (
    <AskAIContext.Provider value={value}>
      <SetPageContext.Provider value={setFromPage}>
        {children}
        <AskAIPanel />
        <Suspense fallback={null}>
          <AskParamWatcher />
        </Suspense>
      </SetPageContext.Provider>
    </AskAIContext.Provider>
  );
}

/** ?ask=1 в адресе открывает панель (сюда ведёт редирект со старого /chat), параметр затем убирается. */
function AskParamWatcher() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { open } = useInternal();
  const ask = params.get("ask");

  useEffect(() => {
    if (ask !== "1") return;
    open();
    const rest = new URLSearchParams(params.toString());
    rest.delete("ask");
    const qs = rest.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [ask, open, params, pathname, router]);

  return null;
}

/* ------------------------------------------------------------------ */
/* Кнопки                                                              */
/* ------------------------------------------------------------------ */

export type AskAIButtonProps = {
  /** Готовый вопрос: панель откроется и сразу его задаст. Без вопроса — просто откроет панель. */
  question?: string;
  /** Подпись, по умолчанию «Спросить ИИ». */
  label?: ReactNode;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
};

/** Маленькая кнопка «Спросить ИИ» с готовым вопросом — для карточек на страницах. */
export function AskAIButton({ question, label, variant = "ghost", size = "sm", className }: AskAIButtonProps) {
  const t = useT("ai");
  const { open } = useInternal();
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn("text-brand hover:text-brand-strong", className)}
      onClick={() => open(question ? { question } : undefined)}
      title={question}
    >
      <Sparkles aria-hidden="true" />
      {label ?? t("title")}
    </Button>
  );
}

/** Поле-кнопка «Спросить ИИ…  Ctrl K» в верхней панели; на узких экранах — иконка. */
export function AskAITrigger({ className }: { className?: string }) {
  const t = useT("ai");
  const { open, registerTrigger, isOpen } = useInternal();
  return (
    <button
      ref={registerTrigger}
      type="button"
      onClick={() => open()}
      aria-label={t("triggerAria")}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-keyshortcuts="Control+K Meta+K"
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-2 rounded-lg text-[13px] text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        "size-8 justify-center hover:bg-muted md:w-56 md:justify-start md:border md:border-input md:bg-card md:px-2.5 md:hover:border-brand/40 md:hover:bg-card lg:w-[280px]",
        className,
      )}
    >
      <Sparkles aria-hidden="true" className="size-4 shrink-0 text-brand" />
      <span className="hidden flex-1 truncate text-left md:inline">{t("trigger")}</span>
      <kbd className="hidden h-5 items-center rounded border bg-card px-1.5 font-sans text-[11px] text-muted-foreground md:inline-flex">
        {t("shortcut")}
      </kbd>
    </button>
  );
}
