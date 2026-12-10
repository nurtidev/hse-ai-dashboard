"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocale, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { EmptyState, TableSkeleton } from "./States";

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** "right" — для чисел (по умолчанию left). */
    align?: "left" | "right" | "center";
    headerClassName?: string;
    cellClassName?: string;
  }
}

export type DataTableProps<T> = {
  columns: ColumnDef<T, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  data: T[];
  loading?: boolean;
  /** Поле поиска по всем текстовым колонкам. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Начальная сортировка: [{ id: "risk_index", desc: true }]. */
  initialSort?: SortingState;
  /** Элементы справа от поиска (фильтры, экспорт). */
  toolbar?: ReactNode;
  /** Клик по строке. Строки становятся доступны с клавиатуры: Tab, Enter или пробел. */
  onRowClick?: (row: T) => void;
  getRowId?: (row: T, index: number) => string;
  /** Пагинация по N строк. Без неё показываются все строки. */
  pageSize?: number;
  emptyMessage?: ReactNode;
  /** Максимальная высота тела со скроллом и липкой шапкой. */
  maxHeight?: number | string;
  className?: string;
};

const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

/**
 * Плотная таблица на @tanstack/react-table v8: сортировка по клику на заголовок, поиск,
 * числа справа (meta.align = "right"), опциональная пагинация.
 */
export function DataTable<T>({
  columns,
  data,
  loading,
  searchable,
  searchPlaceholder,
  initialSort = [],
  toolbar,
  onRowClick,
  getRowId,
  pageSize,
  emptyMessage,
  maxHeight,
  className,
}: DataTableProps<T>) {
  const t = useT();
  const { locale } = useLocale();
  const [sorting, setSorting] = useState<SortingState>(initialSort);
  // TanStack кэширует значения accessorFn в строках и пересобирает их только при смене data.
  // Колонки с переводом (тип происшествия и т.п.) иначе остаются на прежнем языке после RU/KK.
  const tableData = useMemo(() => (locale ? data.slice() : data), [data, locale]);
  const [globalFilter, setGlobalFilter] = useState("");

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table v8 не мемоизируется компилятором
  const table = useReactTable({
    data: tableData,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    ...(pageSize ? { getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize, pageIndex: 0 } } } : {}),
  });

  const rows = table.getRowModel().rows;
  const showToolbar = searchable || toolbar;

  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      {showToolbar ? (
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          {searchable ? (
            <div className="relative w-full max-w-xs">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                placeholder={searchPlaceholder ?? t("common.action.search")}
                aria-label={t("common.table.search")}
                className="h-8 pl-8"
              />
            </div>
          ) : null}
          {toolbar ? <div className="ml-auto flex items-center gap-2">{toolbar}</div> : null}
        </div>
      ) : null}

      {loading ? (
        <TableSkeleton />
      ) : (
        <div className="relative w-full overflow-auto" style={maxHeight ? { maxHeight } : undefined}>
          <table className="w-full caption-bottom border-separate border-spacing-0 text-[13px]">
            <thead className={cn(maxHeight && "sticky top-0 z-10")}>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const meta = header.column.columnDef.meta;
                    const align = meta?.align ?? "left";
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    const content = header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext());
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                        className={cn(
                          "h-9 border-b bg-muted/60 px-4 font-medium whitespace-nowrap text-muted-foreground",
                          ALIGN[align],
                          meta?.headerClassName,
                        )}
                        style={header.column.columnDef.size !== 150 ? { width: header.getSize() } : undefined}
                      >
                        {canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={cn(
                              "-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
                              align === "right" && "flex-row-reverse",
                            )}
                          >
                            {content}
                            {sorted === "asc" ? (
                              <ArrowUp aria-hidden="true" className="size-3.5" />
                            ) : sorted === "desc" ? (
                              <ArrowDown aria-hidden="true" className="size-3.5" />
                            ) : (
                              <ChevronsUpDown aria-hidden="true" className="size-3.5 opacity-50" />
                            )}
                          </button>
                        ) : (
                          content
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={table.getAllLeafColumns().length}>
                    <EmptyState
                      compact
                      title={globalFilter ? t("common.empty.search") : undefined}
                      description={globalFilter ? "" : emptyMessage}
                    />
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    onKeyDown={
                      onRowClick
                        ? (e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onRowClick(row.original);
                            }
                          }
                        : undefined
                    }
                    className={cn(
                      "group/row transition-colors hover:bg-muted/50",
                      onRowClick &&
                        "cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta;
                      const align = meta?.align ?? "left";
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            "border-b border-border-subtle px-4 py-2.5 align-middle group-last/row:border-0",
                            ALIGN[align],
                            align === "right" && "tabular-nums",
                            meta?.cellClassName,
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {pageSize && !loading && table.getPageCount() > 1 ? (
        <div className="flex items-center justify-between gap-2 border-t px-4 py-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {table.getState().pagination.pageIndex + 1} / {table.getPageCount()} ·{" "}
            {t("common.count.rows", { count: table.getFilteredRowModel().rows.length })}
          </span>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              aria-label={t("common.table.prevPage")}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              aria-label={t("common.table.nextPage")}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
