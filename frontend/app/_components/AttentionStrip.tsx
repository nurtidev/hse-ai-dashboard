"use client";

import { ShieldCheck, TriangleAlert } from "lucide-react";

import { ErrorState, PriorityChip, RiskBadge } from "@/components/hse";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/format";
import { alertMessage, alertPriority, PRIORITIES, type AuditAlert, type Priority } from "@/lib/alerts";
import { useLocale, useT } from "@/lib/i18n";
import { normalizeRisk, RISK_LEVELS, riskLabelKey, type RiskLevel } from "@/lib/risk";
import { cn } from "@/lib/utils";

import type { OrgRating } from "./types";

type Props = {
  alerts: AuditAlert[] | undefined;
  ratings: OrgRating[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
};

/** Полоса «Требует внимания»: самый срочный сигнал + организации с высоким и критическим риском. */
export function AttentionStrip({ alerts, ratings, loading, error, onRetry }: Props) {
  const t = useT("overview");
  const tc = useT();
  const f = useFormat();
  const { locale } = useLocale();

  if (loading) {
    return (
      <section aria-busy="true" className="flex flex-wrap items-center gap-5 rounded-lg border bg-card px-5 py-4 shadow-xs">
        <Skeleton className="size-10 rounded-lg" />
        <div className="flex min-w-64 flex-1 flex-col gap-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-4 w-3/4" />
        </div>
        <Skeleton className="h-6 w-56 rounded-full" />
      </section>
    );
  }
  if (error && !alerts && !ratings) {
    return (
      <section className="rounded-lg border bg-card shadow-xs">
        <ErrorState compact error={error} onRetry={onRetry} />
      </section>
    );
  }

  const list = alerts ?? [];
  const orgs = ratings ?? [];
  const urgent = list.find((a) => ["critical", "high", "medium"].includes(alertPriority(a)));
  const riskOrgs = orgs.filter((o) => {
    const lvl = normalizeRisk(o.level);
    return lvl === "critical" || lvl === "high";
  });
  const worst: RiskLevel | null = riskOrgs.some((o) => normalizeRisk(o.level) === "critical")
    ? "critical"
    : riskOrgs.length
      ? "high"
      : null;
  const needsAttention = Boolean(urgent) || riskOrgs.length > 0;

  const headline = urgent
    ? `${urgent.org_name}: ${alertMessage(urgent, locale)}.`
    : alerts
      ? t("attention.calmAlerts")
      : null;
  const riskLine = ratings
    ? riskOrgs.length
      ? t("attention.riskOrgs", {
          names: riskOrgs.map((o) => o.org_name).join(", "),
          count: riskOrgs.length,
          total: orgs.length,
        })
      : t("attention.noRiskOrgs")
    : null;

  const byPriority = PRIORITIES.map((p) => ({ p, n: list.filter((a) => alertPriority(a) === p).length })).filter(
    (x) => x.n > 0,
  ) as { p: Priority; n: number }[];
  const byRisk = RISK_LEVELS.map((lvl) => ({ lvl, n: orgs.filter((o) => normalizeRisk(o.level) === lvl).length })).filter(
    (x) => x.n > 0,
  );

  const Icon = needsAttention ? TriangleAlert : ShieldCheck;

  return (
    <section
      aria-label={needsAttention ? t("attention.title") : t("attention.calmTitle")}
      className="flex flex-col gap-4 rounded-lg border bg-card px-5 py-4 shadow-xs lg:flex-row lg:items-center lg:gap-6"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-lg",
            worst === "critical" && "bg-risk-critical-muted text-risk-critical-foreground",
            worst === "high" && "bg-risk-high-muted text-risk-high-foreground",
            !worst && needsAttention && "bg-muted text-foreground",
            !needsAttention && "bg-brand-muted text-brand-strong",
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
        </div>
        <div className="min-w-0 space-y-1">
          <div
            className={cn(
              "text-xs font-semibold tracking-wide uppercase",
              needsAttention ? "text-foreground" : "text-brand-strong",
            )}
          >
            {needsAttention ? t("attention.title") : t("attention.calmTitle")}
          </div>
          {headline ? <p className="text-[15px] leading-snug font-semibold text-foreground">{headline}</p> : null}
          {riskLine ? <p className="text-[13px] leading-snug text-muted-foreground">{riskLine}</p> : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 border-t pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 w-full text-xs whitespace-nowrap text-muted-foreground sm:w-auto lg:min-w-40">{t("attention.priorityLabel")}</span>
          {byPriority.length ? (
            byPriority.map(({ p, n }) => <PriorityChip key={p} priority={p} count={n} />)
          ) : (
            <span className="text-xs text-muted-foreground">{t("attention.noSignals")}</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 w-full text-xs whitespace-nowrap text-muted-foreground sm:w-auto lg:min-w-40">{t("attention.riskLabel")}</span>
          {byRisk.map(({ lvl, n }) => (
            <RiskBadge key={lvl} level={lvl} size="md" label={`${tc(riskLabelKey(lvl))} · ${f.number(n)}`} />
          ))}
        </div>
      </div>
    </section>
  );
}
