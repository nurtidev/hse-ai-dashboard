"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";

import { DataTable, MeterBar, RiskBadge } from "@/components/hse";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { normalizeRisk, riskRank } from "@/lib/risk";
import { cn } from "@/lib/utils";

import type { OrgRating } from "./types";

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
          <span className="font-medium text-foreground group-hover/row:text-brand">{c.row.original.org_name}</span>
        ),
        meta: { cellClassName: "whitespace-nowrap" },
      },
      {
        accessorKey: "risk_index",
        header: tc("common.risk.index"),
        cell: (c) => (
          <span className="inline-flex items-center gap-3">
            <span className="w-9 text-right font-medium tabular-nums">
              {f.number(c.row.original.risk_index, { decimals: 1, minDecimals: 1 })}
            </span>
            <MeterBar value={c.row.original.risk_index} level={c.row.original.level} className="w-16 sm:w-20" />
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
    [t, tc, f],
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
