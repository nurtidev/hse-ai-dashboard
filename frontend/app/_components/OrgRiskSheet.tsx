"use client";

import Link from "next/link";
import { ArrowRight, X } from "lucide-react";

import { RiskBadge } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { normalizeRisk, type RiskLevel } from "@/lib/risk";
import { cn } from "@/lib/utils";

import type { OrgRating, RiskFactor } from "./types";

const FACTOR_KEYS = ["severity", "violations", "overdue", "trend"] as const;
type FactorKey = (typeof FACTOR_KEYS)[number];

const BAR: Record<RiskLevel, string> = {
  critical: "bg-risk-critical",
  high: "bg-risk-high",
  medium: "bg-risk-medium",
  low: "bg-risk-low",
};

type Props = { org: OrgRating | null; open: boolean; onOpenChange: (open: boolean) => void };

/** Разложение индекса риска организации по факторам: вклад и отношение к медиане. */
export function OrgRiskSheet({ org, open, onOpenChange }: Props) {
  const t = useT("overview");
  const tc = useT();
  const f = useFormat();

  const level = org ? (normalizeRisk(org.level) ?? normalizeRisk(org.risk_index)) : null;
  const factors = org?.factors ?? [];
  const maxContribution = Math.max(1, ...factors.map((x) => x.contribution));

  const factorLabel = (x: RiskFactor) =>
    (FACTOR_KEYS as readonly string[]).includes(x.key) ? t(`factor.${x.key as FactorKey}`) : x.label;

  const ratioText = (ratio: number) => {
    if (ratio >= 0.95 && ratio <= 1.05) return t("sheet.ratioEqual");
    if (ratio > 1) return t("sheet.ratioAbove", { x: f.number(ratio, { decimals: 1 }) });
    if (ratio <= 0) return t("sheet.ratioNone");
    return t("sheet.ratioBelow", { x: f.number(1 / ratio, { decimals: 1 }) });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent showCloseButton={false} className="w-full gap-0 sm:max-w-md">
        {org ? (
          <>
            <SheetHeader className="flex-row items-start justify-between gap-4 border-b px-5 py-4">
              <div className="min-w-0 space-y-2">
                <SheetTitle className="text-base font-semibold">{org.org_name}</SheetTitle>
                <SheetDescription asChild>
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskBadge level={level} size="md" />
                    <span className="text-sm font-medium text-foreground tabular-nums">
                      {tc("common.risk.index")}: {t("sheet.indexOf", { value: f.number(org.risk_index, { decimals: 1 }) })}
                    </span>
                  </div>
                </SheetDescription>
              </div>
              <SheetClose asChild>
                <Button variant="ghost" size="icon-sm" aria-label={tc("common.action.close")}>
                  <X aria-hidden="true" />
                </Button>
              </SheetClose>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto px-5 py-5">
              <p className="text-[13px] leading-relaxed text-muted-foreground">{t("sheet.explain")}</p>

              <h3 className="mt-5 mb-3 text-sm font-semibold">{t("sheet.factorsTitle")}</h3>
              <ul className="flex flex-col gap-4">
                {factors.map((x) => (
                  <li key={x.key} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[13px] font-medium">{factorLabel(x)}</span>
                      <span className="shrink-0 text-[13px] font-semibold tabular-nums">
                        +{t("sheet.points", { value: f.number(x.contribution, { decimals: 1 }), count: x.contribution })}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted" aria-hidden="true">
                      <div
                        className={cn("h-1.5 rounded-full", level ? BAR[level] : "bg-muted-foreground")}
                        style={{ width: `${(x.contribution / maxContribution) * 100}%` }}
                      />
                    </div>
                    <div className="flex justify-between gap-3 text-xs text-muted-foreground">
                      <span className={cn(x.ratio_to_median > 1.05 && "font-medium text-foreground")}>
                        {ratioText(x.ratio_to_median)}
                      </span>
                      <span className="tabular-nums">{t("sheet.weight", { pct: f.percent(x.weight, { fraction: true }) })}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-baseline justify-between border-t pt-3 text-sm">
                <span className="font-medium">{tc("common.word.total")}</span>
                <span className="font-semibold tabular-nums">{t("sheet.indexOf", { value: f.number(org.risk_index, { decimals: 1 }) })}</span>
              </div>

              <h3 className="mt-6 mb-2 text-sm font-semibold">{t("sheet.factsTitle")}</h3>
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border">
                <Fact label={t("sheet.fact.incidents")} value={f.number(org.total_incidents)} />
                <Fact label={t("sheet.fact.violations")} value={f.number(org.total_violations)} />
                <Fact
                  label={t("sheet.fact.overdue")}
                  value={`${f.number(org.overdue_count)} · ${f.percent(org.overdue_share, { fraction: true })}`}
                />
                <Fact label={t("sheet.fact.trend")} value={f.percent(org.violations_trend_pct, { signed: true })} />
              </dl>
            </div>

            <div className="border-t px-5 py-3">
              <Button variant="outline" size="sm" asChild>
                <Link href="/korgau">
                  {t("sheet.openAudits")}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card px-3 py-2.5">
      <dt className="text-xs leading-snug text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-[15px] font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
