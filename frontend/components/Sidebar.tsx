"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;

const links = [
  { href: "/", label: "Обзор", icon: "⊞" },
  { href: "/incidents", label: "Происшествия", icon: "⚠" },
  { href: "/korgau", label: "Поведенческие аудиты", icon: "☑" },
  { href: "/investigate", label: "Следователь", icon: "🔍" },
  { href: "/recommendations", label: "Рекомендации", icon: "✦" },
  { href: "/kpi", label: "Экон. эффект", icon: "₸" },
  { href: "/chat", label: "AI Аналитик", icon: "◈" },
  { href: "/report", label: "PDF-отчёт", icon: "↓" },
  { href: "/telegram", label: "Telegram-алерты", icon: "✈" },
];

interface DataStatus {
  dataset: "demo" | "uploaded";
  label: string;
  profile: { company_name: string; industry: string };
  uploaded: { incidents: { rows: number } | null };
  demo: { incidents: { rows: number } | null };
}

export default function Sidebar() {
  const pathname = usePathname();
  const [status, setStatus] = useState<DataStatus | null>(null);

  useEffect(() => {
    const load = () =>
      fetch(`${API}/api/data/status`)
        .then((r) => r.json())
        .then(setStatus)
        .catch(() => {});
    load();
    window.addEventListener("hse-dataset-changed", load);
    window.addEventListener("hse-profile-changed", load);
    return () => {
      window.removeEventListener("hse-dataset-changed", load);
      window.removeEventListener("hse-profile-changed", load);
    };
  }, []);

  const isDemo = status?.dataset !== "uploaded";
  const rows = isDemo ? status?.demo.incidents?.rows : status?.uploaded.incidents?.rows;

  return (
    <aside className="fixed left-0 top-0 h-full w-64 bg-slate-950 border-r border-slate-800 flex flex-col">
      <div className="p-6 border-b border-slate-800">
        <div className="text-blue-400 font-bold text-lg">HSE AI</div>
        <div className="text-slate-400 text-xs mt-1 truncate" title={status?.profile.company_name}>
          {status?.profile.company_name ?? "…"} · Охрана труда
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {links.map(({ href, label, icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-colors ${
                active
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              }`}
            >
              <span className="text-base">{icon}</span>
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Источник данных */}
      <div className="p-4 border-t border-slate-800">
        <div className="text-xs text-slate-500 mb-2">Источник данных</div>
        <Link
          href="/data"
          className={`block rounded-lg px-3 py-2.5 text-xs transition-colors border ${
            pathname === "/data"
              ? "bg-slate-700 border-slate-600"
              : "bg-slate-900 border-slate-800 hover:bg-slate-800"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-slate-200">
              <span className={`w-1.5 h-1.5 rounded-full ${isDemo ? "bg-purple-400" : "bg-green-400"}`} />
              {status ? status.label : "…"}
            </span>
            {rows != null && (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded border ${
                  isDemo
                    ? "bg-purple-500/20 text-purple-300 border-purple-500/30"
                    : "bg-green-500/20 text-green-300 border-green-500/30"
                }`}
              >
                {rows} инц.
              </span>
            )}
          </div>
          <div className="text-slate-500 mt-1.5">
            {isDemo ? "Загрузить свою выгрузку →" : "Управление данными →"}
          </div>
        </Link>
      </div>
    </aside>
  );
}
