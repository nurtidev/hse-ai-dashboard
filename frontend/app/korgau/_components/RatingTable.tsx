"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";

import { DataTable, RiskBadge } from "@/components/hse";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { normalizeRisk, riskRank, type RiskLevel } from "@/lib/risk";
import { cn } from "@/lib/utils";

import type { OrgRating } from "./types";

const FILL: Record<RiskLevel, string> = {
  critical: "bg-risk-critical",
  high: "bg-risk-high",
  medium: "bg-risk-medium",
  low: "bg-risk-low",
};

/** Полоса индекса 0–100 с отметкой медианы (50). */
export function IndexBar({ value, level, className }: { value: number; level: unknown; className?: string }) {
  const t = useT("audits");
  const norm = normalizeRisk(level);
  const pct = Math.max(0, Math.min(100, value));
  return (
    <span
      className={cn("relative inline-block h-1.5 w-24 shrink-0 rounded-full bg-muted", className)}
      title={t("rating.medianMark")}
      aria-hidden="true"
    >
      <span
        className={cn("absolute inset-y-0 left-0 rounded-full", norm ? FILL[norm] : "bg-muted-foreground")}
        style={{ width: `${pct}%` }}
      />
      <span className="absolute -top-1 left-1/2 h-3.5 w-px -translate-x-1/2 bg-foreground/45" />
    </span>
  );
}

export function RatingTable({
  data,
  loading,
  onOpen,
}: {
  data: OrgRating[];
  loading?: boolean;
  onOpen: (org: OrgRating) => void;
}) {
  const t = useT("audits");
  const tc = useT();
  const f = useFormat();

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
              onOpen(c.row.original);
            }}
            aria-label={t("rating.openPassport", { name: c.row.original.org_name })}
            className="-mx-1 rounded px-1 text-left font-medium text-foreground hover:text-brand focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {c.row.original.org_name}
          </button>
        ),
        meta: { cellClassName: "whitespace-nowrap" },
      },
      {
        accessorKey: "risk_index",
        header: t("rating.col.index"),
        cell: (c) => (
          <span className="inline-flex items-center gap-3">
            <span className="w-9 text-right font-medium tabular-nums">
              {f.number(c.row.original.risk_index, { decimals: 1 })}
            </span>
            <IndexBar value={c.row.original.risk_index} level={c.row.original.level} />
          </span>
        ),
        
      },
      {
        id: "level",
        accessorFn: (r) => riskRank(normalizeRisk(r.level)),
        header: tc("common.risk.level"),
        cell: (c) => <RiskBadge level={c.row.original.level} />,
        sortDescFirst: false,
      },
      {
        accessorKey: "total_incidents",
        header: t("rating.col.incidents"),
        meta: { align: "right" },
        cell: (c) => f.number(c.getValue<number>()),
      },
      {
        accessorKey: "total_violations",
        header: t("rating.col.violations"),
        meta: { align: "right" },
        cell: (c) => f.number(c.getValue<number>()),
      },
      {
        accessorKey: "overdue_count",
        header: t("rating.col.overdue"),
        meta: { align: "right" },
        cell: (c) => (
          <span className="whitespace-nowrap">
            {f.number(c.row.original.overdue_count)}
            <span className="ml-1.5 text-xs text-muted-foreground">
              {f.percent(c.row.original.overdue_share, { fraction: true })}
            </span>
          </span>
        ),
      },
      {
        accessorKey: "violations_trend_pct",
        header: t("rating.col.trend"),
        meta: { align: "right" },
        cell: (c) => {
          const v = c.getValue<number>();
          return (
            <span className={cn(v > 0 && "text-destructive", v < 0 && "text-brand")}>
              {f.percent(v, { signed: true })}
            </span>
          );
        },
      },
      {
        id: "open",
        header: () => <span className="sr-only">{tc("common.action.details")}</span>,
        enableSorting: false,
        cell: () => (
          <ChevronRight
            aria-hidden="true"
            className="size-4 text-subtle-foreground group-hover/row:text-foreground"
          />
        ),
        meta: { cellClassName: "w-8 pr-3 pl-0", headerClassName: "w-8" },
      },
    ],
    [t, tc, f, onOpen],
  );

  return (
    <DataTable
      columns={columns}
      data={data}
      loading={loading}
      initialSort={[{ id: "risk_index", desc: true }]}
      onRowClick={onOpen}
      getRowId={(r) => r.org_id}
      emptyMessage={t("rating.empty")}
    />
  );
}
