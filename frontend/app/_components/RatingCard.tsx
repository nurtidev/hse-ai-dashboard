"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";

import { DataTable, ErrorState, MeterBar, RiskBadge, SectionCard } from "@/components/hse";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { normalizeRisk, riskRank } from "@/lib/risk";
import { cn } from "@/lib/utils";

import { OrgRiskSheet } from "./OrgRiskSheet";
import type { OrgRating } from "./types";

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
        cell: (c) => <span className="font-medium group-hover/row:text-brand">{c.row.original.org_name}</span>,
      },
      {
        accessorKey: "risk_index",
        header: tc("common.risk.index"),
        cell: (c) => {
          const o = c.row.original;
          return (
            <span className="inline-flex items-center gap-3">
              <span className="w-9 text-right font-medium tabular-nums">
                {f.number(o.risk_index, { decimals: 1, minDecimals: 1 })}
              </span>
              <MeterBar value={o.risk_index} level={o.level} className="w-16 sm:w-20" />
            </span>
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
