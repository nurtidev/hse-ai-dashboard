"use client";

import { useId, useState } from "react";
import { ChevronDown, ClipboardCheck } from "lucide-react";

import { EmptyState, PriorityLabel, RiskBadge, StatusBadge } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { alertAction, alertMessage, alertPriority, type AuditAlert } from "@/lib/alerts";
import { useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import { normalizeRisk, riskLabelKey } from "@/lib/risk";
import { cn } from "@/lib/utils";

import { statusFromApi } from "./types";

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
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const evidenceId = useId();
  const orgLevel = normalizeRisk(alert.org_risk_level ?? alert.org_risk_index);
  const evidence = alert.evidence ?? [];

  return (
    <li className="flex flex-col gap-2 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{alert.org_name}</span>
          {orgLevel ? (
            <span title={tc("common.alert.orgRisk")} className="inline-flex">
              <span className="sr-only">{tc("common.alert.orgRisk")}: </span>
              <RiskBadge
                level={orgLevel}
                label={
                  alert.org_risk_index != null
                    ? `${tc(riskLabelKey(orgLevel))} · ${f.number(alert.org_risk_index, { decimals: 1, minDecimals: 1 })}`
                    : undefined
                }
              />
            </span>
          ) : null}
        </div>
        <PriorityLabel priority={alertPriority(alert)} />
      </div>

      <p className="text-sm leading-relaxed">{alertMessage(alert, locale)}</p>

      <p className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground">
        <ClipboardCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
        <span>
          <span className="sr-only">{tc("common.alert.action")}: </span>
          {alertAction(alert, locale)}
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
                {tc("common.alert.unresolved", { count: f.number(alert.unresolved_count), total: f.number(alert.count) })}
              </span>
            ) : null}
          </div>
          {open ? (
            <div id={evidenceId} className="rounded-lg border bg-muted/40">
              <div className="border-b px-3 py-2 text-xs text-muted-foreground">{t("alerts.evidenceTitle")}</div>
              <ul className="divide-y divide-border-subtle">
                {evidence.map((e, i) => (
                  <li key={`${e.date}-${i}`} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                    <span className="w-20 shrink-0 text-muted-foreground tabular-nums">{f.date(e.date)}</span>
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
