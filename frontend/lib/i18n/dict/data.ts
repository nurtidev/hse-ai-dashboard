import { defineDict } from "../types";

/**
 * Страница «Данные». Ключи без префикса неймспейса:
 * здесь "title" → в коде t("data.title") или useT("data")("title").
 * Русский — эталон ключей; в kk те же ключи, пропущенный перевод откатывается на русский.
 */
export default defineDict({
  ru: {},
  kk: {},
});
