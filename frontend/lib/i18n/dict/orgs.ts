import { defineDict } from "../types";

/**
 * Раздел «Организации» (/orgs, /orgs/[id]). Термины — строго по docs/NEW_IA.md, раздел 2.
 * Уровни, срочность, «Почему так», «замечание», «типичная организация» — в словаре plain.
 */
export default defineDict({
  ru: {
    title: "Организации",
    subtitle: "Где опаснее всего и почему",

    // Список
    "list.eyebrow": "Данные за 12 месяцев",
    "list.col.org": "Организация",
    "list.col.incidents": "Происшествия",
    "list.col.remarks": "Замечания",
    "list.col.trend": "Замечания за 3 мес.",
    "list.col.measures": "Открытые меры",
    "list.measuresNone": "нет",
    "list.empty.title": "Организаций пока нет",
    "list.empty.description": "Загрузите данные о происшествиях и проверках на объектах.",
    "trend.double": "почти вдвое больше",
    "trend.times": "больше в {ratio} раза",
    "trend.more": "больше на {pct}",
    "trend.less": "меньше на {pct}",
    "trend.same": "без изменений",

    // Страница организации: шапка
    "org.eyebrow": "Данные за 12 месяцев на {date}",
    "org.rankFirst": {
      one: "Самый высокий уровень опасности из {count} организации",
      few: "Самый высокий уровень опасности из {count} организаций",
      many: "Самый высокий уровень опасности из {count} организаций",
      other: "Самый высокий уровень опасности из {count} организаций",
    },
    "org.rank": {
      one: "{rank}-е место по уровню опасности из {count} организации",
      few: "{rank}-е место по уровню опасности из {count} организаций",
      many: "{rank}-е место по уровню опасности из {count} организаций",
      other: "{rank}-е место по уровню опасности из {count} организаций",
    },
    "org.ask": "Спросить ИИ об этой организации",
    "org.askQuestion": "Почему у {name} такой уровень опасности и что сделать в первую очередь?",
    "notFound.title": "Организация не найдена",
    "notFound.description": "Её нет в текущем наборе данных: адрес устарел или данные были заменены.",
    "notFound.back": "К списку организаций",

    // Шкала уровня опасности
    "scale.sr": "{name}: {level}. Середина шкалы — типичная организация.",
    "scale.marker": "Отметка {name} на шкале",

    // Почему так
    "why.ask": "Почему у {name} такой уровень опасности?",
    "why.detail.incidents": "{incidents} за 12 месяцев",
    "why.detail.accidents": "несчастных случаев: {count}",
    "why.detail.remarks": "{remarks} за 12 месяцев",
    "why.detail.overdue": "Не исправлено в срок: {count} из {total}",
    "why.detail.trend": "К предыдущим 3 месяцам: {pct}",

    // График
    "chart.title": "Происшествия и замечания по месяцам",
    "chart.subtitle": "За 12 месяцев",
    "chart.aria": "Число происшествий и замечаний по месяцам за 12 месяцев",

    // Что требует внимания
    "signals.ask": "Что сделать по {name} в первую очередь?",
    "signals.empty": "Ничего срочного нет",
    "signals.emptyHint": "Повторяющихся замечаний и резкого роста по этой организации нет.",
    "signals.measureAssigned": "Мера назначена",

    // Лента событий
    "events.title": "Что происходило за 90 дней",
    "events.filter": "Какие события показать",
    "events.filter.all": "Всё",
    "events.serious": "Серьёзное",
    "events.status.fixed": "Исправлено",
    "events.status.notFixed": "Не исправлено",
    "events.status.closed": "Разбор завершён",
    "events.status.investigating": "Идёт разбор",
    "events.more": {
      one: "Показать ещё {count} событие",
      few: "Показать ещё {count} события",
      many: "Показать ещё {count} событий",
      other: "Показать ещё {count} события",
    },
    "events.empty": "За 90 дней событий не было",

    // Меры
    "measures.title": "Меры по организации",
    "measures.all": "Все меры",
    "measures.empty": "Мер пока нет",
    "measures.emptyHint": "Создайте меру по тому, что требует внимания.",
    "measures.unavailable": "Меры сейчас недоступны.",
    "measures.due": "до {date}",
    "measures.doneAt": "выполнено {date}",
    "measures.add": "Добавить меру",

    // Коротко
    "facts.title": "Коротко",
    "facts.period": "за 12 месяцев",
    "facts.incidents": "Происшествий",
    "facts.accidents": "Несчастных случаев",
    "facts.remarks": "Замечаний на проверках",
    "facts.byType": "Какие происшествия",

    // Частые замечания
    "categories.title": "Частые замечания",
    "categories.subtitle": "Темы замечаний на проверках за 12 месяцев",
    "categories.empty": "Замечаний за 12 месяцев не было",
  },
  kk: {
    title: "Ұйымдар",
    subtitle: "Қай жерде қауіп жоғары және неліктен",

    "list.eyebrow": "12 айдағы деректер",
    "list.col.org": "Ұйым",
    "list.col.incidents": "Оқиғалар",
    "list.col.remarks": "Ескертулер",
    "list.col.trend": "3 айдағы ескертулер",
    "list.col.measures": "Ашық шаралар",
    "list.measuresNone": "жоқ",
    "list.empty.title": "Әзірге ұйымдар жоқ",
    "list.empty.description": "Оқиғалар мен нысандардағы тексерулер туралы деректерді жүктеңіз.",
    "trend.double": "екі есеге жуық көп",
    "trend.times": "{ratio} есе көп",
    "trend.more": "{pct}-ға көп",
    "trend.less": "{pct}-ға аз",
    "trend.same": "өзгеріссіз",

    "org.eyebrow": "{date} жағдай бойынша 12 айдағы деректер",
    "org.rankFirst": { other: "{count} ұйымның ішінде қауіп деңгейі ең жоғары" },
    "org.rank": { other: "{count} ұйымның ішінде қауіп деңгейі бойынша {rank}-орын" },
    "org.ask": "Осы ұйым туралы ЖИ-ден сұрау",
    "org.askQuestion": "{name} ұйымының қауіп деңгейі неге осындай және ең алдымен не істеу керек?",
    "notFound.title": "Ұйым табылмады",
    "notFound.description": "Ол ағымдағы деректер жиынтығында жоқ: мекенжай ескірген немесе деректер ауыстырылған.",
    "notFound.back": "Ұйымдар тізіміне",

    "scale.sr": "{name}: {level}. Шкаланың ортасы — әдеттегі ұйым.",
    "scale.marker": "{name} ұйымының шкаладағы белгісі",

    "why.ask": "{name} ұйымының қауіп деңгейі неге осындай?",
    "why.detail.incidents": "12 айда {incidents}",
    "why.detail.accidents": "жазатайым оқиғалар: {count}",
    "why.detail.remarks": "12 айда {remarks}",
    "why.detail.overdue": "Мерзімінде түзетілмеген: {total} ішінен {count}",
    "why.detail.trend": "Алдыңғы 3 аймен салыстырғанда: {pct}",

    "chart.title": "Айлар бойынша оқиғалар мен ескертулер",
    "chart.subtitle": "12 айда",
    "chart.aria": "12 айдағы оқиғалар мен ескертулер санының айлар бойынша графигі",

    "signals.ask": "{name} бойынша ең алдымен не істеу керек?",
    "signals.empty": "Шұғыл жайттар жоқ",
    "signals.emptyHint": "Бұл ұйымда қайталанатын ескертулер мен күрт өсу жоқ.",
    "signals.measureAssigned": "Шара тағайындалған",

    "events.title": "90 күнде не болды",
    "events.filter": "Қандай жазбаларды көрсету",
    "events.filter.all": "Барлығы",
    "events.serious": "Ауыр",
    "events.status.fixed": "Түзетілді",
    "events.status.notFixed": "Түзетілмеген",
    "events.status.closed": "Талдау аяқталды",
    "events.status.investigating": "Талдау жүріп жатыр",
    "events.more": { other: "Тағы {count} жазбаны көрсету" },
    "events.empty": "90 күнде ештеңе тіркелмеген",

    "measures.title": "Ұйым бойынша шаралар",
    "measures.all": "Барлық шаралар",
    "measures.empty": "Әзірге шаралар жоқ",
    "measures.emptyHint": "Назар аударатын жайт бойынша шара құрыңыз.",
    "measures.unavailable": "Шаралар қазір қолжетімсіз.",
    "measures.due": "{date} дейін",
    "measures.doneAt": "{date} орындалды",
    "measures.add": "Шара қосу",

    "facts.title": "Қысқаша",
    "facts.period": "12 айда",
    "facts.incidents": "Оқиғалар",
    "facts.accidents": "Жазатайым оқиғалар",
    "facts.remarks": "Тексерулердегі ескертулер",
    "facts.byType": "Қандай оқиғалар",

    "categories.title": "Жиі ескертулер",
    "categories.subtitle": "12 айдағы тексерулер ескертулерінің тақырыптары",
    "categories.empty": "12 айда ескертулер болған жоқ",
  },
});
