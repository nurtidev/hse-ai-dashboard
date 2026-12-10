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
import { cn } from "@/lib/utils";

/** Элемент GET /api/incidents/list → items[]. */
export type IncidentListItem = {
  id: string;
  date: string;
  time: string;
  type: string;
  serious: boolean;
  org_id: string;
  org_name: string;
  location: string;
  description: string;
  cause: string;
  /** «Открыто» | «Расследуется» | «Закрыто» */
  status: string;
};

export type IncidentListResponse = { total: number; items: IncidentListItem[] };

type IncidentStatus = "open" | "investigating" | "closed";

/** Статус происшествия из данных → ключ словаря. Нераспознанный — показываем как есть. */
export function incidentStatusKey(value: string | null | undefined): IncidentStatus | null {
  const s = (value ?? "").trim().toLowerCase();
  if (s === "открыто") return "open";
  if (s === "расследуется") return "investigating";
  if (s === "закрыто") return "closed";
  return null;
}

/** Статус происшествия — нейтральные цвета: зелёный в системе только для «Устранено». */
const STATUS_STYLE: Record<IncidentStatus, string> = {
  open: "bg-secondary text-secondary-foreground",
  investigating: "bg-brand-muted text-brand-strong",
  closed: "border text-muted-foreground",
};

function IncidentStatusBadge({ value }: { value: string }) {
  const t = useT("incidents");
  const key = incidentStatusKey(value);
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium whitespace-nowrap",
        key ? STATUS_STYLE[key] : "bg-secondary text-secondary-foreground",
      )}
    >
      {key ? t(`status.${key}`) : value}
    </span>
  );
}

type Props = {
  data: IncidentListResponse | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
};

/** Последние происшествия всех типов со статусом; фильтры страницы применяются на сервере. */
export function RecentIncidentsCard({ data, loading, error, onRetry }: Props) {
  const t = useT("incidents");
  const tc = useT();
  const f = useFormat();
  const items = useMemo(() => data?.items ?? [], [data]);

  const columns = useMemo<ColumnDef<IncidentListItem>[]>(
    () => [
      {
        id: "date",
        accessorFn: (r) => `${r.date} ${r.time}`,
        header: tc("common.word.date"),
        cell: (c) => (
          <span className="whitespace-nowrap tabular-nums">
            {f.date(c.row.original.date)}
            {c.row.original.time ? <span className="ml-1.5 text-muted-foreground">{c.row.original.time}</span> : null}
          </span>
        ),
      },
      {
        id: "type",
        accessorFn: (r) => tc(`common.incidentType.${incidentTypeKey(r.type)}`),
        header: tc("common.word.type"),
        cell: (c) => <span className="block min-w-32 max-w-48">{c.getValue<string>()}</span>,
      },
      {
        id: "status",
        accessorFn: (r) => {
          const key = incidentStatusKey(r.status);
          return key ? t(`status.${key}`) : r.status;
        },
        header: tc("common.word.status"),
        cell: (c) => <IncidentStatusBadge value={c.row.original.status} />,
      },
      {
        accessorKey: "org_name",
        header: tc("common.word.organization"),
        cell: (c) => <span className="whitespace-nowrap">{c.getValue<string>()}</span>,
      },
      {
        accessorKey: "location",
        header: tc("common.word.location"),
        cell: (c) => <span className="block min-w-32 max-w-48">{c.getValue<string>() || "—"}</span>,
      },
      {
        accessorKey: "description",
        header: tc("common.word.description"),
        enableSorting: false,
        meta: { cellClassName: "min-w-72 text-muted-foreground" },
        cell: (c) => <span className="line-clamp-2">{c.getValue<string>()}</span>,
      },
    ],
    [t, tc, f],
  );

  const total = data?.total ?? 0;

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
      footer={
        data && total > items.length ? (
          <span className="tabular-nums">
            {t("table.shown", { shown: f.number(items.length), total: f.number(total) })}
          </span>
        ) : undefined
      }
    >
      {error && !data ? (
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
