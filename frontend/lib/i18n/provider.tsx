"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import type { Namespace, NsKey, TKey } from "./dictionaries";
import { translate } from "./translate";
import { DEFAULT_LOCALE, type Locale, type TVars } from "./types";

const STORAGE_KEY = "hse-locale";
const CHANGE_EVENT = "hse-locale-changed";

function readLocale(): Locale {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "kk" ? "kk" : "ru";
  } catch {
    return DEFAULT_LOCALE;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

type LocaleContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

/** Локаль хранится в localStorage («hse-locale»), отражается в <html lang>. */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribe, readLocale, () => DEFAULT_LOCALE);

  const setLocale = useCallback((next: Locale) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* приватный режим — локаль живёт до перезагрузки */
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/** Текущая локаль и смена локали. */
export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale: нет LocaleProvider выше по дереву");
  return ctx;
}

export type TFunction = (key: TKey, vars?: TVars) => string;
export type ScopedTFunction<N extends Namespace> = (key: NsKey<N>, vars?: TVars) => string;

/**
 * Функция перевода.
 *   const t = useT();            t("common.nav.overview")
 *   const t = useT("overview");  t("title")  // ключи только своего неймспейса
 * Подстановка: t("common.count.incidents", { count: 5 }) → «5 происшествий».
 */
export function useT(): TFunction;
export function useT<N extends Namespace>(ns: N): ScopedTFunction<N>;
export function useT<N extends Namespace>(ns?: N) {
  const { locale } = useLocale();
  return useMemo(() => {
    if (ns) {
      return (key: NsKey<N>, vars?: TVars) => translate(locale, `${ns}.${key}` as TKey, vars);
    }
    return (key: TKey, vars?: TVars) => translate(locale, key, vars);
  }, [locale, ns]);
}
