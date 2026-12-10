"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;

type Kind = "incidents" | "audits";

interface FileStatus {
  rows: number;
  period: [string, string];
  organizations: number;
}

interface DataStatus {
  dataset: "demo" | "uploaded";
  label: string;
  profile: { company_name: string; industry: string };
  uploaded: { incidents: FileStatus | null; audits: FileStatus | null };
  demo: { incidents: FileStatus | null; audits: FileStatus | null };
}

interface UploadReport {
  rows_in_file: number;
  rows_loaded: number;
  skipped_bad_date: number;
  columns: Record<string, string>;
  unknown_types?: string[];
  period: [string, string] | null;
  organizations: number;
}

const FIELD_LABELS: Record<string, string> = {
  date: "Дата",
  time: "Время",
  type: "Вид происшествия",
  org_name: "Организация",
  location: "Место",
  description: "Описание",
  cause: "Причина",
  status: "Статус",
  obs_type: "Тип наблюдения",
  category: "Категория",
  resolved: "Статус устранения",
};

const KINDS: { kind: Kind; title: string; hint: string; required: string; optional: boolean }[] = [
  {
    kind: "incidents",
    title: "Происшествия",
    hint: "Журнал происшествий и инцидентов: НС, микротравмы, опасные ситуации, near-miss, аварии.",
    required: "Обязательные столбцы: дата, вид происшествия, организация",
    optional: false,
  },
  {
    kind: "audits",
    title: "Поведенческие аудиты",
    hint: "Карты наблюдений (поведенческие аудиты безопасности): нарушения и безопасные практики.",
    required: "Обязательные столбцы: дата, тип наблюдения, организация",
    optional: true,
  },
];

const fmt = (d: string) => d.split("-").reverse().join(".");

function notifyDataChanged() {
  window.dispatchEvent(new CustomEvent("hse-dataset-changed"));
}

function UploadCard({
  kind,
  title,
  hint,
  required,
  optional,
  current,
  onUploaded,
}: (typeof KINDS)[number] & { current: FileStatus | null; onUploaded: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [report, setReport] = useState<UploadReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (file: File) => {
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const r = await fetch(`${API}/api/data/upload/${kind}`, { method: "POST", body });
      const d = await r.json();
      if (!r.ok) {
        const det = d.detail;
        const msg = typeof det === "string" ? det : det?.message ?? "Не удалось загрузить файл";
        const cols = typeof det === "object" && det?.columns_in_file ? `\nСтолбцы в файле: ${det.columns_in_file.join(", ")}` : "";
        setError(msg + cols);
        return;
      }
      setReport(d.report);
      onUploaded();
      notifyDataChanged();
    } catch {
      setError("Сервер недоступен");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-slate-800 rounded-xl p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-slate-100 font-semibold">
            {title}
            {optional && <span className="ml-2 text-xs font-normal text-slate-500">по желанию</span>}
          </h2>
          <p className="text-slate-400 text-sm mt-1">{hint}</p>
        </div>
        <a
          href={`${API}/api/data/template/${kind}`}
          className="shrink-0 text-xs text-blue-400 hover:text-blue-300 border border-blue-500/30 rounded-lg px-3 py-1.5"
        >
          Скачать шаблон .xlsx
        </a>
      </div>

      <div
        onClick={() => !busy && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files?.[0];
          if (f) send(f);
        }}
        className={`cursor-pointer rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors ${
          drag ? "border-blue-500 bg-blue-500/10" : "border-slate-600 hover:border-slate-500 hover:bg-slate-700/30"
        }`}
      >
        <input
          ref={input}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) send(f);
            e.target.value = "";
          }}
        />
        {busy ? (
          <div className="text-blue-400 text-sm animate-pulse">Проверяю и загружаю…</div>
        ) : (
          <>
            <div className="text-slate-200 text-sm">Перетащите файл сюда или нажмите, чтобы выбрать</div>
            <div className="text-slate-500 text-xs mt-1">Excel (.xlsx) или CSV · до 20 МБ · {required.toLowerCase()}</div>
          </>
        )}
      </div>

      {error && (
        <div className="whitespace-pre-line rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {report && (
        <div className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-slate-200 space-y-2">
          <div className="text-green-300 font-medium">
            Загружено {report.rows_loaded} из {report.rows_in_file} строк
            {report.period && ` · ${fmt(report.period[0])} — ${fmt(report.period[1])}`} · организаций: {report.organizations}
          </div>
          <div className="text-xs text-slate-400">
            Распознанные столбцы:{" "}
            {Object.entries(report.columns)
              .map(([f, src]) => `${FIELD_LABELS[f] ?? f} ← «${src}»`)
              .join(" · ")}
          </div>
          {report.skipped_bad_date > 0 && (
            <div className="text-xs text-amber-300">Пропущено строк без корректной даты: {report.skipped_bad_date}</div>
          )}
          {report.unknown_types && report.unknown_types.length > 0 && (
            <div className="text-xs text-amber-300">
              Виды происшествий вне справочника (учтены с базовым весом): {report.unknown_types.join(", ")}
            </div>
          )}
        </div>
      )}

      {!report && current && (
        <div className="text-xs text-slate-500">
          Сейчас загружено: {current.rows} записей · {fmt(current.period[0])} — {fmt(current.period[1])} · организаций:{" "}
          {current.organizations}
        </div>
      )}
    </div>
  );
}

export default function DataPage() {
  const [status, setStatus] = useState<DataStatus | null>(null);
  const [company, setCompany] = useState("");
  const [industry, setIndustry] = useState("");
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    const d: DataStatus = await fetch(`${API}/api/data/status`).then((r) => r.json());
    setStatus(d);
    setCompany(d.profile.company_name);
    setIndustry(d.profile.industry);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const saveProfile = async () => {
    await fetch(`${API}/api/config/profile`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company_name: company, industry }),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    window.dispatchEvent(new CustomEvent("hse-profile-changed"));
  };

  const use = async (dataset: "demo" | "uploaded") => {
    const r = await fetch(`${API}/api/data/use/${dataset}`, { method: "POST" });
    if (r.ok) {
      setStatus(await r.json());
      notifyDataChanged();
    }
  };

  const hasUploaded = !!status?.uploaded.incidents;

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Данные предприятия</h1>
        <p className="text-slate-400 text-sm mt-1">
          Загрузите выгрузку из вашей системы учёта — Excel или CSV. Столбцы распознаются по названиям, виды
          происшествий приводятся к единому справочнику. Прогноз, рейтинги и алерты пересчитываются сразу.
        </p>
      </div>

      {/* Источник */}
      <div className="bg-slate-800 rounded-xl p-5">
        <h2 className="text-slate-100 font-semibold mb-3">Какие данные показывать</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(
            [
              {
                value: "demo",
                title: "Демо-данные",
                text: "Обезличенный пример: 7 организаций нефтесервиса, 3 года истории.",
                st: status?.demo.incidents,
                enabled: true,
              },
              {
                value: "uploaded",
                title: "Данные предприятия",
                text: hasUploaded ? "Ваша загруженная выгрузка." : "Станет доступно после загрузки происшествий.",
                st: status?.uploaded.incidents,
                enabled: hasUploaded,
              },
            ] as const
          ).map((o) => {
            const active = status?.dataset === o.value;
            return (
              <button
                key={o.value}
                disabled={!o.enabled}
                onClick={() => use(o.value)}
                className={`text-left rounded-lg border px-4 py-3 transition-colors ${
                  active
                    ? "border-blue-500 bg-blue-500/10"
                    : o.enabled
                    ? "border-slate-700 hover:border-slate-500"
                    : "border-slate-800 opacity-50 cursor-not-allowed"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-slate-100 text-sm font-medium">{o.title}</span>
                  {active && <span className="text-xs text-blue-400">используется</span>}
                </div>
                <div className="text-xs text-slate-400 mt-1">{o.text}</div>
                {o.st && (
                  <div className="text-xs text-slate-500 mt-1">
                    {o.st.rows} происшествий · {fmt(o.st.period[0])} — {fmt(o.st.period[1])}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Профиль */}
      <div className="bg-slate-800 rounded-xl p-5">
        <h2 className="text-slate-100 font-semibold mb-3">Предприятие</h2>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <label className="text-xs text-slate-400">
            Название (в шапке, отчётах и ответах ИИ)
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-100"
            />
          </label>
          <label className="text-xs text-slate-400">
            Отрасль
            <input
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-100"
            />
          </label>
          <button
            onClick={saveProfile}
            className="rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm px-4 py-2"
          >
            {saved ? "Сохранено ✓" : "Сохранить"}
          </button>
        </div>
      </div>

      {KINDS.map((k) => (
        <UploadCard key={k.kind} {...k} current={status?.uploaded[k.kind] ?? null} onUploaded={load} />
      ))}

      <p className="text-xs text-slate-500">
        Файлы хранятся на сервере системы. Для пилота достаточно выгрузки за 1–3 года: чем длиннее история, тем
        точнее прогноз и тем надёжнее связь «нарушения → происшествия».
      </p>
    </div>
  );
}
