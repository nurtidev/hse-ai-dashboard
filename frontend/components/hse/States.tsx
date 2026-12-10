"use client";

import type { ReactNode } from "react";
import { CircleAlert, Inbox, RotateCw, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* EmptyState                                                          */
/* ------------------------------------------------------------------ */

export type EmptyStateProps = {
  title?: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  /** Кнопка или ссылка: «Загрузить данные». */
  action?: ReactNode;
  /** Компактный вариант для карточек и графиков. */
  compact?: boolean;
  className?: string;
};

export function EmptyState({ title, description, icon: Icon = Inbox, action, compact, className }: EmptyStateProps) {
  const t = useT();
  // undefined — общий текст; пустая строка или null — без описания.
  const desc = description === undefined ? t("common.empty.description") : description;
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center",
        compact ? "px-4 py-8" : "px-6 py-14",
        className,
      )}
    >
      <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon aria-hidden="true" className="size-[18px]" />
      </div>
      <div className="text-sm font-medium">{title ?? t("common.empty.title")}</div>
      {desc ? <div className="max-w-sm text-[13px] text-muted-foreground">{desc}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ErrorState                                                          */
/* ------------------------------------------------------------------ */

export type ErrorStateProps = {
  /** Ошибка из useApi/apiFetch — по ней подбирается текст. */
  error?: unknown;
  title?: ReactNode;
  description?: ReactNode;
  onRetry?: () => void;
  compact?: boolean;
  className?: string;
};

export function ErrorState({ error, title, description, onRetry, compact, className }: ErrorStateProps) {
  const t = useT();
  let detail: string = t("common.error.description");
  if (error instanceof ApiError) {
    detail = error.status === 0 ? t("common.error.network") : t("common.error.server", { status: error.status });
  }
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center",
        compact ? "px-4 py-8" : "px-6 py-14",
        className,
      )}
    >
      <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-destructive">
        <CircleAlert aria-hidden="true" className="size-[18px]" />
      </div>
      <div className="text-sm font-medium">{title ?? t("common.error.title")}</div>
      <div className="max-w-sm text-[13px] text-muted-foreground">{description ?? detail}</div>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
          <RotateCw aria-hidden="true" />
          {t("common.action.retry")}
        </Button>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Скелетоны                                                           */
/* ------------------------------------------------------------------ */

/** Сетка ряда KPI по числу карточек: 3, 4 или 5 колонок на широком экране. */
export function kpiGridClass(count: number): string {
  if (count >= 5) return "grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5";
  if (count === 4) return "grid gap-3 sm:grid-cols-2 xl:grid-cols-4";
  return "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";
}

/** Ряд KPI-карточек во время загрузки. Сетка совпадает с kpiGridClass(count). */
export function KpiRowSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div aria-busy="true" className={cn(kpiGridClass(count), className)}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4 shadow-xs">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-3 w-36" />
        </div>
      ))}
    </div>
  );
}

/** Заглушка графика заданной высоты (рендерится внутри карточки). */
export function ChartSkeleton({ height = 240, className }: { height?: number; className?: string }) {
  return (
    <div aria-busy="true" className={cn("flex w-full flex-col justify-end gap-3", className)} style={{ height }}>
      <div className="flex flex-1 items-end gap-2">
        {[38, 52, 44, 63, 58, 71, 49, 66, 54, 60, 47, 69].map((h, i) => (
          <Skeleton key={i} className="flex-1 rounded-sm" style={{ height: `${h}%` }} />
        ))}
      </div>
      <Skeleton className="h-3 w-full" />
    </div>
  );
}

/** Заглушка таблицы. */
export function TableSkeleton({ rows = 6, columns = 4, className }: { rows?: number; columns?: number; className?: string }) {
  return (
    <div aria-busy="true" className={cn("w-full", className)}>
      <div className="flex gap-4 border-b px-4 py-2.5">
        {Array.from({ length: columns }, (_, c) => (
          <Skeleton key={c} className={cn("h-3", c === 0 ? "w-40" : "ml-auto w-16")} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-4 border-b border-border-subtle px-4 py-3 last:border-0">
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} className={cn("h-3.5", c === 0 ? "w-48" : "ml-auto w-14")} />
          ))}
        </div>
      ))}
    </div>
  );
}
