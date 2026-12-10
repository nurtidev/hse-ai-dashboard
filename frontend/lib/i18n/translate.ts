import { dictionaries, type Namespace, type NsKey, type TKey } from "./dictionaries";
import type { Locale, Message, Messages, TVars } from "./types";

const pluralRulesCache = new Map<Locale, Intl.PluralRules>();

function pluralRules(locale: Locale): Intl.PluralRules {
  let rules = pluralRulesCache.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale === "kk" ? "kk-KZ" : "ru-RU");
    pluralRulesCache.set(locale, rules);
  }
  return rules;
}

function interpolate(template: string, vars?: TVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

function resolveMessage(message: Message, locale: Locale, vars?: TVars): string {
  if (typeof message === "string") return interpolate(message, vars);
  // count можно передать уже отформатированным («1 234») — для выбора формы берём число
  const raw = vars?.count ?? 0;
  const count =
    typeof raw === "number" ? raw : Number(String(raw).replace(/[\s  ]/g, "").replace(",", "."));
  const category = pluralRules(locale).select(count) as keyof typeof message;
  const form = message[category] ?? message.other;
  return interpolate(form, vars);
}

function lookup(ns: Namespace, key: string, locale: Locale): Message | undefined {
  const dict = dictionaries[ns] as { ru: Messages; kk: Partial<Messages> };
  return dict[locale]?.[key] ?? dict.ru[key];
}

/**
 * Перевод по полному ключу "namespace.key".
 * Нет казахского — берётся русский; нет ключа вовсе (только при обходе типов) — возвращается сам ключ.
 */
export function translate(locale: Locale, fullKey: TKey, vars?: TVars): string {
  const dot = fullKey.indexOf(".");
  const ns = fullKey.slice(0, dot) as Namespace;
  const key = fullKey.slice(dot + 1);
  const message = lookup(ns, key, locale);
  if (message === undefined) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[i18n] нет ключа ${fullKey}`);
    }
    return fullKey;
  }
  return resolveMessage(message, locale, vars);
}

/** Перевод внутри неймспейса: translateNs("ru", "overview", "title"). */
export function translateNs<N extends Namespace>(
  locale: Locale,
  ns: N,
  key: NsKey<N>,
  vars?: TVars,
): string {
  return translate(locale, `${ns}.${key}` as TKey, vars);
}
