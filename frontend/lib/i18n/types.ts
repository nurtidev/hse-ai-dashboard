export type Locale = "ru" | "kk";

export const LOCALES: readonly Locale[] = ["ru", "kk"] as const;
export const DEFAULT_LOCALE: Locale = "ru";

/**
 * Множественное число. Выбор формы — по vars.count через Intl.PluralRules.
 * ru: one (1, 21), few (2–4), many (5–20), other (дроби).
 * kk: после числительного существительное не меняется — достаточно `other`.
 */
export type PluralForms = {
  one?: string;
  few?: string;
  many?: string;
  other: string;
};

export type Message = string | PluralForms;
export type Messages = Record<string, Message>;

export type TVars = Record<string, string | number>;

/** Словарь неймспейса: русский — эталон ключей, казахский — те же ключи (пропуск = откат на русский). */
export type NamespaceDict<R extends Messages> = {
  ru: R;
  kk: { [K in keyof R]?: Message };
};

/**
 * Объявление словаря неймспейса. Ключи берутся из `ru`;
 * лишний ключ в `kk` — ошибка TS, отсутствующий — откат на русский.
 */
export function defineDict<const R extends Messages>(
  dict: { ru: R; kk: { [K in keyof R]?: Message } },
): NamespaceDict<R> {
  return dict;
}
