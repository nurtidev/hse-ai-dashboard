import { defineDict } from "../types";

/**
 * Страница «Поведенческие аудиты (/korgau)». Ключи без префикса неймспейса:
 * здесь "title" → в коде t("audits.title") или useT("audits")("title").
 * Русский — эталон ключей; в kk те же ключи, пропущенный перевод откатывается на русский.
 */
export default defineDict({
  ru: {
    title: "Поведенческие аудиты",
    subtitle:
      "Карты наблюдений: нарушения и хорошие практики, устранение, риск организаций и сигналы, которые опережают происшествия",
    asOf: "данные на {date}",

    // KPI
    "kpi.observations": "Наблюдения за 12 мес.",
    "kpi.observationsHint": "по картам наблюдений",
    "kpi.violations": "Нарушения за 12 мес.",
    "kpi.violationsHint": "{share} от всех наблюдений",
    "kpi.goodShare": "Доля хороших практик",
    "kpi.goodHint": "Хороших практик: {count}",
    "kpi.overdue": "Просроченные устранения",
    "kpi.overdueHint": "{share} от всех нарушений",
    "kpi.growth3m": "Рост нарушений за 3 мес.",
    "kpi.growthHint": "{current} против {previous} · {period}",

    // Динамика
    "dynamics.title": "Динамика нарушений",
    "dynamics.subtitle": "По месяцам за последние {months}",
    "dynamics.aria": "Число нарушений на поведенческих аудитах по месяцам",

    // Статусы устранения
    "status.title": "Статусы устранения",
    "status.subtitle": "Нарушения за 12 мес.",
    "status.aria": "Доли нарушений по статусу устранения",

    // Категории
    "categories.title": "Категории нарушений",
    "categories.subtitle": "Самые частые за 12 мес.",

    // Рейтинг
    "rating.title": "Рейтинг организаций по индексу риска",
    "rating.subtitle":
      "Все показатели — за 12 мес., тренд — последние 3 мес. к предыдущим 3. Индекс 0–100 относительно медианы: 50 — уровень типичной организации, 100 — вдвое хуже медианы по всем факторам. Нажмите на строку, чтобы открыть паспорт организации.",
    "rating.col.incidents": "Происшествия",
    "rating.col.violations": "Нарушения",
    "rating.col.overdue": "Просрочено",
    "rating.col.trend": "Нарушения, 3 мес.",
    "rating.empty": "Нет организаций для расчёта рейтинга.",

    // Паспорт организации
    "passport.title": "Паспорт организации",
    "passport.indexCaption": "Индекс риска за 12 мес.",
    "passport.decomposition": "Из чего складывается индекс",
    "passport.decompositionHint":
      "Вклад каждого фактора в баллах. У медианной организации фактор даёт половину своего веса, в сумме 50.",
    "passport.factor.severity": "Тяжесть происшествий за 12 мес.",
    "passport.factor.violations": "Нарушения на аудитах за 12 мес.",
    "passport.factor.overdue": "Доля просроченных устранений",
    "passport.factor.trend": "Рост нарушений за последние 3 мес.",
    "passport.factor.ratio": "×{ratio} к медиане",
    "passport.factor.weight": "вес {weight}",
    "passport.factor.median": "Отметка — вклад медианной организации",
    "passport.points": {
      one: "{count} балл",
      few: "{count} балла",
      many: "{count} баллов",
      other: "{count} балла",
    },
    "passport.metrics": "Показатели",
    "passport.incidents12m": "Происшествия за 12 мес.",
    "passport.violations12m": "Нарушения за 12 мес.",
    "passport.overdue": "Просроченные устранения",
    "passport.overdueHint": "{share} от нарушений",
    "passport.trend3m": "Нарушения за 3 мес.",
    "passport.trend3mHint": "к предыдущим 3 мес.",
    "passport.incidents3m": "Происшествия за 3 мес.",
    "passport.forecast30d": "Ожидается за 30 дней",
    "passport.forecast30dHint": "по среднему за 3 мес.",
    "passport.topViolations": "Частые нарушения",
    "passport.topViolationsHint": "За весь период наблюдений",
    "passport.actions": "Первоочередные меры",
    "passport.action.unresolved": "Устранить нарушения, зафиксированные за последние 30 дней: {count}",
    "passport.action.topCategory": "Провести целевой инструктаж по теме «{category}» — самое частое нарушение",
    "passport.action.keep": "Поддерживать текущий уровень соблюдения требований",

    // Сигналы
    "alerts.title": "Сигналы",
    "alerts.subtitle":
      "Приоритет сигнала — насколько срочно реагировать. Уровень риска организации — из рейтинга за 12 мес.",
    "alerts.count": {
      one: "{count} сигнал",
      few: "{count} сигнала",
      many: "{count} сигналов",
      other: "{count} сигнала",
    },
    "alerts.showEvidence": "Доказательства ({count})",
    "alerts.hideEvidence": "Скрыть доказательства",
    "alerts.evidenceTitle": "Наблюдения, на которых основан сигнал",
    "alerts.empty": "Активных сигналов нет",
    "alerts.emptyHint": "Правила не выявили отклонений за последние 30 дней.",

    // Опережающий индикатор
    "leading.subtitle": "Нарушения на аудитах опережают происшествия на {lag}: корреляция {r}, {strength}, по {months}",
    "leading.violations": "Нарушения на аудитах",
    "leading.incidentsShifted": "Происшествия через {lag}",
    "leading.signalZone": "Сигнал на {lag} вперёд",
    "leading.note":
      "По оси — месяц нарушений. Происшествия сдвинуты на {lag} назад, поэтому совпадение пиков означает, что рост нарушений предупреждал о росте происшествий.",
    "leading.aria": "Нарушения на аудитах и происшествия со сдвигом по месяцам",
    "leading.unavailable": "Недостаточно данных, чтобы рассчитать опережающий индикатор.",
  },
  kk: {
    title: "Мінез-құлық аудиттері",
    subtitle:
      "Бақылау карталары: бұзушылықтар мен озық тәжірибелер, жою барысы, ұйымдардың тәуекелі және оқиғалардан бұрын пайда болатын белгілер",
    asOf: "{date} жағдайы бойынша деректер",

    "kpi.observations": "12 айдағы бақылаулар",
    "kpi.observationsHint": "бақылау карталары бойынша",
    "kpi.violations": "12 айдағы бұзушылықтар",
    "kpi.violationsHint": "барлық бақылаулардың {share}",
    "kpi.goodShare": "Озық тәжірибелер үлесі",
    "kpi.goodHint": "Озық тәжірибелер: {count}",
    "kpi.overdue": "Мерзімі өткен жоюлар",
    "kpi.overdueHint": "барлық бұзушылықтардың {share}",
    "kpi.growth3m": "3 айдағы бұзушылықтар өсімі",
    "kpi.growthHint": "{current}, алдыңғы 3 айда {previous} · {period}",

    "dynamics.title": "Бұзушылықтар серпіні",
    "dynamics.subtitle": "Соңғы {months} бойынша айлар бөлінісінде",
    "dynamics.aria": "Мінез-құлық аудиттеріндегі бұзушылықтардың айлар бойынша саны",

    "status.title": "Жою мәртебелері",
    "status.subtitle": "12 айдағы бұзушылықтар",
    "status.aria": "Бұзушылықтардың жою мәртебесі бойынша үлестері",

    "categories.title": "Бұзушылық санаттары",
    "categories.subtitle": "12 айдағы ең жиі кездесетіндері",

    "rating.title": "Ұйымдардың тәуекел индексі бойынша рейтингі",
    "rating.subtitle":
      "Барлық көрсеткіштер — 12 айда, серпін — соңғы 3 ай алдыңғы 3 аймен салыстырғанда. 0–100 индексі медианаға қатысты: 50 — әдеттегі ұйымның деңгейі, 100 — барлық факторлар бойынша медианадан екі есе нашар. Ұйым төлқұжатын ашу үшін жолды басыңыз.",
    "rating.col.incidents": "Оқиғалар",
    "rating.col.violations": "Бұзушылықтар",
    "rating.col.overdue": "Мерзімі өткен",
    "rating.col.trend": "Бұзушылықтар, 3 ай",
    "rating.empty": "Рейтингті есептеуге ұйымдар жоқ.",

    "passport.title": "Ұйым төлқұжаты",
    "passport.indexCaption": "12 айдағы тәуекел индексі",
    "passport.decomposition": "Индекс неден құралады",
    "passport.decompositionHint":
      "Әр фактордың үлесі балмен. Медианалық ұйымда фактор өз салмағының жартысын береді, жиыны 50.",
    "passport.factor.severity": "12 айдағы оқиғалардың ауырлығы",
    "passport.factor.violations": "12 айдағы аудиттердегі бұзушылықтар",
    "passport.factor.overdue": "Мерзімі өткен жоюлардың үлесі",
    "passport.factor.trend": "Соңғы 3 айдағы бұзушылықтар өсімі",
    "passport.factor.ratio": "медианаға қатысты ×{ratio}",
    "passport.factor.weight": "салмағы {weight}",
    "passport.factor.median": "Белгі — медианалық ұйымның үлесі",
    "passport.points": { other: "{count} балл" },
    "passport.metrics": "Көрсеткіштер",
    "passport.incidents12m": "12 айдағы оқиғалар",
    "passport.violations12m": "12 айдағы бұзушылықтар",
    "passport.overdue": "Мерзімі өткен жоюлар",
    "passport.overdueHint": "бұзушылықтардың {share}",
    "passport.trend3m": "3 айдағы бұзушылықтар",
    "passport.trend3mHint": "алдыңғы 3 аймен салыстырғанда",
    "passport.incidents3m": "3 айдағы оқиғалар",
    "passport.forecast30d": "30 күнде күтіледі",
    "passport.forecast30dHint": "3 айдың орташасы бойынша",
    "passport.topViolations": "Жиі кездесетін бұзушылықтар",
    "passport.topViolationsHint": "Бүкіл бақылау кезеңінде",
    "passport.actions": "Бірінші кезектегі шаралар",
    "passport.action.unresolved": "Соңғы 30 күнде тіркелген бұзушылықтарды жою: {count}",
    "passport.action.topCategory": "«{category}» тақырыбы бойынша мақсатты нұсқама өткізу — ең жиі бұзушылық",
    "passport.action.keep": "Талаптарды сақтаудың қазіргі деңгейін ұстап тұру",

    "alerts.title": "Ескертулер",
    "alerts.subtitle":
      "Ескертудің басымдығы — қаншалықты шұғыл әрекет ету керек. Ұйымның тәуекел деңгейі — 12 айлық рейтингтен.",
    "alerts.count": { other: "{count} ескерту" },
    "alerts.showEvidence": "Дәлелдер ({count})",
    "alerts.hideEvidence": "Дәлелдерді жасыру",
    "alerts.evidenceTitle": "Белгі негізделген бақылаулар",
    "alerts.empty": "Белсенді ескертулер жоқ",
    "alerts.emptyHint": "Ережелер соңғы 30 күнде ауытқу анықтаған жоқ.",

    "leading.subtitle": "Аудиттердегі бұзушылықтар оқиғалардан {lag} озады: корреляция {r}, {strength}, {months} бойынша",
    "leading.violations": "Аудиттердегі бұзушылықтар",
    "leading.incidentsShifted": "{lag} кейінгі оқиғалар",
    "leading.signalZone": "{lag} алдағы белгі",
    "leading.note":
      "Ось бойында — бұзушылықтар айы. Оқиғалар {lag} артқа жылжытылған, сондықтан шыңдардың сәйкес келуі бұзушылықтардың өсуі оқиғалардың өсуін алдын ала көрсеткенін білдіреді.",
    "leading.aria": "Аудиттердегі бұзушылықтар мен айлар бойынша жылжытылған оқиғалар",
    "leading.unavailable": "Озық индикаторды есептеуге деректер жеткіліксіз.",
  },
});
