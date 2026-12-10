"use client";

import { useState } from "react";
import { ArrowRight, BellOff } from "lucide-react";

import { EmptyState, ErrorState, PriorityLabel, RiskBadge, SectionCard } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { alertAction, alertMessage, alertPriority, type AuditAlert } from "@/lib/alerts";
import { useLocale, useT } from "@/lib/i18n";
import { normalizeRisk, riskLabelKey } from "@/lib/risk";


const VISIBLE = 3;

type Props = {
  alerts: AuditAlert[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  className?: string;
};

/** Сигналы аудитов: приоритет сигнала, организация с её уровнем риска, сообщение, действие. */
export function AlertsCard({ alerts, loading, error, onRetry, className }: Props) {
  const t = useT("overview");
  const tc = useT();
  const f = useFormat();
  const { locale } = useLocale();
  const [expanded, setExpanded] = useState(false);

  const list = alerts ?? [];
  const shown = expanded ? list : list.slice(0, VISIBLE);

  return (
    <SectionCard
      title={t("alerts.title")}
      description={t("alerts.description")}
      flush
      className={className}
      footer={
        list.length > VISIBLE ? (
          <Button variant="ghost" size="sm" className="-ml-2.5" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
            {expanded ? t("alerts.showLess") : t("alerts.showAll", { count: list.length })}
          </Button>
        ) : undefined
      }
    >
      {loading ? (
        <ul aria-busy="true" className="divide-y divide-border-subtle">
          {Array.from({ length: 3 }, (_, i) => (
            <li key={i} className="flex flex-col gap-2 px-5 py-4">
              <div className="flex justify-between">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-28" />
              </div>
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3.5 w-3/5" />
            </li>
          ))}
        </ul>
      ) : error && !alerts ? (
        <ErrorState compact error={error} onRetry={onRetry} />
      ) : !list.length ? (
        <EmptyState compact icon={BellOff} title={t("alerts.empty")} description={t("alerts.emptyHint")} />
      ) : (
        <ul className="divide-y divide-border-subtle">
          {shown.map((a, i) => {
            const orgLevel = normalizeRisk(a.org_risk_level);
            return (
              <li key={`${a.org_id}-${i}`} className="flex flex-col gap-1.5 px-5 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-semibold">{a.org_name}</span>
                    {orgLevel ? (
                      <span title={`${tc("common.alert.orgRisk")}: ${tc(riskLabelKey(orgLevel))}`} className="inline-flex">
                        <span className="sr-only">{tc("common.alert.orgRisk")}: </span>
                        <RiskBadge level={orgLevel} />
                      </span>
                    ) : null}
                  </div>
                  <PriorityLabel priority={alertPriority(a)} />
                </div>
                <p className="text-[13px] leading-snug text-foreground">{alertMessage(a, locale)}</p>
                <p className="flex items-start gap-1.5 text-[13px] leading-snug text-muted-foreground">
                  <ArrowRight aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    <span className="sr-only">{tc("common.alert.action")}: </span>
                    {alertAction(a, locale)}
                  </span>
                </p>
                {a.unresolved_count != null && a.unresolved_count > 0 ? (
                  <p className="text-xs font-medium text-destructive tabular-nums">
                    {tc("common.alert.unresolved", { count: f.number(a.unresolved_count), total: f.number(a.count) })}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
