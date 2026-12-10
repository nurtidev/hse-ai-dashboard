"use client";

import { useEffect, useState } from "react";
import { useCompany } from "@/components/useCompany";

const API = process.env.NEXT_PUBLIC_API_URL;

interface KpiSummary {
  total_prevented_incidents_per_year: number;
  total_saved_tenge_per_year: number;
  total_saved_usd_per_year: number;
  predicted_incidents_next_year: number;
  prevented_serious_incidents: number;
}

interface Alert {
  level: string;
  label: string;
  org_name: string;
  message: string;
  recommended_action: string;
}

interface Briefing {
  briefing: string;
  period: string;
  stats: { incidents: number; violations: number; critical_alerts: number };
}

interface Rating {
  org_name: string;
  risk_index: number;
  risk_level: string;
  total_incidents: number;
  total_violations: number;
}

const LEVEL_COLORS: Record<string, string> = {
  CRITICAL: "#ef4444",
  HIGH: "#f97316",
  MEDIUM: "#eab308",
  LOW: "#22c55e",
};

export default function ReportPage() {
  const company = useCompany();
  const [kpi, setKpi] = useState<KpiSummary | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatingBriefing, setGeneratingBriefing] = useState(false);

  const today = new Date().toLocaleDateString("ru-RU", {
    day: "numeric", month: "long", year: "numeric",
  });

  useEffect(() => {
    Promise.all([
      fetch(`${API}/api/kpi/`).then((r) => r.json()).then((d) => d.summary),
      fetch(`${API}/api/korgau/alerts`).then((r) => r.json()),
      fetch(`${API}/api/korgau/ratings`).then((r) => r.json()),
    ]).then(([kpiData, alertsData, ratingsData]) => {
      setKpi(kpiData);
      setAlerts((alertsData.alerts || []).filter((a: Alert) => ["CRITICAL", "HIGH"].includes(a.level)));
      setRatings((ratingsData.ratings || []).slice(0, 5));
      setLoading(false);
    });
  }, []);

  const handleGenerateBriefing = async () => {
    setGeneratingBriefing(true);
    try {
      const r = await fetch(`${API}/api/briefing/generate`, { method: "POST" });
      const d = await r.json();
      setBriefing(d);
    } finally {
      setGeneratingBriefing(false);
    }
  };

  const handlePrint = () => window.print();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <>
      {/* Print controls — скрываются при печати */}
      <div className="print:hidden mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">PDF-отчёт</h1>
          <p className="text-slate-400 text-sm mt-1">Сводный отчёт по безопасности для руководства</p>
        </div>
        <div className="flex gap-3">
          {!briefing && (
            <button
              onClick={handleGenerateBriefing}
              disabled={generatingBriefing}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded-lg text-sm text-slate-200 transition-colors"
            >
              {generatingBriefing ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border border-slate-400 border-t-transparent rounded-full animate-spin" />
                  Генерация AI брифинга...
                </span>
              ) : (
                "✦ Добавить AI брифинг"
              )}
            </button>
          )}
          <button
            onClick={handlePrint}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm font-semibold text-white transition-colors flex items-center gap-2"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
              <rect x="6" y="14" width="12" height="8"/>
            </svg>
            Скачать PDF
          </button>
        </div>
      </div>

      {/* Report content — печатается */}
      <div id="report-content" className="bg-white text-slate-900 rounded-xl p-8 print:p-0 print:rounded-none space-y-8 print:shadow-none">

        {/* Header */}
        <div className="border-b-2 border-slate-200 pb-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-2xl font-bold text-slate-900">HSE AI Dashboard</div>
              <div className="text-slate-500 text-sm mt-1">{company} · Охрана труда и промышленная безопасность</div>
            </div>
            <div className="text-right">
              <div className="text-sm font-semibold text-slate-700">Сводный отчёт</div>
              <div className="text-xs text-slate-400 mt-1">{today}</div>
            </div>
          </div>
        </div>

        {/* KPI */}
        {kpi && (
          <div>
            <div className="text-base font-bold text-slate-800 mb-4">Ключевые показатели</div>
            <div className="grid grid-cols-4 gap-4">
              {[
                { label: "Прогноз на 12 мес.", value: Math.round(kpi.predicted_incidents_next_year).toLocaleString("ru"), unit: "инц." },
                { label: "Предотвращаемых/год", value: Math.round(kpi.total_prevented_incidents_per_year).toLocaleString("ru"), unit: "инц." },
                { label: "В т.ч. тяжёлых", value: Math.round(kpi.prevented_serious_incidents).toLocaleString("ru"), unit: "инц./год" },
                { label: "Экономия", value: `${(kpi.total_saved_tenge_per_year / 1_000_000).toFixed(0)} млн`, unit: "тенге/год" },
              ].map((item, i) => (
                <div key={i} className="border border-slate-200 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-slate-900">{item.value}</div>
                  <div className="text-xs text-slate-500 mt-1">{item.unit}</div>
                  <div className="text-xs text-slate-600 mt-1">{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active alerts */}
        {alerts.length > 0 && (
          <div>
            <div className="text-base font-bold text-slate-800 mb-4">
              Активные критические алерты ({alerts.length})
            </div>
            <div className="space-y-2">
              {alerts.map((alert, i) => (
                <div
                  key={i}
                  className="flex items-start gap-4 p-3 rounded-lg border-l-4"
                  style={{
                    borderColor: LEVEL_COLORS[alert.level],
                    backgroundColor: `${LEVEL_COLORS[alert.level]}10`,
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-xs font-bold px-2 py-0.5 rounded text-white"
                        style={{ backgroundColor: LEVEL_COLORS[alert.level] }}
                      >
                        {alert.label}
                      </span>
                      <span className="text-sm font-semibold text-slate-800">{alert.org_name}</span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1">{alert.message}</div>
                    <div className="text-xs text-slate-500 mt-1">→ {alert.recommended_action}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Top 5 orgs by risk */}
        {ratings.length > 0 && (
          <div>
            <div className="text-base font-bold text-slate-800 mb-4">Топ-5 организаций по индексу риска</div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
                  <th className="pb-2 font-semibold">#</th>
                  <th className="pb-2 font-semibold">Организация</th>
                  <th className="pb-2 font-semibold text-center">Инциденты</th>
                  <th className="pb-2 font-semibold text-center">Нарушения</th>
                  <th className="pb-2 font-semibold text-center">Индекс риска</th>
                  <th className="pb-2 font-semibold text-center">Уровень</th>
                </tr>
              </thead>
              <tbody>
                {ratings.map((r, i) => (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="py-2 text-slate-400">{i + 1}</td>
                    <td className="py-2 font-medium text-slate-800">{r.org_name}</td>
                    <td className="py-2 text-center text-slate-700">{r.total_incidents}</td>
                    <td className="py-2 text-center text-slate-700">{r.total_violations}</td>
                    <td className="py-2 text-center font-bold text-slate-900">{r.risk_index}</td>
                    <td className="py-2 text-center">
                      <span
                        className="text-xs px-2 py-0.5 rounded font-semibold text-white"
                        style={{
                          backgroundColor:
                            r.risk_level === "CRITICAL" ? "#ef4444" :
                            r.risk_level === "HIGH" ? "#f97316" :
                            r.risk_level === "MEDIUM" ? "#eab308" : "#22c55e",
                        }}
                      >
                        {r.risk_level}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* AI Briefing */}
        {briefing && (
          <div className="border border-slate-200 rounded-lg p-5">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
                <span className="text-white text-[10px] font-bold">AI</span>
              </div>
              <span className="text-sm font-semibold text-slate-700">
                Еженедельный AI-брифинг · {briefing.period}
              </span>
            </div>
            <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{briefing.briefing}</div>
          </div>
        )}

        {/* Footer */}
        <div className="border-t border-slate-200 pt-4 flex items-center justify-between text-xs text-slate-400">
          <span>Сгенерировано HSE AI · {company} · {today}</span>
          <span>Конфиденциально — только для внутреннего использования</span>
        </div>
      </div>

      {/* Print CSS */}
      <style>{`
        @media print {
          body { background: white !important; }
          aside { display: none !important; }
          main { margin: 0 !important; padding: 0 !important; }
          #report-content { box-shadow: none !important; }
          button { display: none !important; }
        }
      `}</style>
    </>
  );
}
