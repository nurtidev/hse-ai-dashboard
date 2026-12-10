import { defineDict } from "../types";

/**
 * Простые слова вместо технических терминов (docs/NEW_IA.md, раздел 2).
 * Уровни организаций, срочность, общие термины, «Почему так», фразы сигналов, прогноз.
 * Собираются функциями lib/plain.ts — на страницах ключи отсюда обычно не нужны напрямую.
 */
export default defineDict({
  ru: {
    // Уровень опасности организации (вместо «индекса риска»)
    "level.title": "Уровень опасности",
    "level.critical": "Опасно",
    "level.high": "Требует внимания",
    "level.medium": "Под наблюдением",
    "level.low": "Спокойно",
    "level.unknown": "Нет данных",
    "level.hint": "Уровень опасности: {value} из 100. У типичной организации — 50.",

    // Срочность того, что требует внимания (вместо «приоритета алерта»)
    "urgency.title": "Срочность",
    "urgency.label": "Срочность: {value}",
    "urgency.today": "Сегодня",
    "urgency.week": "На этой неделе",
    "urgency.watch": "Держать на контроле",

    // Термины
    "term.attention": "Что требует внимания",
    "term.earlySignal": "Ранний сигнал",
    "term.inspections": "Проверки на объектах",
    "term.remark": "Замечание",
    "term.remarks": "Замечания",
    "term.overdue": "Не исправлено в срок",
    "term.nearMiss": "Чуть не случилось",
    "term.nearMissHint": "Потенциально опасное происшествие",
    "term.accident": "Несчастный случай",
    "term.hazard": "Опасная ситуация",
    "term.incident": "Происшествие",
    "term.incidents": "Происшествия",
    "term.measures": "Меры",
    "term.aiProposals": "Предложения ИИ",
    "term.addToMeasures": "Добавить в меры",
    "term.typicalOrg": "Типичная организация",
    "count.remarks": {
      one: "{count} замечание",
      few: "{count} замечания",
      many: "{count} замечаний",
      other: "{count} замечания",
    },

    // Сравнение с типичной организацией
    "compare.more": "на {pct} больше, чем у типичной организации",
    "compare.less": "на {pct} меньше, чем у типичной организации",
    "compare.same": "как у типичной организации",

    // «Почему так» — 4 строки из factors[]
    "why.title": "Почему так",
    "why.severity.more": "Происшествия тяжелее, чем у типичной организации, на {pct}",
    "why.severity.less": "Происшествия легче, чем у типичной организации, на {pct}",
    "why.severity.same": "Тяжесть происшествий — как у типичной организации",
    "why.violations.more": "Замечаний на проверках на {pct} больше, чем у типичной организации",
    "why.violations.less": "Замечаний на проверках на {pct} меньше, чем у типичной организации",
    "why.violations.same": "Замечаний на проверках — как у типичной организации",
    "why.overdue.share": "Каждое {k}-е замечание не исправлено в срок",
    "why.overdue.most": "Большинство замечаний не исправлено в срок",
    "why.overdue.none": "Все замечания исправлены в срок",
    "why.overdue.noRemarks": "Замечаний, не исправленных в срок, нет",
    "why.trend.more": "За 3 месяца замечаний стало больше на {pct}",
    "why.trend.double": "За 3 месяца замечаний стало почти вдвое больше",
    "why.trend.times": "За 3 месяца замечаний стало больше в {ratio} раза",
    "why.trend.less": "За 3 месяца замечаний стало меньше на {pct}",
    "why.trend.same": "За 3 месяца число замечаний почти не изменилось",
    "why.scale": "Слева — лучше, справа — хуже; середина — типичная организация",

    // Фразы того, что требует внимания (rule + params)
    "signal.repeat": {
      one: "Замечания «{category}» повторились {count} раз за {days} дней",
      few: "Замечания «{category}» повторились {count} раза за {days} дней",
      many: "Замечания «{category}» повторились {count} раз за {days} дней",
      other: "Замечания «{category}» повторились {count} раза за {days} дней",
    },
    "signal.unresolved": {
      one: "{count} не исправлено",
      few: "{count} не исправлены",
      many: "{count} не исправлены",
      other: "{count} не исправлены",
    },
    "signal.growthTimes": "Замечаний в {ratio} раза больше, чем год назад ({count} против {previous})",
    "signal.growthPct": "Замечаний на {pct} больше, чем год назад ({count} против {previous})",
    "signal.growthPctOnly": "Замечаний на {pct} больше, чем год назад",
    "signal.spikeDouble": "Замечаний за месяц вдвое больше обычного",
    "signal.spikeTimes": "Замечаний за месяц в {ratio} раза больше обычного",
    "signal.spikeNew": "За месяц {remarks}, хотя год назад замечаний не было",
    "signal.improvement": "Замечаний на {pct} меньше, чем год назад",

    // Прогноз простой фразой
    "forecast.sentence":
      "В ближайшие 3 месяца ожидаем около {expected} происшествий (скорее всего от {low} до {high})",
  },
  kk: {
    "level.title": "Қауіп деңгейі",
    "level.critical": "Қауіпті",
    "level.high": "Назар аударуды қажет етеді",
    "level.medium": "Бақылауда",
    "level.low": "Тыныш",
    "level.unknown": "Деректер жоқ",
    "level.hint": "Қауіп деңгейі: 100-ден {value}. Әдеттегі ұйымда — 50.",

    "urgency.title": "Шұғылдығы",
    "urgency.label": "Шұғылдығы: {value}",
    "urgency.today": "Бүгін",
    "urgency.week": "Осы аптада",
    "urgency.watch": "Бақылауда ұстау",

    "term.attention": "Назар аударатын жайттар",
    "term.earlySignal": "Ерте белгі",
    "term.inspections": "Нысандардағы тексерулер",
    "term.remark": "Ескерту",
    "term.remarks": "Ескертулер",
    "term.overdue": "Мерзімінде түзетілмеген",
    "term.nearMiss": "Сәл болмай қалды",
    "term.nearMissHint": "Ықтимал қауіпті оқиға",
    "term.accident": "Жазатайым оқиға",
    "term.hazard": "Қауіпті жағдай",
    "term.incident": "Оқиға",
    "term.incidents": "Оқиғалар",
    "term.measures": "Шаралар",
    "term.aiProposals": "ЖИ ұсыныстары",
    "term.addToMeasures": "Шараларға қосу",
    "term.typicalOrg": "Әдеттегі ұйым",
    "count.remarks": { other: "{count} ескерту" },

    "compare.more": "әдеттегі ұйымнан {pct}-ға көп",
    "compare.less": "әдеттегі ұйымнан {pct}-ға аз",
    "compare.same": "әдеттегі ұйымдағыдай",

    "why.title": "Неліктен бұлай",
    "why.severity.more": "Оқиғалар әдеттегі ұйымға қарағанда {pct}-ға ауыр",
    "why.severity.less": "Оқиғалар әдеттегі ұйымға қарағанда {pct}-ға жеңіл",
    "why.severity.same": "Оқиғалардың ауырлығы — әдеттегі ұйымдағыдай",
    "why.violations.more": "Тексерулердегі ескертулер әдеттегі ұйымнан {pct}-ға көп",
    "why.violations.less": "Тексерулердегі ескертулер әдеттегі ұйымнан {pct}-ға аз",
    "why.violations.same": "Тексерулердегі ескертулер саны — әдеттегі ұйымдағыдай",
    "why.overdue.share": "Әрбір {k} ескертудің біреуі мерзімінде түзетілмеген",
    "why.overdue.most": "Ескертулердің көбі мерзімінде түзетілмеген",
    "why.overdue.none": "Барлық ескертулер мерзімінде түзетілді",
    "why.overdue.noRemarks": "Мерзімінде түзетілмеген ескертулер жоқ",
    "why.trend.more": "3 айда ескертулер {pct}-ға көбейді",
    "why.trend.double": "3 айда ескертулер екі есеге жуық көбейді",
    "why.trend.times": "3 айда ескертулер {ratio} есе көбейді",
    "why.trend.less": "3 айда ескертулер {pct}-ға азайды",
    "why.trend.same": "3 айда ескертулер саны іс жүзінде өзгермеді",
    "why.scale": "Сол жақ — жақсы, оң жақ — нашар; ортасы — әдеттегі ұйым",

    "signal.repeat": { other: "«{category}» ескертулері {days} күнде {count} рет қайталанды" },
    "signal.unresolved": { other: "{count} түзетілмеген" },
    "signal.growthTimes": "Ескертулер бір жыл бұрынғыдан {ratio} есе көп (қазір {count}, бір жыл бұрын {previous})",
    "signal.growthPct": "Ескертулер бір жыл бұрынғыдан {pct}-ға көп (қазір {count}, бір жыл бұрын {previous})",
    "signal.growthPctOnly": "Ескертулер бір жыл бұрынғыдан {pct}-ға көп",
    "signal.spikeDouble": "Бір айдағы ескертулер әдеттегіден екі есе көп",
    "signal.spikeTimes": "Бір айдағы ескертулер әдеттегіден {ratio} есе көп",
    "signal.spikeNew": "Бір айда {remarks}, ал бір жыл бұрын ескертулер болмаған",
    "signal.improvement": "Ескертулер бір жыл бұрынғыдан {pct}-ға аз",

    "forecast.sentence":
      "Алдағы 3 айда шамамен {expected} оқиға күтіледі (көбіне {low}–{high} аралығында)",
  },
});
