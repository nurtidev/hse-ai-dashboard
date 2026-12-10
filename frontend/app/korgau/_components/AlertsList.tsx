"use client";

import { useId, useState } from "react";
import { ChevronDown, ClipboardCheck } from "lucide-react";

import { EmptyState, RiskBadge, StatusBadge } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat, type Formatters } from "@/lib/format";
import { useT, type ScopedTFunction } from "@/lib/i18n";
import { normalizeRisk, riskLabelKey, type RiskLevel } from "@/lib/risk";
import { cn } from "@/lib/utils";

import { statusFromApi, type AuditAlert } from "./types";

type T = ScopedTFunction<"audits">;

function priorityOf(a: AuditAlert): RiskLevel {
  return normalizeRisk(a.level_code ?? a.level) ?? "low";
}

const num = (s: string) => Number(s.replace(",", "."));

/**
 * Текст алерта на языке интерфейса. Бэкенд отдаёт готовую русскую фразу — числа и категорию
 * достаём из неё и собираем фразу заново. Не распознали — показываем как есть.
 */
function alertMessage(a: AuditAlert, t: T, f: Formatters): string {
  const p = priorityOf(a);
  const m = a.message ?? "";
  if (p === "critical") {
    const r = /в ([\d.,]+) раза больше обычного \(([\d.,]+) в месяц\)/.exec(m);
    if (r) {
      return t("alerts.msg.critical", {
        count: f.number(a.count),
        ratio: f.number(num(r[1]), { decimals: 1 }),
        norm: f.number(num(r[2]), { decimals: 1 }),
      });
    }
    if (/отсутствии нарушений/.test(m)) return t("alerts.msg.criticalNew", { count: f.number(a.count) });
  }
  if (p === "high") {
    const r = /«(.+?)»/.exec(m);
    if (r) return t("alerts.msg.high", { category: r[1], count: f.number(a.count) });
  }
  if (p === "medium") {
    const r = /\+(\d+)\s*%/.exec(m);
    if (r) return t("alerts.msg.medium", { pct: f.percent(num(r[1])) });
  }
  if (p === "low") {
    const r = /на (\d+)\s*%/.exec(m);
    if (r) return t("alerts.msg.low", { pct: f.percent(num(r[1])) });
  }
  return m;
}

function alertAction(a: AuditAlert, t: T): string {
  const p = priorityOf(a);
  if (p === "high") {
    const r = /«(.+?)»/.exec(a.recommended_action ?? "") ?? /«(.+?)»/.exec(a.message ?? "");
    return r ? t("alerts.act.high", { category: r[1] }) : a.recommended_action;
  }
  return t(`alerts.act.${p}`);
}

export function AlertsList({ alerts, loading }: { alerts: AuditAlert[]; loading?: boolean }) {
  const t = useT("audits");

  if (loading) {
    return (
      <ul aria-busy="true" className="divide-y divide-border-subtle">
        {Array.from({ length: 3 }, (_, i) => (
          <li key={i} className="flex flex-col gap-2.5 px-5 py-4">
            <div className="flex gap-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3.5 w-2/3" />
          </li>
        ))}
      </ul>
    );
  }

  if (!alerts.length) {
    return <EmptyState compact title={t("alerts.empty")} description={t("alerts.emptyHint")} />;
  }

  return (
    <ul className="divide-y divide-border-subtle">
      {alerts.map((a, i) => (
        <AlertItem key={`${a.org_id}-${a.level}-${i}`} alert={a} />
      ))}
    </ul>
  );
}

function AlertItem({ alert }: { alert: AuditAlert }) {
  const t = useT("audits");
  const tc = useT();
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const evidenceId = useId();
  const priority = priorityOf(alert);
  const orgLevel = normalizeRisk(alert.org_risk_level ?? alert.org_risk_index);
  const evidence = alert.evidence ?? [];

  return (
    <li className="flex flex-col gap-2 px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <RiskBadge level={priority} variant="dot" label={t(`alerts.priority.${priority}`)} className="font-medium" />
        <span aria-hidden="true" className="text-subtle-foreground">
          ·
        </span>
        <span className="text-[13px] font-semibold">{alert.org_name}</span>
        {orgLevel ? (
          <span className="ml-auto inline-flex items-center gap-2 text-xs text-muted-foreground">
            {t("alerts.orgRisk")}
            <RiskBadge
              level={orgLevel}
              label={
                alert.org_risk_index !== null
                  ? `${tc(riskLabelKey(orgLevel))} · ${f.number(alert.org_risk_index, { decimals: 1 })}`
                  : undefined
              }
            />
          </span>
        ) : null}
      </div>

      <p className="text-sm leading-relaxed">{alertMessage(alert, t, f)}</p>

      <p className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground">
        <ClipboardCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
        <span>
          <span className="sr-only">{t("alerts.action")}: </span>
          {alertAction(alert, t)}
        </span>
      </p>

      {evidence.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2.5 text-muted-foreground"
              aria-expanded={open}
              aria-controls={evidenceId}
              onClick={() => setOpen((v) => !v)}
            >
              <ChevronDown aria-hidden="true" className={cn("transition-transform", open && "rotate-180")} />
              {open ? t("alerts.hideEvidence") : t("alerts.showEvidence", { count: evidence.length })}
            </Button>
            {alert.unresolved_count !== null && alert.unresolved_count !== undefined ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {t("alerts.unresolved", { count: alert.unresolved_count, total: alert.count })}
              </span>
            ) : null}
          </div>
          {open ? (
            <div id={evidenceId} className="rounded-lg border bg-muted/40">
              <div className="border-b px-3 py-2 text-xs text-muted-foreground">{t("alerts.evidenceTitle")}</div>
              <ul className="divide-y divide-border-subtle">
                {evidence.map((e, i) => (
                  <li key={`${e.date}-${i}`} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                    <span className="w-20 shrink-0 text-muted-foreground tabular-nums">{e.date}</span>
                    <span className="min-w-0 flex-1 truncate">{e.category}</span>
                    <StatusBadge status={statusFromApi(e.status)} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
