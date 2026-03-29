"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;

interface TelegramStatus {
  configured: boolean;
  has_token: boolean;
  chat_id: string | null;
}

interface ScheduleInfo {
  scheduled: boolean;
  next_run?: string;
}

interface Alert {
  level: string;
  label: string;
  color: string;
  org_name: string;
  message: string;
  count: number;
  recommended_action: string;
}

const LEVEL_ICONS: Record<string, string> = {
  CRITICAL: "🔴",
  HIGH: "🟠",
  MEDIUM: "🟡",
  LOW: "🟢",
};

export default function TelegramPage() {
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [schedule, setSchedule] = useState<ScheduleInfo | null>(null);
  const [chatId, setChatId] = useState("");
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    fetchStatus();
    fetchAlerts();
    fetch(`${API}/api/telegram/schedule`).then((r) => r.json()).then(setSchedule).catch(() => {});
  }, []);

  const fetchStatus = () =>
    fetch(`${API}/api/telegram/status`)
      .then((r) => r.json())
      .then((d) => {
        setStatus(d);
        if (d.chat_id) setChatId(d.chat_id);
      })
      .catch(() => {});

  const fetchAlerts = () =>
    fetch(`${API}/api/korgau/alerts`)
      .then((r) => r.json())
      .then((d) => setAlerts((d.alerts || []).filter((a: Alert) => ["CRITICAL", "HIGH"].includes(a.level))))
      .catch(() => {});

  const showMessage = (text: string, ok: boolean) => {
    setMessage({ text, ok });
    setTimeout(() => setMessage(null), 4000);
  };

  const handleConfigure = async () => {
    if (!chatId.trim()) return;
    setLoading(true);
    try {
      const r = await fetch(`${API}/api/telegram/configure`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId.trim() }),
      });
      const d = await r.json();
      if (d.ok) {
        showMessage("Chat ID сохранён успешно", true);
        fetchStatus();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleTest = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/api/telegram/test`, { method: "POST" });
      const d = await r.json();
      showMessage(
        d.ok ? "Тестовое сообщение отправлено" : `Ошибка: ${d.description || d.error || "неизвестно"}`,
        !!d.ok
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendAlerts = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/api/telegram/send-alerts?only_critical=true`, { method: "POST" });
      const d = await r.json();
      showMessage(
        d.ok
          ? `Отправлено ${d.sent} алерт(ов) в Telegram`
          : `Ошибка: ${d.error || "неизвестно"}`,
        !!d.ok
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendDigest = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/api/telegram/send-digest`, { method: "POST" });
      const d = await r.json();
      showMessage(d.ok ? "Дайджест отправлен" : `Ошибка: ${d.message || "неизвестно"}`, !!d.ok);
    } finally {
      setLoading(false);
    }
  };

  const configured = status?.configured;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Telegram-алерты</h1>
        <p className="text-slate-400 text-sm mt-1">
          Отправка критических HSE-алертов в Telegram-канал или чат
        </p>
      </div>

      {/* Status */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 space-y-3">
        <div className="text-sm font-semibold text-slate-300">Статус подключения</div>
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-center gap-3">
            <span
              className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                status?.has_token ? "bg-green-400" : "bg-red-400"
              }`}
            />
            <span className="text-slate-300">Bot Token</span>
            <span className={status?.has_token ? "text-green-400" : "text-red-400"}>
              {status?.has_token ? "Настроен (из env)" : "Не задан — добавьте TELEGRAM_BOT_TOKEN в .env"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                status?.chat_id ? "bg-green-400" : "bg-slate-500"
              }`}
            />
            <span className="text-slate-300">Chat ID</span>
            <span className={status?.chat_id ? "text-green-400" : "text-slate-500"}>
              {status?.chat_id || "Не задан"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                configured ? "bg-green-400 animate-pulse" : "bg-slate-600"
              }`}
            />
            <span className="text-slate-300">Готовность</span>
            <span className={configured ? "text-green-400 font-medium" : "text-slate-500"}>
              {configured ? "Готово к отправке" : "Требуется настройка"}
            </span>
          </div>
        </div>
      </div>

      {/* Configure */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 space-y-4">
        <div className="text-sm font-semibold text-slate-300">Настройка Chat ID</div>
        <p className="text-xs text-slate-400">
          Откройте бота <span className="text-blue-400">@userinfobot</span> в Telegram и отправьте ему любое сообщение
          — он ответит вашим ID. Для канала добавьте бота как администратора и используйте ID канала
          (например, <span className="font-mono text-slate-300">-1001234567890</span>).
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
            placeholder="Например: 123456789 или -1001234567890"
            className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={handleConfigure}
            disabled={loading || !chatId.trim()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium text-white transition-colors"
          >
            Сохранить
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 space-y-3">
        <div className="text-sm font-semibold text-slate-300">Действия</div>
        <div className="flex flex-col gap-2">
          <button
            onClick={handleTest}
            disabled={loading || !configured}
            className="flex items-center gap-3 px-4 py-3 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 rounded-lg text-sm text-slate-200 transition-colors text-left"
          >
            <span className="text-lg">✅</span>
            <div>
              <div className="font-medium">Тест соединения</div>
              <div className="text-xs text-slate-400">Отправить проверочное сообщение</div>
            </div>
          </button>
          <button
            onClick={handleSendAlerts}
            disabled={loading || !configured || alerts.length === 0}
            className="flex items-center gap-3 px-4 py-3 bg-red-900/30 hover:bg-red-900/50 disabled:opacity-40 border border-red-800/40 rounded-lg text-sm text-slate-200 transition-colors text-left"
          >
            <span className="text-lg">🚨</span>
            <div>
              <div className="font-medium">
                Отправить CRITICAL/HIGH алерты
                {alerts.length > 0 && (
                  <span className="ml-2 text-xs bg-red-600 text-white px-1.5 py-0.5 rounded-full">
                    {alerts.length}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400">
                {alerts.length > 0
                  ? `${alerts.length} активных критических алертов`
                  : "Нет критических алертов"}
              </div>
            </div>
          </button>
          <button
            onClick={handleSendDigest}
            disabled={loading || !configured}
            className="flex items-center gap-3 px-4 py-3 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 rounded-lg text-sm text-slate-200 transition-colors text-left"
          >
            <span className="text-lg">📊</span>
            <div>
              <div className="font-medium">Отправить дайджест сейчас</div>
              <div className="text-xs text-slate-400">
                Утренний отчёт: алерты + тренд инцидентов
                {schedule?.next_run && (
                  <span className="ml-2 text-slate-500">
                    · авто в 08:00
                  </span>
                )}
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Schedule status */}
      {schedule && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <div className="text-sm font-semibold text-slate-300 mb-3">Расписание дайджеста</div>
          <div className="flex items-center gap-3 text-sm">
            <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${schedule.scheduled ? "bg-green-400 animate-pulse" : "bg-slate-600"}`} />
            <span className="text-slate-300">Ежедневно в 08:00 (Алматы)</span>
            <span className={schedule.scheduled ? "text-green-400" : "text-slate-500"}>
              {schedule.scheduled ? "Активно" : "Не запущено"}
            </span>
          </div>
          {schedule.next_run && (
            <div className="mt-2 text-xs text-slate-500">
              Следующая отправка: {new Date(schedule.next_run).toLocaleString("ru-RU")}
            </div>
          )}
        </div>
      )}

      {/* Active critical alerts preview */}
      {alerts.length > 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 space-y-3">
          <div className="text-sm font-semibold text-slate-300">
            Критические алерты ({alerts.length})
          </div>
          <div className="space-y-2">
            {alerts.map((alert, i) => (
              <div
                key={i}
                className="flex items-start gap-3 p-3 bg-slate-900 rounded-lg"
              >
                <span className="text-lg mt-0.5">{LEVEL_ICONS[alert.level]}</span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-200">{alert.org_name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{alert.message}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Setup instructions */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-5 space-y-3">
        <div className="text-sm font-semibold text-slate-400">Как создать бота</div>
        <ol className="text-xs text-slate-500 space-y-1 list-decimal list-inside">
          <li>Найдите <span className="text-slate-300">@BotFather</span> в Telegram</li>
          <li>Отправьте <span className="font-mono text-slate-300">/newbot</span></li>
          <li>Скопируйте токен и добавьте в <span className="font-mono text-slate-300">backend/.env</span> как <span className="font-mono text-slate-300">TELEGRAM_BOT_TOKEN=...</span></li>
          <li>Запустите бота командой <span className="font-mono text-slate-300">/start</span></li>
          <li>Вставьте ваш Chat ID выше и нажмите Сохранить</li>
          <li>Нажмите «Тест соединения» для проверки</li>
        </ol>
      </div>

      {/* Notification */}
      {message && (
        <div
          className={`fixed bottom-6 right-6 px-4 py-3 rounded-xl text-sm font-medium shadow-lg transition-all ${
            message.ok
              ? "bg-green-900 border border-green-700 text-green-200"
              : "bg-red-900 border border-red-700 text-red-200"
          }`}
        >
          {message.ok ? "✓" : "✗"} {message.text}
        </div>
      )}
    </div>
  );
}
