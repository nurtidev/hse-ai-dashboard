"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Bot, CalendarClock, Check, FileText, Send, Siren } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, ErrorState, PageHeader, RiskBadge, SectionCard } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiPost, useApi } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { translate, useLocale, useT, type NsKey, type TVars } from "@/lib/i18n";
import { normalizeRisk, riskLabelKey, riskRank } from "@/lib/risk";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Схемы API                                                           */
/* ------------------------------------------------------------------ */

type TelegramStatus = { configured: boolean; has_token: boolean; chat_id: string | null };
type Schedule = { scheduled: boolean; next_run?: string; trigger?: string };
type Alert = {
  level: string;
  org_id: string;
  org_name: string;
  message: string;
  recommended_action: string;
};
/** Ответы отправок: ok + (sent | description | error | message). */
type SendResult = { ok: boolean; sent?: number; description?: string; error?: string; message?: string };

/** Бэкенд отправляет в одном сообщении не больше 10 сигналов. */
const MAX_IN_MESSAGE = 10;

/** "2026-12-11 08:00:00+05:00" → дата и время как есть, без пересчёта в часовой пояс браузера. */
function parseRun(value: string | undefined): { date: string; time: string } | null {
  const m = value ? /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(value) : null;
  return m ? { date: m[1], time: m[2] } : null;
}

function isUrgent(a: Alert) {
  const lvl = normalizeRisk(a.level);
  return lvl === "critical" || lvl === "high";
}

export default function TelegramPage() {
  const t = useT("telegram");
  const f = useFormat();
  const { locale } = useLocale();

  const status = useApi<TelegramStatus>("/api/telegram/status");
  const schedule = useApi<Schedule>("/api/telegram/schedule");
  const alerts = useApi<{ alerts: Alert[] }>("/api/korgau/alerts");

  const [chatDraft, setChatDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<"test" | "alerts" | "digest" | null>(null);

  const chatId = chatDraft ?? status.data?.chat_id ?? "";
  const hasBot = Boolean(status.data?.has_token);
  const configured = Boolean(status.data?.configured);

  const urgent = [...(alerts.data?.alerts ?? [])]
    .filter(isUrgent)
    .sort((a, b) => riskRank(normalizeRisk(a.level)) - riskRank(normalizeRisk(b.level)));

  async function saveChat(e: FormEvent) {
    e.preventDefault();
    const value = chatId.trim();
    if (!value) return;
    setSaving(true);
    try {
      await apiPost("/api/telegram/configure", { chat_id: value });
      toast.success(t("chat.saved"));
      setChatDraft(null);
      status.refetch();
    } catch {
      toast.error(t("chat.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function run(kind: "test" | "alerts" | "digest") {
    setBusy(kind);
    try {
      const path =
        kind === "test"
          ? "/api/telegram/test"
          : kind === "alerts"
            ? "/api/telegram/send-alerts?only_critical=true"
            : "/api/telegram/send-digest";
      const res = await apiPost<SendResult>(path);
      if (!res?.ok) {
        toast.error(t("send.error"), { description: t("send.errorHint") });
      } else if (kind === "test") {
        toast.success(t("test.ok"));
      } else if (kind === "alerts") {
        const sent = res.sent ?? 0;
        if (sent > 0) toast.success(t("alerts.ok", { count: sent }));
        else toast.info(t("alerts.nothing"));
      } else {
        toast.success(t("digest.ok"));
      }
    } catch {
      toast.error(t("send.error"), { description: t("send.errorHint") });
    } finally {
      setBusy(null);
    }
  }

  const nextRun = parseRun(schedule.data?.next_run);

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />

      <div className="grid items-start gap-3 lg:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-3">
          {/* Подключение */}
          <SectionCard title={t("connection.title")} description={t("connection.description")}>
            {status.error ? (
              <ErrorState compact error={status.error} onRetry={status.refetch} />
            ) : status.loading ? (
              <div className="flex flex-col gap-3" aria-busy="true">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                <div className="flex items-start gap-3 rounded-lg border px-4 py-3">
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-md",
                      hasBot ? "bg-brand-muted text-brand-strong" : "bg-muted text-muted-foreground",
                    )}
                  >
                    <Bot aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-sm font-medium">{t(hasBot ? "bot.connected" : "bot.disconnected")}</span>
                      <span
                        className={cn(
                          "inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-medium",
                          configured ? "bg-brand-muted text-brand-strong" : "bg-secondary text-muted-foreground",
                        )}
                      >
                        {configured ? <Check aria-hidden="true" className="size-3" /> : null}
                        {t(configured ? "ready.yes" : hasBot ? "ready.noChat" : "ready.noBot")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                      {t(hasBot ? "bot.connectedHint" : "bot.disconnectedHint")}
                    </p>
                  </div>
                </div>

                <form onSubmit={saveChat} className="flex flex-col gap-1.5">
                  <Label htmlFor="tg-chat-id" className="text-[13px]">
                    {t("chat.label")}
                  </Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="tg-chat-id"
                      value={chatId}
                      onChange={(e) => setChatDraft(e.target.value)}
                      placeholder={t("chat.placeholder")}
                      inputMode="numeric"
                      autoComplete="off"
                      aria-describedby="tg-chat-hint"
                      className="tabular-nums sm:max-w-xs"
                    />
                    <Button
                      type="submit"
                      disabled={saving || !chatId.trim() || chatId.trim() === (status.data?.chat_id ?? "")}
                    >
                      {t("chat.save")}
                    </Button>
                  </div>
                  <p id="tg-chat-hint" className="text-xs text-subtle-foreground">
                    {t("chat.hint")}
                  </p>
                </form>
              </div>
            )}
          </SectionCard>

          {/* Действия */}
          <SectionCard
            title={t("actions.title")}
            description={configured ? t("actions.description") : t("actions.disabled")}
            flush
          >
            <ul className="divide-y divide-border-subtle">
              <ActionRow
                icon={Send}
                title={t("test.title")}
                description={t("test.description")}
                button={t("test.button")}
                disabled={!configured || busy !== null}
                busy={busy === "test"}
                onClick={() => run("test")}
              />
              <ActionRow
                icon={Siren}
                title={t("alerts.title")}
                description={
                  <>
                    {t("alerts.description")}
                    {alerts.data ? (
                      <span className="block text-foreground tabular-nums">
                        {urgent.length > 0 ? t("alerts.count", { count: urgent.length }) : t("alerts.none")}
                      </span>
                    ) : null}
                  </>
                }
                button={t("alerts.button")}
                disabled={!configured || busy !== null || urgent.length === 0}
                busy={busy === "alerts"}
                onClick={() => run("alerts")}
              />
              <ActionRow
                icon={FileText}
                title={t("digest.title")}
                description={t("digest.description")}
                button={t("digest.button")}
                disabled={!configured || busy !== null}
                busy={busy === "digest"}
                onClick={() => run("digest")}
              />
            </ul>
          </SectionCard>

          {/* Расписание */}
          <SectionCard title={t("schedule.title")} description={t("schedule.description")}>
            {schedule.error ? (
              <ErrorState compact error={schedule.error} onRetry={schedule.refetch} />
            ) : schedule.loading ? (
              <Skeleton className="h-16 w-full" />
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <CalendarClock aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1 text-[13px]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-sm font-medium tabular-nums">
                        {t("schedule.daily", { time: nextRun?.time ?? "08:00" })}
                      </span>
                      <span className="text-muted-foreground">{t("schedule.timezone")}</span>
                      <span
                        className={cn(
                          "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium",
                          schedule.data?.scheduled ? "bg-brand-muted text-brand-strong" : "bg-secondary text-muted-foreground",
                        )}
                      >
                        {t(schedule.data?.scheduled ? "schedule.active" : "schedule.inactive")}
                      </span>
                    </div>
                    <div className="mt-0.5 text-muted-foreground tabular-nums">
                      {schedule.data?.scheduled && nextRun && configured
                        ? t("schedule.next", { date: f.dateLong(nextRun.date), time: nextRun.time })
                        : t("schedule.nextNoChat")}
                    </div>
                  </div>
                </div>
                <div className="rounded-lg bg-muted/60 px-4 py-3">
                  <div className="text-xs font-medium text-muted-foreground">{t("schedule.contents")}</div>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[13px] marker:text-muted-foreground">
                    <li>{t("schedule.item.signals")}</li>
                    <li>{t("schedule.item.incidents")}</li>
                    <li>{t("schedule.item.top")}</li>
                  </ul>
                  <p className="mt-2 text-xs text-subtle-foreground">{t("schedule.fixed")}</p>
                </div>
              </div>
            )}
          </SectionCard>
        </div>

        {/* Превью */}
        <SectionCard
          className="lg:sticky lg:top-16 lg:col-span-2"
          title={t("preview.title")}
          description={t("preview.description")}
          footer={locale !== "ru" ? t("preview.note") : undefined}
        >
          {alerts.error ? (
            <ErrorState compact error={alerts.error} onRetry={alerts.refetch} />
          ) : alerts.loading ? (
            <Skeleton className="h-64 w-full" />
          ) : urgent.length === 0 ? (
            <EmptyState compact icon={Siren} title={t("preview.empty")} description="" />
          ) : (
            <MessagePreview alerts={urgent} />
          )}
        </SectionCard>
      </div>
    </>
  );
}

function ActionRow({
  icon: Icon,
  title,
  description,
  button,
  disabled,
  busy,
  onClick,
}: {
  icon: typeof Send;
  title: ReactNode;
  description: ReactNode;
  button: ReactNode;
  disabled: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
      <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-[13px] text-muted-foreground">{description}</div>
      </div>
      <Button variant="outline" size="sm" disabled={disabled} aria-busy={busy} onClick={onClick}>
        {button}
      </Button>
    </li>
  );
}

/**
 * Превью сообщения бота. Бот пишет по-русски (текст собирается на сервере),
 * поэтому превью всегда на русском — как его увидит получатель.
 */
function MessagePreview({ alerts }: { alerts: Alert[] }) {
  const ru = (key: NsKey<"telegram">, vars?: TVars) => translate("ru", `telegram.${key}`, vars);
  const shown = alerts.slice(0, MAX_IN_MESSAGE);
  const rest = alerts.length - shown.length;

  return (
    <div className="rounded-lg bg-muted/70 p-3" lang="ru">
      <div className="flex gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground">
          <Bot aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0 flex-1 rounded-lg rounded-tl-sm border bg-card px-3.5 py-3 text-[13px] leading-relaxed shadow-xs">
          <div className="mb-2 flex items-baseline gap-1.5 text-xs">
            <span className="font-semibold text-brand-strong">{ru("preview.bot")}</span>
            <span className="text-subtle-foreground">{ru("preview.botRole")}</span>
          </div>
          <div className="font-semibold">
            {ru("preview.bot")} — {ru("preview.heading")}
          </div>
          <ul className="mt-2 flex flex-col gap-3">
            {shown.map((a, i) => {
              const lvl = normalizeRisk(a.level);
              return (
                <li key={`${a.org_id}-${i}`} className="flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-x-1.5">
                    <RiskBadge
                      variant="dot"
                      level={a.level}
                      label={ru("preview.priority", { level: translate("ru", riskLabelKey(lvl)) })}
                      className="font-semibold"
                    />
                    <span className="text-subtle-foreground">|</span>
                    <span className="font-semibold">{a.org_name}</span>
                  </div>
                  <div className="pl-3.5">{a.message}</div>
                  {a.recommended_action ? (
                    <div className="pl-3.5 text-muted-foreground italic">
                      {ru("preview.action")}: {a.recommended_action}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {rest > 0 ? (
            <div className="mt-2 text-muted-foreground">{ru("preview.more", { count: rest })}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
