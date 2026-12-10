# HSE AI Dashboard: дизайн-система (фаза 1)

Инструкция для тех, кто переделывает страницы. Продукт показывают директору по охране труда
и промышленной безопасности, а в каталоге Industry 4.0 — на видео. Интерфейс должен выглядеть
как корпоративный B2B: плотно, спокойно, белые карточки на сером фоне.

**Общие файлы не трогаем.** Правка страницы — это `app/<route>/page.tsx` (и при необходимости
`app/<route>/_components/*`) плюс свой словарь `lib/i18n/dict/<namespace>.ts`.
Если в общем компоненте чего-то не хватает, не правьте его: соберите нужное локально на странице
и напишите об этом в отчёте.

| Страница | Маршрут | Неймспейс словаря |
|---|---|---|
| Обзор | `/` | `overview` |
| Происшествия | `/incidents` | `incidents` |
| Поведенческие аудиты | `/korgau` | `audits` |
| ИИ-следователь | `/investigate` | `investigate` |
| Рекомендации | `/recommendations` | `recommendations` |
| ИИ-аналитик | `/chat` | `chat` |
| Эффект от внедрения | `/kpi` | `kpi` |
| Отчёт PDF | `/report` | `report` |
| Telegram-рассылка | `/telegram` | `telegram` |
| Данные | `/data` | `data` |

## Каркас

`app/layout.tsx` подключает `AppShell`: сайдбар, верхнюю панель с названием раздела, источником
данных, RU/KK и темой. Страница рендерит **только содержимое**: без своего фона, `min-h-screen`,
внешних отступов и `max-w`. Контейнер уже даёт отступы и `gap-5` между блоками. Корень страницы —
фрагмент `<>…</>` или `<div className="flex flex-col gap-5">`.

Скелет страницы:

```tsx
"use client";
export default function IncidentsPage() {
  const t = useT("incidents");
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} actions={…} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{/* KpiStat × 4 */}</div>
      <div className="grid gap-3 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" … />
        <SectionCard title={…}>…</SectionCard>
      </div>
    </>
  );
}
```

Сетка: между карточками `gap-3` (12px), между крупными блоками `gap-5` (каркас). Всё кратно 4px.
Адаптивность до 360px: сетки `grid` с брейкпоинтами `sm:` / `lg:` / `xl:`, у таблиц горизонтальный скролл.

## Цвета (токены)

Hex-цвета есть **только** в `app/globals.css`. На страницах используйте классы Tailwind из токенов,
в Recharts — константы из `lib/chart.tsx` (`CHART.*`), в крайнем случае `var(--…)`.

| Токен (класс) | Когда |
|---|---|
| `bg-background` | фон приложения (серый). Страница его не задаёт |
| `bg-card`, `border` | карточки. Используйте `SectionCard` / `ChartCard`, а не свои обёртки |
| `text-foreground` / `text-muted-foreground` / `text-subtle-foreground` | основной / вторичный / третичный текст |
| `bg-brand`, `text-brand`, `bg-brand-muted`, `text-brand-strong` | акценты, ссылки, активная навигация, основная кнопка (`<Button>` = brand) |
| `bg-risk-{critical,high,medium,low}` (+ `-muted`, `-foreground`) | **только уровни риска.** Обычно через `<RiskBadge>`, в графиках через `CHART.risk.*` |
| `bg-status-resolved` (+ `-muted`, `-foreground`) | **только статус «Устранено».** Через `<StatusBadge status="resolved">` |
| `text-destructive` | ошибки и ухудшение показателя (дельта «хуже» в `KpiStat`) |
| `--chart-1..5` (`CHART.series`) | серии графиков. 1 — нейтральная (факт), 2 — бренд (прогноз, второй ряд), 3–5 — дополнительные. Красного и оранжевого в серии нет |

Правила:
- Красный, оранжевый и жёлтый — только для уровней риска. Тип происшествия, организацию,
  категорию не красим цветами риска.
- Зелёный — только «Устранено». Улучшение KPI показываем цветом `text-brand`, не зелёным.
- Акцентов мало: одна основная кнопка (brand) на экран, остальные — `variant="outline"` или `"ghost"`.
- Без градиентов, свечения, теней крупнее `shadow-xs`/`shadow-sm`, неоновых цветов.
- Радиус 8px (`rounded-lg`) у карточек, полей и кнопок, `rounded-full` — у бейджей.
- Фирменный цвет пока условный (петроль). Палитру выберут позже, она меняется правкой
  `--brand*` в `globals.css`. Поэтому нигде не завязывайтесь на конкретный оттенок.

## Типографика

Inter (latin + cyrillic + cyrillic-ext, казахские буквы на месте). Заголовок страницы — `PageHeader`
(24px), заголовок карточки — 15px semibold (в `SectionCard`), основной текст 13–14px, подписи 12px.
**Числа размечаются `tabular-nums`**: в `KpiStat`, `DataTable` (колонки `align: "right"`) и тултипах
это уже сделано, в своих блоках добавляйте класс сами. Глобально он не включён, потому что в Inter
расширяет дефис.

## Компоненты

Импорт: `import { … } from "@/components/hse"`; shadcn — из `@/components/ui/*`; иконки — только
`lucide-react` (`aria-hidden="true"` у декоративных).

### PageHeader
```tsx
<PageHeader
  eyebrow={`${company} · ${t("common.word.date")} ${f.date(asOf)}`}   // необязательно
  title={t("title")}
  description={t("subtitle")}
  actions={<Button onClick={…}><FileText />{t("briefing")}</Button>}
/>
```

### KpiStat
```tsx
<KpiStat
  label={t("kpi.incidents12m")}
  value={219}                                   // число → форматируется само; или строка f.money(…)
  unit="%"                                      // необязательно
  delta={{ value: 12, kind: "percent", good: "down", label: t("kpi.vsPrev12m") }}
  hint={t("kpi.lastYear", { count: 6 })}
  sparkline={[5, 8, 6, 9, 12]}                  // необязательно
/>
```
`good`: `"down"` — рост плохой (происшествия, нарушения, просрочки), `"up"` — рост хороший,
`"neutral"` — без оценки. «Хуже» показывается `text-destructive`, «лучше» — `text-brand`; скринридер
слышит «хуже»/«лучше». Ряд KPI: `<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">`.
Пока данные грузятся — `<KpiRowSkeleton count={4} />`.

### RiskBadge, StatusBadge, lib/risk.ts
```tsx
<RiskBadge level={alert.level} />            // "CRITICAL" | "high" | «Критический» | 72 — всё понимает
<RiskBadge level={org.risk_index} label={`${t(riskLabelKey(normalizeRisk(org.risk_index)))} · ${org.risk_index}`} />
<RiskBadge level="medium" variant="dot" />   // для плотных таблиц
<StatusBadge status="resolved" />            // resolved | open | inProgress | overdue
```
`normalizeRisk(v): RiskLevel | null`, `riskLevelFromIndex(n)` (пороги 80/60/40, как в бэкенде),
`riskLabelKey(level)` → ключ для `t()`, `riskRank(level)` для сортировки, `riskColorVar(level)` для SVG.
Подпись уровня **никогда** не берите из ответа API (`label`, `risk_level`): только `t(riskLabelKey(…))`,
иначе в KK останется русский.

### SectionCard
```tsx
<SectionCard title={t("alerts.title")} description={…} actions={<Link …>{t("common.action.showAll")}</Link>}>
  …
</SectionCard>
<SectionCard title={t("rating.title")} flush>   {/* flush — таблица во всю ширину */}
  <DataTable … />
</SectionCard>
```

### ChartCard + lib/chart.tsx
```tsx
const config = {
  actual:    { label: t("common.chart.actual"),   color: CHART.neutral },
  predicted: { label: t("common.chart.forecast"), color: CHART.brand },
} satisfies ChartConfig;

<ChartCard
  title={t("forecast.title")}
  description={t("forecast.subtitle")}
  config={config}
  height={260}
  loading={loading} error={error} onRetry={refetch} empty={!rows.length}
  legend={<>
    <LegendItem color={CHART.neutral} label={t("common.chart.actual")} />
    <LegendItem color={CHART.brand} dashed label={t("common.chart.forecast")} />
    <LegendItem color={CHART.band} area label={t("common.chart.interval")} />
  </>}
>
  <ComposedChart data={bridgeForecast(rows, keys)} {...chartMargins}>
    <CartesianGrid {...gridProps} />
    <XAxis dataKey="date" {...xAxisProps} tickFormatter={(v) => f.month(v)} />
    <YAxis {...yAxisProps} />
    <ChartTooltip {...tooltipProps}
      content={<ChartTooltipContent labelFormatter={(_, p) => f.month(p?.[0]?.payload?.date, "long")} />} />
    {incompleteMonthArea({ from: "2026-11", to: "2026-12" })}
    {forecastSeries({ actualKey: "actual", forecastKey: "predicted", lowerKey: "lower", upperKey: "upper" })}
  </ComposedChart>
</ChartCard>
```
- `ChartTooltip`, `ChartTooltipContent` — из `@/components/ui/chart`. Работают только внутри `ChartCard`.
- **Каждой серии** (`Line`, `Bar`, `Area`, `Pie`) передавайте `{...noAnimation}`. Анимации графиков запрещены.
- `bridgeForecast(rows, keys)` стыкует пунктир прогноза с последней точкой факта.
- `forecastSeries(keys)` рисует факт сплошной линией, прогноз пунктиром и коридор. Возвращает массив серий.
- `incompleteMonthArea({ from, to })` штрихует отрезок незавершённого месяца (узор уже в каркасе).
- Столбцы: `<Bar dataKey="count" fill={CHART.neutral} radius={[3, 3, 0, 0]} {...noAnimation} />`,
  тултип — `{...barTooltipProps}`.
- Цвета по уровню риска — `CHART.risk.high` и т.п., только когда ось/серия и есть уровень риска.

### DataTable (@tanstack/react-table v8)
```tsx
const columns: ColumnDef<Org>[] = [
  { accessorKey: "name", header: t("common.word.organization") },
  { accessorKey: "incidents", header: t("common.word.incidents"), meta: { align: "right" },
    cell: (c) => f.number(c.getValue<number>()) },
  { accessorKey: "risk_index", header: t("common.risk.index"), meta: { align: "right" } },
  { id: "level", accessorFn: (r) => riskRank(normalizeRisk(r.level)), header: t("common.risk.level"),
    cell: (c) => <RiskBadge level={c.row.original.level} /> },
];
<DataTable columns={columns} data={rows} loading={loading} searchable
  initialSort={[{ id: "risk_index", desc: true }]} onRowClick={(r) => …} pageSize={20} maxHeight={480} />
```
Сортировка — клик по заголовку (`enableSorting: false`, чтобы выключить). Числа — `meta.align: "right"`.
Поиск — по текстовым колонкам. `columns` объявляйте внутри компонента (заголовки зависят от `t`) или через `useMemo`.

### Состояния
- Загрузка: **только скелетоны**, без спиннеров и текста «Загрузка…»: `KpiRowSkeleton`,
  `ChartSkeleton` (его покажет сам `ChartCard` при `loading`), `TableSkeleton` (сам `DataTable`
  при `loading`), `<Skeleton className="h-4 w-40" />` из `@/components/ui/skeleton` для прочего.
- Ошибка: `<ErrorState error={error} onRetry={refetch} />` (`compact` внутри карточки). Текст
  подбирается по ошибке; для ИИ-эндпоинтов передайте `description={t("common.error.ai")}`.
- Пусто: `<EmptyState title=… description=… action=… />`. Если у предприятия нет данных, ссылайтесь на `/data`.
- Долгие действия ИИ (генерация, расследование): кнопка `disabled` + скелетон в месте результата.
  Тосты: `import { toast } from "sonner"` → `toast.success(t("…"))`.

### Markdown
```tsx
<Markdown>{answer}</Markdown>   // ответы ИИ-аналитика, брифинг, расследование
```

### Данные: lib/api.ts
```tsx
const { locale } = useLocale();
const { data, error, loading, refreshing, refetch } = useApi<Kpi>("/api/kpi/");
const { data: recs } = useApi<Recs>(withQuery("/api/recommendations/", { lang: locale }));
const res = await apiPost<ChatReply>("/api/chat/", { message, history, lang: locale });
<a href={apiUrl("/api/data/template/incidents")}>…</a>
```
- `useApi(null)` не делает запрос (ждёт параметров). При смене набора данных (`hse-dataset-changed`)
  `useApi` перезапрашивает сам, свои слушатели не нужны.
- ИИ-эндпоинты принимают `lang=ru|kk`: всегда передавайте текущую локаль.
- После смены набора или профиля на странице `/data`: `window.dispatchEvent(new Event(DATASET_CHANGED_EVENT))`
  и `PROFILE_CHANGED_EVENT` из `lib/api`. Сайдбар и бейдж в шапке обновятся сами.
- Название предприятия: `useCompany()` из `@/components/shell/DataSourceProvider` (старый путь
  `@/components/useCompany` тоже работает). Полный статус: `useDataSource()`.

## i18n (RU / KK)

**Все строки интерфейса — через `t()`.** Русский — эталон, казахский обязателен для каждого ключа
(если его нет, покажется русский, но так оставлять нельзя).

Добавить ключ: откройте `lib/i18n/dict/<ваш неймспейс>.ts` и добавьте ключ в `ru` и в `kk`.
Ключи плоские, точки внутри для группировки:

```ts
export default defineDict({
  ru: {
    title: "Происшествия",
    "kpi.total": "Всего за 12 мес.",
    "forecast.subtitle": "Прогноз на {months} мес., интервал 80%",
    "alerts.count": { one: "{count} алерт", few: "{count} алерта", many: "{count} алертов", other: "{count} алерта" },
  },
  kk: {
    title: "Оқиғалар",
    "kpi.total": "12 айдағы барлығы",
    "forecast.subtitle": "{months} айға болжам, 80% аралық",
    "alerts.count": { other: "{count} ескерту" },
  },
});
```
Регистрировать ничего не нужно: реестр `lib/i18n/dictionaries.ts` уже импортирует все 12 файлов.
Лишний ключ в `kk` и несуществующий ключ в `t()` — ошибки TypeScript.

В коде:
```tsx
const t = useT("incidents");   // ключи своего неймспейса: t("title"), t("forecast.subtitle", { months: 6 })
const tc = useT();             // полные ключи: tc("common.risk.high"), tc("common.count.incidents", { count })
const f = useFormat();         // f.number, f.percent, f.money, f.date, f.dateLong, f.month, f.monthName
const { locale } = useLocale();
```
- Множественное число: `{ one, few, many, other }`, форма выбирается по `vars.count` (можно передать уже
  отформатированное `f.number(n)`). В казахском после числительного форма одна, хватает `other`.
- Числа и даты — только через `useFormat()` / `lib/format.ts`: никаких `toLocaleString()`,
  `toFixed()` в разметке, `new Date().toLocaleDateString()`. Месяцы на осях — `f.month(v)` («мар 2026» / «нау 2026»).
- В `common` уже есть: навигация, действия (`action.*`), общие слова (`word.*`), уровни риска
  (`risk.*`), статусы, дельты, подписи графиков (`chart.*`), таблицы, ошибки, пустые состояния, счётные формы.
- Казахская терминология: еңбекті қорғау (охрана труда), өнеркәсіптік қауіпсіздік (промбезопасность),
  оқиға (происшествие), жазатайым оқиға (несчастный случай), бақылау картасы (карта наблюдения),
  мінез-құлық аудиті (поведенческий аудит), бұзушылық (нарушение), тәуекел (риск), тәуекел индексі,
  болжам (прогноз), ұсыным (рекомендация), ескерту (алерт), ұйым (организация), ЖИ (ИИ), жойылды (устранено).
- Данные из API (названия организаций, типов, описания) не переводим; уровни риска и статусы
  переводим всегда.

## Запреты

1. Никаких hex/rgb/hsl в страницах и `style={{ color: "#…" }}`: только токены.
2. Никаких эмодзи и юникод-значков вместо иконок (⚠ ✓ ✦ ₸-как-иконка ↓ → ●). Иконки — `lucide-react`.
   Стрелку в тексте ссылки тоже заменяйте иконкой `ChevronRight`/`ArrowRight`.
3. Никаких технических имён в интерфейсе: `org_02`, `risk_index`, `CRITICAL`, `near_miss`, названия
   полей CSV, английские коды. Показываем человеческие подписи через `t()` и данные.
4. Без анимаций графиков (`noAnimation`), без `animate-*` на контенте, без `transition-all` на крупных блоках.
5. Скелетоны вместо спиннеров и текста «Загрузка…».
6. Никогда не писать «Коргау» в интерфейсе: только «Поведенческие аудиты» / «Мінез-құлық аудиттері».
   Пути `/api/korgau/*` и маршрут `/korgau` остаются.
7. Нефункциональных контролов не добавлять: глобального фильтра периода в API нет, кнопок-заглушек не делаем.
8. «AI» в интерфейсе пишем как «ИИ» (рус.) / «ЖИ» (каз.).
