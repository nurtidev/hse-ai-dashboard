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

    // Приоритет сигнала (срочность алерта — не уровень риска)
    "priority.label": "Приоритет: {level}",
    "priority.critical": "критический",
    "priority.high": "высокий",
    "priority.medium": "средний",
    "priority.low": "низкий",
    "priority.chip.critical": "Критический",
    "priority.chip.high": "Высокий",
    "priority.chip.medium": "Средний",
    "priority.chip.low": "Низкий",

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
    "leading.title": "Опережающий индикатор",
    "leading.headline":
      "Рост нарушений на аудитах опережает рост происшествий на {lag}, связь {strength} (r\u00a0=\u00a0{r}).",
    "leading.strength.strong": "сильная",
    "leading.strength.moderate": "умеренная",
    "leading.episode":
      "Пример из ваших данных: в {vperiod} нарушения выросли на {pct}, а в {iperiod} происшествий было на {delta} больше обычного.",
    "leading.episodeNoDelta":
      "Пример из ваших данных: в {vperiod} нарушения выросли на {pct}, затем в {iperiod} выросли происшествия.",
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
    "alerts.unresolved": "Не устранено: {count} из {total}",
    "alerts.orgRisk": "Уровень риска организации",
    "alerts.showAll": "Показать все ({count})",
    "alerts.showLess": "Свернуть",

    "alertMsg.spike": "{violations} за 30 дней — в {ratio} раза больше обычного ({norm} в месяц)",
    "alertMsg.spikeNew": "{violations} за 30 дней, хотя в прошлом году нарушений не было",
    "alertMsg.repeat": {
      one: "Нарушения «{category}» повторились {count} раз за 30 дней",
      few: "Нарушения «{category}» повторились {count} раза за 30 дней",
      many: "Нарушения «{category}» повторились {count} раз за 30 дней",
      other: "Нарушения «{category}» повторились {count} раза за 30 дней",
    },
    "alertMsg.growth": "Рост нарушений на {pct} к тому же периоду прошлого года",
    "alertMsg.decline": "Снижение нарушений на {pct} — положительная динамика",
    "alertAction.inspection": "Назначить внеплановую проверку организации в течение 3 рабочих дней",
    "alertAction.briefing": "Провести целевой инструктаж по теме «{category}» до конца недели и проконтролировать устранение",
    "alertAction.audit": "Усилить плановый аудит: чаще проводить проверки в ближайшие 30 дней",
    "alertAction.share": "Задокументировать лучшие практики и поделиться с другими организациями",

    // Рейтинг
    "rating.title": "Рейтинг риска организаций",
    "rating.description": "Индекс за 12 мес., 50 — уровень медианной организации. Нажмите на строку, чтобы увидеть, из чего он складывается.",
    "rating.col.trend": "Нарушения, 3 мес.",
    "rating.trendTitle": "Изменение числа нарушений за последние 3 мес. к предыдущим 3 мес.",
    "rating.median": "Медиана — 50",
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
    "attention.calmTitle": "Шұғыл белгілер жоқ",
    "attention.riskOrgs": "Тәуекел деңгейі жоғары немесе сыни: {names} ({total} ұйымның ішінде {count}).",
    "attention.noRiskOrgs": "Тәуекел деңгейі жоғары немесе сыни ұйымдар жоқ.",
    "attention.calmAlerts": "Соңғы 30 күндегі аудит белгілері шұғыл шараларды қажет етпейді.",
    "attention.priorityLabel": "Басымдық бойынша белгілер",
    "attention.riskLabel": "Тәуекел деңгейі бойынша ұйымдар",
    "attention.noSignals": "жоқ",

    "priority.label": "Басымдығы: {level}",
    "priority.critical": "сыни",
    "priority.high": "жоғары",
    "priority.medium": "орташа",
    "priority.low": "төмен",
    "priority.chip.critical": "Сыни",
    "priority.chip.high": "Жоғары",
    "priority.chip.medium": "Орташа",
    "priority.chip.low": "Төмен",

    "kpi.incidents12m": "12 айдағы оқиғалар",
    "kpi.accidents12m": "12 айдағы жазатайым оқиғалар",
    "kpi.vsPrev12m": "алдыңғы 12 аймен салыстырғанда",
    "kpi.prevValue": "бір жыл бұрын — {value}",
    "kpi.forecast3m": "3 айға болжам",
    "kpi.forecastHint": "аралық {lower}–{upper} · {period}",
    "kpi.overdue": "Жою мерзімі өткен бұзушылықтар",
    "kpi.ofOpen": "ашық {total} ішінен",
    "kpi.overdueHint": "12 айдағы аудит бұзушылықтары",

    "leading.title": "Озық индикатор",
    "leading.headline":
      "Аудиттердегі бұзушылықтардың өсуі оқиғалардың өсуінен {lag} бұрын басталады, байланыс {strength} (r\u00a0=\u00a0{r}).",
    "leading.strength.strong": "күшті",
    "leading.strength.moderate": "орташа",
    "leading.episode":
      "Сіздің деректеріңізден мысал: {vperiod} бұзушылықтар {pct}-ға өсті, ал {iperiod} оқиғалар әдеттегі деңгейден {delta} артық болды.",
    "leading.episodeNoDelta":
      "Сіздің деректеріңізден мысал: {vperiod} бұзушылықтар {pct}-ға өсті, содан кейін {iperiod} оқиғалар көбейді.",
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

    "alerts.title": "Мінез-құлық аудиттерінің белгілері",
    "alerts.description": "Белгі басымдығы бойынша; жанында — рейтинг бойынша ұйымның тәуекел деңгейі",
    "alerts.empty": "Белсенді белгілер жоқ",
    "alerts.emptyHint": "Соңғы 30 күнде ережелер ауытқу таппады.",
    "alerts.unresolved": "Жойылмаған: {total} ішінен {count}",
    "alerts.orgRisk": "Ұйымның тәуекел деңгейі",
    "alerts.showAll": "Барлығын көрсету ({count})",
    "alerts.showLess": "Жасыру",

    "alertMsg.spike": "30 күнде {violations} — әдеттегіден {ratio} есе көп (айына {norm})",
    "alertMsg.spikeNew": "30 күнде {violations}, ал өткен жылы бұзушылықтар болмаған",
    "alertMsg.repeat": { other: "«{category}» бұзушылықтары 30 күнде {count} рет қайталанды" },
    "alertMsg.growth": "Бұзушылықтар өткен жылдың сол кезеңімен салыстырғанда {pct}-ға өсті",
    "alertMsg.decline": "Бұзушылықтар {pct}-ға азайды — оң серпін",
    "alertAction.inspection": "3 жұмыс күні ішінде ұйымға жоспардан тыс тексеру тағайындау",
    "alertAction.briefing": "Апта соңына дейін «{category}» тақырыбы бойынша нысаналы нұсқама өткізіп, жойылуын бақылау",
    "alertAction.audit": "Жоспарлы аудитті күшейту: алдағы 30 күнде тексерулерді жиілету",
    "alertAction.share": "Үздік тәжірибелерді құжаттап, басқа ұйымдармен бөлісу",

    "rating.title": "Ұйымдардың тәуекел рейтингі",
    "rating.description": "12 айлық индекс, 50 — медианалық ұйымның деңгейі. Индекс неден құралатынын көру үшін жолды басыңыз.",
    "rating.col.trend": "Бұзушылықтар, 3 ай",
    "rating.trendTitle": "Соңғы 3 айдағы бұзушылықтар санының алдыңғы 3 аймен салыстырғандағы өзгерісі",
    "rating.median": "Медиана — 50",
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
    "sheet.fact.overdue": "Жою мерзімі өткендер",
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
