"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Database, Send } from "lucide-react";

import { usePageContext } from "@/components/ai";
import { EmptyState, ErrorState, PageHeader } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import type { LeadingIndicator } from "@/lib/leading";
import { onMeasuresChanged } from "@/lib/measures";

import { EarlySignalCard } from "./_components/EarlySignalCard";
import { MeasuresCard, OrgsCard, RecentIncidentsCard } from "./_components/SideCards";
import { incompleteMonthOf, lastCompleteMonths, type MonthCount, type Summary } from "./_components/summary";
import { SummaryLead } from "./_components/SummaryLead";
import { TodoCard } from "./_components/TodoCard";
import { YearStrip, YearStripSkeleton } from "./_components/YearStrip";

type Monthly = { monthly_series: MonthCount[] };

export default function SummaryPage() {
  const t = useT("overview");
  const tc = useT();
  const f = useFormat();
  const { locale } = useLocale();
  usePageContext({ page: "summary" });

  const summary = useApi<Summary>(withQuery("/api/summary", { lang: locale }));
  const leading = useApi<LeadingIndicator>("/api/korgau/leading-indicator");
  const incStats = useApi<Monthly>("/api/incidents/stats");
  const audStats = useApi<Monthly>("/api/korgau/stats");

  // После создания меры обновить «Мера назначена» и счётчики.
  const refetchSummary = summary.refetch;
  useEffect(() => onMeasuresChanged(refetchSummary), [refetchSummary]);

  const data = summary.data;
  const incomplete = incompleteMonthOf(data?.data_end);
  const sparkline = lastCompleteMonths(incStats.data?.monthly_series, incomplete, 12).map((m) => m.count);
  const isEmpty = data !== undefined && data.incidents_12m === 0 && data.violations_12m === 0 && data.orgs.length === 0;

  const header = (
    <PageHeader
      title={data?.data_end ? t("heading", { date: f.dateLong(data.data_end) }) : t("title")}
      description={
        summary.loading ? (
          // Внутри <p> заголовка — только span: Skeleton рендерит div.
          <span className="flex flex-col gap-1.5 pt-1" aria-busy="true">
            <span className="block h-4 w-[28rem] max-w-full animate-pulse rounded-md bg-muted" />
            <span className="block h-4 w-80 max-w-full animate-pulse rounded-md bg-muted" />
          </span>
        ) : data && !isEmpty ? (
          <span className="text-[15px] text-foreground/80">
            <SummaryLead data={data} />
          </span>
        ) : undefined
      }
      actions={
        <>
          {data?.data_end ? <span className="text-xs text-muted-foreground">{t("asOf", { date: f.date(data.data_end) })}</span> : null}
          <Button asChild variant="outline" className="print:hidden">
            <Link href="/reports?tab=mailing">
              <Send aria-hidden="true" />
              {t("send")}
            </Link>
          </Button>
        </>
      }
    />
  );

  if (summary.error && !data) {
    return (
      <>
        {header}
        <div className="rounded-lg border bg-card shadow-xs">
          <ErrorState error={summary.error} onRetry={summary.refetch} />
        </div>
      </>
    );
  }

  if (isEmpty) {
    return (
      <>
        {header}
        <div className="rounded-lg border bg-card shadow-xs">
          <EmptyState
            icon={Database}
            title={t("empty.title")}
            description={t("empty.description")}
            action={
              <Button asChild>
                <Link href="/data">{tc("common.nav.data")}</Link>
              </Button>
            }
          />
        </div>
      </>
    );
  }

  return (
    <>
      {header}

      {data ? <YearStrip data={data} sparkline={sparkline} /> : <YearStripSkeleton />}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {data ? <TodoCard data={data} /> : <CardSkeleton rows={3} />}
          <EarlySignalCard
            leading={leading.data}
            incidents={incStats.data?.monthly_series}
            violations={audStats.data?.monthly_series}
            incompleteMonth={incomplete}
            orgs={data?.orgs ?? []}
            loading={leading.loading || incStats.loading || audStats.loading || !data}
            error={leading.error ?? incStats.error ?? audStats.error}
            onRetry={() => {
              leading.refetch();
              incStats.refetch();
              audStats.refetch();
            }}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {data ? (
            <>
              <OrgsCard data={data} />
              <MeasuresCard data={data} />
              <RecentIncidentsCard data={data} />
            </>
          ) : (
            <>
              <CardSkeleton rows={5} />
              <CardSkeleton rows={2} />
              <CardSkeleton rows={3} />
            </>
          )}
        </div>
      </div>
    </>
  );
}

function CardSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4 rounded-lg border bg-card px-5 py-4 shadow-xs">
      <Skeleton className="h-4 w-40" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}
