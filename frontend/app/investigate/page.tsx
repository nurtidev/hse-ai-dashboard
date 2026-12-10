"use client";

import { useEffect, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from "recharts";

const API = process.env.NEXT_PUBLIC_API_URL;

interface IncidentItem {
  id: string;
  date: string;
  type: string;
  org_name: string;
  org_id: string;
  location: string;
  description_short: string;
}

interface TimelineEvent {
  date: string;
  days_before: number;
  event_type: "violation" | "incident";
  category: string;
  description: string;
  resolved: boolean;
}

interface InvestigationResult {
  incident: {
    id: string;
    date: string;
    type: string;
    org_name: string;
    location: string;
    description: string;
    cause: string;
  };
  timeline: TimelineEvent[];
  stats: {
    violations_90d: number;
    unresolved: number;
    repeat_categories: Record<string, number>;
  };
  ai_analysis: string;
}

const TYPE_COLORS: Record<string, string> = {
  "НС (несчастный случай)": "#ef4444",
  "Авария оборудования": "#f97316",
  "Пожар/Возгорание": "#f59e0b",
  "ДТП": "#eab308",
  "Экологическое нарушение": "#84cc16",
};

// ─── Tooltip для графика ────────────────────────────────────────────────────
function RiskTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: { value: number; name: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const total = payload.find(p => p.name === "resolved")?.value ?? 0;
  const unres  = payload.find(p => p.name === "unresolved")?.value ?? 0;
  return (
    <div className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs">
      <div className="text-slate-300 font-semibold mb-1">{label}</div>
      <div className="text-amber-400">Устранено: {total}</div>
      {unres > 0 && <div className="text-red-400">Не устранено: {unres}</div>}
    </div>
  );
}

export default function InvestigatePage() {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [result, setResult] = useState<InvestigationResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`${API}/api/incidents/for-investigation`)
      .then((r) => r.json())
      .then((d) => {
        setIncidents(d.incidents ?? []);
      });
  }, []);

  const handleInvestigate = async (id: string) => {
    if (!id) return;
    setSelectedId(id);
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/incidents/investigate/${id}`);
      const data = await res.json();
      setResult(data);
    } finally {
      setLoading(false);
    }
  };

  const violations = result?.timeline.filter((e) => e.event_type === "violation") ?? [];
  const incidentEvent = result?.timeline.find((e) => e.event_type === "incident");

  // ─── Buckets для графика нарастания риска ──────────────────────────────────
  const BUCKETS = [
    { label: "Т−90…76д", start: 76, end: 90 },
    { label: "Т−75…61д", start: 61, end: 75 },
    { label: "Т−60…46д", start: 46, end: 60 },
    { label: "Т−45…31д", start: 31, end: 45 },
    { label: "Т−30…16д", start: 16, end: 30 },
    { label: "Т−15…1д",  start: 1,  end: 15 },
  ];

  const bucketData = BUCKETS.map((b) => {
    const inBucket = violations.filter(
      (v) => v.days_before >= b.start && v.days_before <= b.end
    );
    const unresolved = inBucket.filter((v) => !v.resolved).length;
    const resolved   = inBucket.length - unresolved;
    return { label: b.label, resolved, unresolved, total: inBucket.length };
  });

  const maxBucket = Math.max(...bucketData.map((b) => b.total), 1);

  // ─── Топ-5 повторяющихся категорий ─────────────────────────────────────────
  const repeatCats = Object.entries(result?.stats.repeat_categories ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Следователь инцидентов</h1>
        <p className="text-slate-400 text-sm mt-1">
          Ретроспективный анализ: какие сигналы предшествовали инциденту
        </p>
      </div>

      {/* ─── Выбор инцидента ─────────────────────────────────────────────── */}
      <div className="bg-slate-800 rounded-xl p-5">
        <h2 className="text-slate-200 font-semibold mb-3">Выберите инцидент для анализа</h2>
        <div className="grid gap-2 max-h-72 overflow-y-auto pr-1">
          {incidents.map((inc) => {
            const color = TYPE_COLORS[inc.type] ?? "#94a3b8";
            const isSelected = selectedId === inc.id;
            return (
              <button
                key={inc.id}
                onClick={() => handleInvestigate(inc.id)}
                className={`text-left p-3 rounded-lg border transition-colors ${
                  isSelected
                    ? "border-blue-500 bg-blue-500/10"
                    : "border-slate-700 hover:border-slate-500 bg-slate-700/30 hover:bg-slate-700/60"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-2 h-2 rounded-full shrink-0 mt-0.5"
                    style={{ backgroundColor: color }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-xs font-semibold px-2 py-0.5 rounded"
                        style={{ color, backgroundColor: `${color}22` }}
                      >
                        {inc.type}
                      </span>
                      <span className="text-xs text-slate-400">{inc.date}</span>
                      <span className="text-xs text-slate-500">{inc.org_name}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1 truncate">{inc.description_short}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── Загрузка ──────────────────────────────────────────────────────── */}
      {loading && (
        <div className="bg-slate-800 rounded-xl p-10 flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <div className="text-slate-400 text-sm">AI анализирует предшествующие нарушения...</div>
        </div>
      )}

      {/* ─── Результат ─────────────────────────────────────────────────────── */}
      {result && !loading && (
        <>
          {/* Карточка инцидента */}
          <div
            className="rounded-xl p-5 border-l-4"
            style={{
              borderColor: TYPE_COLORS[result.incident.type] ?? "#94a3b8",
              backgroundColor: `${TYPE_COLORS[result.incident.type] ?? "#94a3b8"}11`,
            }}
          >
            <div className="flex items-start gap-3">
              <div
                className="text-xs font-bold px-2 py-1 rounded text-white shrink-0"
                style={{ backgroundColor: TYPE_COLORS[result.incident.type] ?? "#94a3b8" }}
              >
                {result.incident.type}
              </div>
              <div>
                <div className="text-slate-100 font-semibold">{result.incident.org_name}</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {result.incident.date} · {result.incident.location}
                </div>
                {result.incident.description && (
                  <div className="text-xs text-slate-400 mt-2 leading-relaxed max-w-2xl line-clamp-3">
                    {result.incident.description}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ─── Статистика ──────────────────────────────────────────────── */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-slate-800 rounded-xl p-4 text-center">
              <div className="text-3xl font-bold text-amber-400">{result.stats.violations_90d}</div>
              <div className="text-xs text-slate-400 mt-1">нарушений за 90 дней</div>
            </div>
            <div className="bg-slate-800 rounded-xl p-4 text-center">
              <div className="text-3xl font-bold text-red-400">{result.stats.unresolved}</div>
              <div className="text-xs text-slate-400 mt-1">не были устранены</div>
            </div>
            <div className="bg-slate-800 rounded-xl p-4 text-center">
              <div className="text-3xl font-bold text-slate-300">
                {Object.keys(result.stats.repeat_categories).length}
              </div>
              <div className="text-xs text-slate-400 mt-1">повторяющихся категорий</div>
            </div>
          </div>

          {/* ─── График нарастания риска ──────────────────────────────────── */}
          <div className="bg-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-slate-200 font-semibold">Нарастание риска — 90 дней до инцидента</h2>
              <div className="flex items-center gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <span className="inline-block w-3 h-3 rounded-sm bg-amber-500" /> устранено
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block w-3 h-3 rounded-sm bg-red-500" /> не устранено
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Каждый столбец — 15-дневный период. Чем правее, тем ближе к инциденту.
            </p>

            {violations.length === 0 ? (
              <div className="text-slate-500 text-sm">Нет данных для графика.</div>
            ) : (
              <div className="space-y-2">
                {/* Recharts stacked bar */}
                <ResponsiveContainer width="100%" height={160}>
                  <BarChart data={bucketData} barCategoryGap="20%">
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "#94a3b8", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis hide domain={[0, maxBucket + 2]} />
                    <Tooltip content={<RiskTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                    <Bar dataKey="resolved" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} name="resolved">
                      {bucketData.map((_, i) => {
                        // Прогрессивное потемнение слева направо → ярче к инциденту
                        const intensity = 40 + Math.round((i / 5) * 50);
                        return <Cell key={i} fill={`hsl(38,90%,${intensity}%)`} />;
                      })}
                    </Bar>
                    <Bar dataKey="unresolved" stackId="a" fill="#ef4444" radius={[3, 3, 0, 0]} name="unresolved" />
                  </BarChart>
                </ResponsiveContainer>

                {/* Визуальная шкала "опасности" под графиком */}
                <div className="flex items-center gap-1 mt-1">
                  <span className="text-xs text-slate-600 shrink-0">Риск:</span>
                  <div className="flex-1 h-1.5 rounded-full bg-gradient-to-r from-green-700 via-amber-500 to-red-600" />
                  <span className="text-xs text-red-400 shrink-0 font-medium">↑ ИНЦИДЕНТ</span>
                </div>
              </div>
            )}
          </div>

          {/* ─── Повторяющиеся категории ──────────────────────────────────── */}
          {repeatCats.length > 0 && (
            <div className="bg-slate-800 rounded-xl p-5">
              <h2 className="text-slate-200 font-semibold mb-3">Системные нарушения — топ категорий</h2>
              <div className="flex flex-wrap gap-2">
                {repeatCats.map(([cat, count], i) => {
                  const hue = [38, 24, 10, 0, 280][i] ?? 38;
                  return (
                    <div
                      key={cat}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-full border text-sm"
                      style={{
                        borderColor: `hsl(${hue},80%,50%)`,
                        backgroundColor: `hsl(${hue},80%,50%,0.1)`,
                        color: `hsl(${hue},90%,65%)`,
                      }}
                    >
                      <span className="font-bold text-base">{count}×</span>
                      <span>{cat}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ─── Таймлайн ─────────────────────────────────────────────────── */}
          <div className="bg-slate-800 rounded-xl p-5">
            <h2 className="text-slate-200 font-semibold mb-5">
              Хронология за 90 дней до инцидента
            </h2>
            {violations.length === 0 ? (
              <div className="text-slate-500 text-sm">
                Нарушений по поведенческим аудитам в данной организации за этот период не найдено.
              </div>
            ) : (
              <div className="relative">
                <div className="absolute left-3.5 top-0 bottom-0 w-px bg-slate-700" />
                <div className="space-y-3">
                  {violations.map((event, i) => {
                    // Ближе к инциденту — ярче
                    const urgency = event.days_before <= 15
                      ? "border-l-2 border-amber-500/50"
                      : "";
                    return (
                      <div key={i} className={`relative flex items-start gap-4 pl-10 ${urgency}`}>
                        <div
                          className={`absolute left-2 top-1.5 w-3 h-3 rounded-full border-2 shrink-0 ${
                            event.resolved
                              ? "bg-green-500 border-green-400"
                              : "bg-red-500 border-red-400"
                          }`}
                        />
                        <div className="flex-1 bg-slate-700/40 rounded-lg px-3 py-2.5">
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className="text-xs font-mono text-slate-400">{event.date}</span>
                            <span className="text-xs text-amber-300 font-medium">{event.category}</span>
                            <span
                              className={`text-xs ml-auto ${
                                event.resolved ? "text-green-400" : "text-red-400 font-semibold"
                              }`}
                            >
                              {event.resolved ? "✓ Устранено" : "✗ Не устранено"}
                            </span>
                          </div>
                          {event.description && (
                            <div className="text-xs text-slate-500 mt-1 truncate">{event.description}</div>
                          )}
                          <div
                            className={`text-xs mt-1 ${
                              event.days_before <= 15 ? "text-amber-600 font-medium" : "text-slate-600"
                            }`}
                          >
                            За {event.days_before}{" "}
                            {event.days_before === 1 ? "день" : "дней"} до инцидента
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Сам инцидент */}
                  {incidentEvent && (
                    <div className="relative flex items-start gap-4 pl-10">
                      <div className="absolute left-1.5 top-1 w-5 h-5 rounded-full bg-red-600 border-2 border-red-400 flex items-center justify-center shrink-0">
                        <span className="text-white text-[8px] font-bold">!</span>
                      </div>
                      <div className="flex-1 bg-red-900/30 border border-red-700/40 rounded-lg px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-mono text-slate-400">{incidentEvent.date}</span>
                          <span className="text-xs text-red-300 font-bold">{incidentEvent.category}</span>
                          <span className="text-xs text-red-400 ml-auto font-semibold">ИНЦИДЕНТ</span>
                        </div>
                        {incidentEvent.description && (
                          <div className="text-xs text-slate-400 mt-1 line-clamp-2">
                            {incidentEvent.description}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ─── AI-анализ ────────────────────────────────────────────────── */}
          <div className="bg-gradient-to-r from-blue-900/30 to-slate-800 border border-blue-700/30 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                  <circle cx="12" cy="12" r="10"/>
                  <line x1="12" y1="8" x2="12" y2="12"/>
                  <line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
              </div>
              <span className="text-blue-400 text-sm font-semibold">AI-анализ паттерна</span>
            </div>
            <p className="text-slate-200 text-sm leading-relaxed">{result.ai_analysis}</p>
          </div>
        </>
      )}
    </div>
  );
}
