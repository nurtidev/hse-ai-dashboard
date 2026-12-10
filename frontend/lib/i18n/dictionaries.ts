/**
 * Реестр неймспейсов. Здесь уже подключены все словари —
 * при работе над страницей правьте только свой файл lib/i18n/dict/<namespace>.ts.
 * plain, ai, measures — общие строки каркаса (lib/plain.ts, components/ai, components/measures).
 */
import common from "./dict/common";
import shell from "./dict/shell";
import overview from "./dict/overview";
import incidents from "./dict/incidents";
import audits from "./dict/audits";
import investigate from "./dict/investigate";
import recommendations from "./dict/recommendations";
import kpi from "./dict/kpi";
import chat from "./dict/chat";
import report from "./dict/report";
import telegram from "./dict/telegram";
import data from "./dict/data";
import plain from "./dict/plain";
import ai from "./dict/ai";
import measures from "./dict/measures";
import orgs from "./dict/orgs";

export const dictionaries = {
  common,
  shell,
  overview,
  incidents,
  audits,
  investigate,
  recommendations,
  kpi,
  chat,
  report,
  telegram,
  data,
  plain,
  ai,
  measures,
  orgs,
};

export type Dictionaries = typeof dictionaries;
export type Namespace = keyof Dictionaries;

/** Ключ внутри неймспейса: "title". */
export type NsKey<N extends Namespace> = keyof Dictionaries[N]["ru"] & string;

/** Полный ключ: "overview.title", "common.risk.high". */
export type TKey = { [N in Namespace]: `${N}.${NsKey<N>}` }[Namespace];
