import { defineDict } from "../types";

/**
 * Страница «Обзор». Ключи без префикса неймспейса:
 * здесь "title" → в коде t("overview.title") или useT("overview")("title").
 * Русский — эталон ключей; в kk те же ключи, пропущенный перевод откатывается на русский.
 */
export default defineDict({
  ru: {
    title: "Обзор безопасности",
    asOf: "данные на {date}",

    // Брифинг
    "briefing.button": "Брифинг директору",
    "briefing.title": "Брифинг директору",
    "briefing.subtitle": "Сводка за неделю: ИИ собирает её по текущим данным",
    "briefing.period": "Период: {period}",
    "briefing.loading": "ИИ готовит брифинг…",
    "briefing.loadingHint": "Обычно это занимает 20–60 секунд.",
    "briefing.empty": "ИИ вернул пустой ответ. Попробуйте сформировать брифинг заново.",
    "briefing.copied": "Брифинг скопирован",
    "briefing.copyFailed": "Не удалось скопировать текст",
    "briefing.regenerate": "Сформировать заново",

    // Полоса «Требует внимания»
    "attention.title": "Требует внимания",
    "attention.calmTitle": "Срочных сигналов нет",
    "attention.riskOrgs": "Высокий или критический уровень риска: {names} ({count} из {total}).",
    "attention.noRiskOrgs": "Организаций с высоким и критическим уровнем риска нет.",
    "attention.calmAlerts": "Сигналы аудитов за последние 30 дней не требуют срочных мер.",
    "attention.priorityLabel": "Сигналы по приоритету",
    "attention.riskLabel": "Организации по уровню риска",
    "attention.noSignals": "нет",

    // KPI
    "kpi.incidents12m": "Происшествия за 12 мес.",
    "kpi.accidents12m": "Несчастные случаи за 12 мес.",
    "kpi.vsPrev12m": "к предыдущим 12 мес.",
    "kpi.prevValue": "годом ранее — {value}",
    "kpi.forecast3m": "Прогноз на 3 мес.",
    "kpi.forecastHint": "интервал {lower}–{upper} · {period}",
    "kpi.overdue": "Просроченные устранения",
    "kpi.ofOpen": "из {total} открытых",
    "kpi.overdueHint": "нарушения на аудитах за 12 мес.",

    // Опережающий индикатор
    "leading.headline":
      "Рост нарушений на аудитах опережает рост происшествий на {lag}, связь {strength} (r\u00a0=\u00a0{r}).",
    "leading.weak":
      "Устойчивой связи между нарушениями на аудитах и происшествиями пока не видно (r\u00a0=\u00a0{r}). Обычно она проявляется на истории от 1–2 лет с регулярными аудитами.",
    "leading.unavailable":
      "Для расчёта нужны и происшествия, и поведенческие аудиты с историей от 12 месяцев.",
    "leading.stat.lag": "Опережение",
    "leading.stat.link": "Связь",
    "leading.stat.history": "История",
    "leading.series.violations": "Нарушения на аудитах",
    "leading.series.violationsShifted": "Нарушения на аудитах, сдвиг на {lag}",
    "leading.series.incidents": "Происшествия",
    "leading.area.violations": "Всплеск нарушений",
    "leading.area.incidents": "Рост происшествий",
    "leading.shift": "Сдвинуть нарушения на {lag}",
    "leading.axisNote": "Левая ось — нарушения, правая — происшествия; только завершённые месяцы.",
    "leading.axisNoteShifted":
      "Нарушения сдвинуты вперёд на {lag}: если линии совпадают, аудиты предупреждают о происшествиях заранее.",
    "leading.aria": "Нарушения на аудитах и происшествия по месяцам",

    // Алерты
    "alerts.title": "Сигналы поведенческих аудитов",
    "alerts.description": "По приоритету сигнала; рядом — уровень риска организации по рейтингу",
    "alerts.empty": "Активных сигналов нет",
    "alerts.emptyHint": "Правила не нашли отклонений за последние 30 дней.",
    "alerts.showAll": "Показать все ({count})",
    "alerts.showLess": "Свернуть",


    // Рейтинг
    "rating.title": "Рейтинг организаций по индексу риска",
    "rating.description": "Индекс за 12 мес., 50 — уровень медианной организации. Нажмите на строку, чтобы увидеть, из чего он складывается.",
    "rating.col.trend": "Нарушения, 3 мес.",
    "rating.trendTitle": "Изменение числа нарушений за последние 3 мес. к предыдущим 3 мес.",
    "rating.empty": "Рейтинг появится, когда будут загружены происшествия и аудиты.",

    // Разложение индекса
    "sheet.indexOf": "{value} из 100",
    "sheet.explain":
      "Индекс сравнивает организацию с медианной по предприятию: 50 — как у медианной, 100 — вдвое хуже по всем факторам.",
    "sheet.factorsTitle": "Из чего складывается индекс",
    "sheet.weight": "вес {pct}",
    "sheet.points": {
      one: "{value} балл",
      few: "{value} балла",
      many: "{value} баллов",
      other: "{value} балла",
    },
    "sheet.ratioAbove": "в {x} раза выше медианы",
    "sheet.ratioBelow": "в {x} раза ниже медианы",
    "sheet.ratioEqual": "на уровне медианы",
    "sheet.ratioNone": "случаев не было",
    "sheet.factsTitle": "Показатели за 12 мес.",
    "sheet.fact.incidents": "Происшествия",
    "sheet.fact.violations": "Нарушения на аудитах",
    "sheet.fact.overdue": "Просроченные устранения",
    "sheet.fact.trend": "Нарушения за 3 мес. к предыдущим 3",
    "sheet.openAudits": "Открыть поведенческие аудиты",
    "factor.severity": "Тяжесть происшествий за 12 мес.",
    "factor.violations": "Нарушения на аудитах за 12 мес.",
    "factor.overdue": "Доля просроченных устранений",
    "factor.trend": "Рост нарушений за последние 3 мес.",

    // Прогноз
    "forecast.title": "Прогноз происшествий",
    "forecast.description": "Факт за 24 мес. и прогноз на {months} мес., интервал 80 %",
    "forecast.accuracy":
      "Точность на истории: ошибка в среднем ±{mae} происшествия в месяц (проверка на последних {months} мес.).",
    "forecast.aria": "Происшествия по месяцам: факт и прогноз",
  },
  kk: {
    title: "Қауіпсіздікке шолу",
    asOf: "{date} жағдайы бойынша деректер",

    "briefing.button": "Директорға брифинг",
    "briefing.title": "Директорға брифинг",
    "briefing.subtitle": "Апталық шолу: ЖИ оны ағымдағы деректер бойынша жасайды",
    "briefing.period": "Кезең: {period}",
    "briefing.loading": "ЖИ брифинг дайындап жатыр…",
    "briefing.loadingHint": "Әдетте бұл 20–60 секунд алады.",
    "briefing.empty": "ЖИ бос жауап қайтарды. Брифингті қайта жасап көріңіз.",
    "briefing.copied": "Брифинг көшірілді",
    "briefing.copyFailed": "Мәтінді көшіру мүмкін болмады",
    "briefing.regenerate": "Қайта жасау",

    "attention.title": "Назар аударуды қажет етеді",
    "attention.calmTitle": "Шұғыл ескертулер жоқ",
    "attention.riskOrgs": "Тәуекел деңгейі жоғары немесе сыни: {names} ({total} ұйымның ішінде {count}).",
    "attention.noRiskOrgs": "Тәуекел деңгейі жоғары немесе сыни ұйымдар жоқ.",
    "attention.calmAlerts": "Соңғы 30 күндегі аудит ескертулері шұғыл шараларды қажет етпейді.",
    "attention.priorityLabel": "Басымдық бойынша ескертулер",
    "attention.riskLabel": "Тәуекел деңгейі бойынша ұйымдар",
    "attention.noSignals": "жоқ",


    "kpi.incidents12m": "12 айдағы оқиғалар",
    "kpi.accidents12m": "12 айдағы жазатайым оқиғалар",
    "kpi.vsPrev12m": "алдыңғы 12 аймен салыстырғанда",
    "kpi.prevValue": "бір жыл бұрын — {value}",
    "kpi.forecast3m": "3 айға болжам",
    "kpi.forecastHint": "аралық {lower}–{upper} · {period}",
    "kpi.overdue": "Мерзімі өткен жоюлар",
    "kpi.ofOpen": "ашық {total} ішінен",
    "kpi.overdueHint": "12 айдағы аудит бұзушылықтары",

    "leading.headline":
      "Аудиттердегі бұзушылықтардың өсуі оқиғалардың өсуінен {lag} бұрын басталады, байланыс {strength} (r\u00a0=\u00a0{r}).",
    "leading.weak":
      "Аудит бұзушылықтары мен оқиғалар арасында тұрақты байланыс әзірге байқалмайды (r\u00a0=\u00a0{r}). Әдетте ол аудиттер тұрақты өткізілетін 1–2 жылдық тарихта көрінеді.",
    "leading.unavailable":
      "Есептеу үшін оқиғалар да, кемінде 12 айлық тарихы бар мінез-құлық аудиттері де қажет.",
    "leading.stat.lag": "Озу уақыты",
    "leading.stat.link": "Байланыс",
    "leading.stat.history": "Тарих",
    "leading.series.violations": "Аудиттердегі бұзушылықтар",
    "leading.series.violationsShifted": "Аудиттердегі бұзушылықтар, {lag} ығысу",
    "leading.series.incidents": "Оқиғалар",
    "leading.area.violations": "Бұзушылықтардың күрт өсуі",
    "leading.area.incidents": "Оқиғалардың өсуі",
    "leading.shift": "Бұзушылықтарды {lag} ығыстыру",
    "leading.axisNote": "Сол жақ ось — бұзушылықтар, оң жақ — оқиғалар; тек аяқталған айлар.",
    "leading.axisNoteShifted":
      "Бұзушылықтар {lag} алға ығыстырылды: сызықтар сәйкес келсе, аудиттер оқиғалар туралы алдын ала ескертеді.",
    "leading.aria": "Айлар бойынша аудиттердегі бұзушылықтар мен оқиғалар",

    "alerts.title": "Мінез-құлық аудиттерінің ескертулері",
    "alerts.description": "Ескерту басымдығы бойынша; жанында — рейтинг бойынша ұйымның тәуекел деңгейі",
    "alerts.empty": "Белсенді ескертулер жоқ",
    "alerts.emptyHint": "Соңғы 30 күнде ережелер ауытқу таппады.",
    "alerts.showAll": "Барлығын көрсету ({count})",
    "alerts.showLess": "Жасыру",


    "rating.title": "Ұйымдардың тәуекел индексі бойынша рейтингі",
    "rating.description": "12 айлық индекс, 50 — медианалық ұйымның деңгейі. Индекс неден құралатынын көру үшін жолды басыңыз.",
    "rating.col.trend": "Бұзушылықтар, 3 ай",
    "rating.trendTitle": "Соңғы 3 айдағы бұзушылықтар санының алдыңғы 3 аймен салыстырғандағы өзгерісі",
    "rating.empty": "Рейтинг оқиғалар мен аудиттер жүктелгеннен кейін пайда болады.",

    "sheet.indexOf": "100-ден {value}",
    "sheet.explain":
      "Индекс ұйымды кәсіпорын бойынша медианалық ұйыммен салыстырады: 50 — медианалықпен бірдей, 100 — барлық фактор бойынша екі есе нашар.",
    "sheet.factorsTitle": "Индекс неден құралады",
    "sheet.weight": "салмағы {pct}",
    "sheet.points": { other: "{value} балл" },
    "sheet.ratioAbove": "медианадан {x} есе жоғары",
    "sheet.ratioBelow": "медианадан {x} есе төмен",
    "sheet.ratioEqual": "медиана деңгейінде",
    "sheet.ratioNone": "жағдайлар болмаған",
    "sheet.factsTitle": "12 айдағы көрсеткіштер",
    "sheet.fact.incidents": "Оқиғалар",
    "sheet.fact.violations": "Аудиттердегі бұзушылықтар",
    "sheet.fact.overdue": "Мерзімі өткен жоюлар",
    "sheet.fact.trend": "3 айдағы бұзушылықтар алдыңғы 3 аймен салыстырғанда",
    "sheet.openAudits": "Мінез-құлық аудиттерін ашу",
    "factor.severity": "12 айдағы оқиғалардың ауырлығы",
    "factor.violations": "12 айдағы аудит бұзушылықтары",
    "factor.overdue": "Мерзімі өткен жоюлардың үлесі",
    "factor.trend": "Соңғы 3 айдағы бұзушылықтардың өсуі",

    "forecast.title": "Оқиғалар болжамы",
    "forecast.description": "24 айлық нақты деректер және {months} айға болжам, 80 % аралық",
    "forecast.accuracy":
      "Тарих бойынша дәлдік: қателік орта есеппен айына ±{mae} оқиға (соңғы {months} айда тексерілді).",
    "forecast.aria": "Айлар бойынша оқиғалар: нақты деректер және болжам",
  },
});
