"use client";

import { useMemo } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowRight } from "lucide-react";

import { DataTable, ErrorState, SectionCard } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/lib/format";
import { incidentTypeKey } from "@/lib/incident-types";
import { useT } from "@/lib/i18n";

/** Элемент GET /api/incidents/for-investigation. */
export type InvestigationItem = {
  id: string;
  date: string;
  type: string;
  org_name: string;
  org_id: string;
  location: string;
  description_short: string;
};

type Props = {
  items: InvestigationItem[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
};

/** Последние тяжёлые происшествия (полного списка в API нет — берём список для ИИ-следователя). */
export function RecentIncidentsCard({ items, loading, error, onRetry }: Props) {
  const t = useT("incidents");
  const tc = useT();
  const f = useFormat();

  const columns = useMemo<ColumnDef<InvestigationItem>[]>(
    () => [
      {
        accessorKey: "date",
        header: tc("common.word.date"),
        cell: (c) => <span className="whitespace-nowrap tabular-nums">{f.date(c.getValue<string>())}</span>,
      },
      {
        id: "type",
        accessorFn: (r) => tc(`common.incidentType.${incidentTypeKey(r.type)}`),
        header: tc("common.word.type"),
        cell: (c) => <span className="whitespace-nowrap">{c.getValue<string>()}</span>,
      },
      {
        accessorKey: "org_name",
        header: tc("common.word.organization"),
        cell: (c) => <span className="whitespace-nowrap">{c.getValue<string>()}</span>,
      },
      {
        accessorKey: "location",
        header: t("table.col.location"),
        cell: (c) => <span className="whitespace-nowrap">{c.getValue<string>() || "—"}</span>,
      },
      {
        accessorKey: "description_short",
        header: t("table.col.description"),
        enableSorting: false,
        meta: { cellClassName: "min-w-72 text-muted-foreground" },
        cell: (c) => <span className="line-clamp-2">{c.getValue<string>()}</span>,
      },
    ],
    [t, tc, f],
  );

  return (
    <SectionCard
      title={t("table.title")}
      description={t("table.description")}
      flush
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href="/investigate">
            {t("table.investigate")}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      }
    >
      {error && !items.length ? (
        <ErrorState compact error={error} onRetry={onRetry} />
      ) : (
        <DataTable
          columns={columns}
          data={items}
          loading={loading}
          searchable
          initialSort={[{ id: "date", desc: true }]}
          getRowId={(r) => r.id}
          pageSize={10}
          emptyMessage={t("table.empty")}
        />
      )}
    </SectionCard>
  );
}
