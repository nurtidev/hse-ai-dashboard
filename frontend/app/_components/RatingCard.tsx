"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";

import { DataTable, ErrorState, RiskBadge, SectionCard } from "@/components/hse";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { normalizeRisk, riskRank, type RiskLevel } from "@/lib/risk";
import { cn } from "@/lib/utils";

import { OrgRiskSheet } from "./OrgRiskSheet";
import type { OrgRating } from "./types";

const BAR: Record<RiskLevel, string> = {
  critical: "bg-risk-critical",
  high: "bg-risk-high",
  medium: "bg-risk-medium",
  low: "bg-risk-low",
};

type Props = {
  ratings: OrgRating[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  className?: string;
};

/** Рейтинг организаций по индексу риска; клик — разложение индекса по факторам. */
export function RatingCard({ ratings, loading, error, onRetry, className }: Props) {
  const t = useT("overview");
  const tc = useT();
  const f = useFormat();
  const [selected, setSelected] = useState<OrgRating | null>(null);
  const [open, setOpen] = useState(false);

  const openOrg = (o: OrgRating) => {
    setSelected(o);
    setOpen(true);
  };

  const columns = useMemo<ColumnDef<OrgRating>[]>(
    () => [
      {
        accessorKey: "org_name",
        header: tc("common.word.organization"),
        cell: (c) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openOrg(c.row.original);
            }}
            className="-mx-1 rounded px-1 text-left font-medium hover:text-brand focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {c.row.original.org_name}
          </button>
        ),
      },
      {
        accessorKey: "risk_index",
        header: tc("common.risk.index"),
        cell: (c) => {
          const o = c.row.original;
          const lvl = normalizeRisk(o.level) ?? normalizeRisk(o.risk_index);
          return (
            <div className="flex items-center gap-2.5">
              <div className="relative h-1.5 w-16 shrink-0 rounded-full bg-muted sm:w-20" aria-hidden="true">
                <div
                  className={cn("h-1.5 rounded-full", lvl ? BAR[lvl] : "bg-muted-foreground")}
                  style={{ width: `${Math.max(2, Math.min(100, o.risk_index))}%` }}
                />
                <div className="absolute -top-1 left-1/2 h-3.5 w-px bg-foreground/35" title={t("rating.median")} />
              </div>
              <span className="w-9 text-right text-[13px] font-medium tabular-nums">
                {f.number(o.risk_index, { decimals: 1, minDecimals: 1 })}
              </span>
            </div>
          );
        },
      },
      {
        id: "level",
        accessorFn: (r) => riskRank(normalizeRisk(r.level)),
        header: tc("common.risk.level"),
        cell: (c) => <RiskBadge level={c.row.original.level} />,
      },
      {
        accessorKey: "violations_trend_pct",
        header: () => <span title={t("rating.trendTitle")}>{t("rating.col.trend")}</span>,
        meta: { align: "right" },
        cell: (c) => <Trend value={c.getValue<number>()} />,
      },
    ],
    [t, tc, f],
  );

  return (
    <SectionCard title={t("rating.title")} description={t("rating.description")} flush className={className}>
      {error && !ratings ? (
        <ErrorState compact error={error} onRetry={onRetry} />
      ) : (
        <DataTable
          columns={columns}
          data={ratings ?? []}
          loading={loading}
          initialSort={[{ id: "risk_index", desc: true }]}
          onRowClick={openOrg}
          getRowId={(r) => r.org_id}
          emptyMessage={t("rating.empty")}
        />
      )}
      <OrgRiskSheet org={selected} open={open} onOpenChange={setOpen} />
    </SectionCard>
  );
}

function Trend({ value }: { value: number }) {
  const f = useFormat();
  const tc = useT();
  const Icon = value > 0 ? ArrowUp : value < 0 ? ArrowDown : Minus;
  return (
    <span
      className={cn(
        "inline-flex items-center justify-end gap-0.5 font-medium tabular-nums",
        value > 0 && "text-destructive",
        value < 0 && "text-brand",
        value === 0 && "text-muted-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
      {f.percent(Math.abs(value))}
      <span className="sr-only">
        {" "}
        ({tc(value > 0 ? "common.delta.worse" : value < 0 ? "common.delta.better" : "common.delta.noChange")})
      </span>
    </span>
  );
}
