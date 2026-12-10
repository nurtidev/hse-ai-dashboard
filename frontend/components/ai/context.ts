"use client";

/** Типы и React-контексты панели «Спросить ИИ» (общие для AskAI.tsx и AskAIPanel.tsx). */
import { createContext, useContext } from "react";

/* ------------------------------------------------------------------ */
/* Типы                                                                */
/* ------------------------------------------------------------------ */

export type PageKey = "summary" | "orgs" | "org" | "incidents" | "incident" | "measures" | "reports";

export type PageContext = {
  page: PageKey;
  org_id?: string;
  incident_id?: string;
  /** Человеческое название: организации, происшествия — для крошек, чипа контекста и подсказок. */
  title?: string;
};

/** suggested_measure из ответа POST /api/chat/. */
export type SuggestedMeasure = {
  title: string;
  org_id: string | null;
  org_name?: string | null;
  owner: string;
  due_days: number;
};

/** Источник данных под ответом ИИ: ссылка в интерфейс (sources[] из POST /api/chat/). */
export type ChatSourceKind = "org" | "incident" | "remark" | "measure" | "summary";

export type ChatSource = {
  kind: ChatSourceKind;
  id?: string | null;
  /** Уже на языке запроса. */
  label: string;
  /** Путь интерфейса: /orgs/<id>, /incidents?id=<id>, /measures, /, /orgs. */
  href: string;
};

export type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  suggested_measure?: SuggestedMeasure | null;
  sources?: ChatSource[];
};

/** tools_used пользователю не показываем — только журнал ИИ на /data. */
export type ChatReply = {
  reply: string;
  suggested_measure?: SuggestedMeasure | null;
  sources?: ChatSource[] | null;
  tools_used?: string[] | null;
};

export type AskAIApi = {
  open(opts?: { question?: string }): void;
  close(): void;
};

export type ChatState = {
  key: string;
  messages: ChatMessage[];
  pending: boolean;
  error: unknown;
  /** Контекст страницы отключён пользователем (чип «Контекст: …» убран). */
  contextOff: boolean;
};

export type AskAIInternal = AskAIApi & {
  isOpen: boolean;
  setOpen(open: boolean): void;
  /** Действующий контекст: сообщённый страницей или выведенный из адреса. */
  context: PageContext | null;
  chat: ChatState;
  send(text: string): void;
  retry(): void;
  reset(): void;
  setContextOff(off: boolean): void;
  registerTrigger(el: HTMLElement | null): void;
  restoreFocus(): void;
};

export const AskAIContext = createContext<AskAIInternal | null>(null);
export const SetPageContext = createContext<((token: symbol, ctx: PageContext | null) => void) | null>(null);

export function useAskAIInternal(): AskAIInternal {
  const ctx = useContext(AskAIContext);
  if (!ctx) throw new Error("useAskAI: нет AskAIProvider выше по дереву (он подключён в AppShell)");
  return ctx;
}

