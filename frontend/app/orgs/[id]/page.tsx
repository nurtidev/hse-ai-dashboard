"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, SearchX } from "lucide-react";

import { AskAIButton, usePageContext } from "@/components/ai";
import { BarListCard, EmptyState, ErrorState, LevelBadge, PageHeader } from "@/components/hse";
import { CreateMeasureButton, MeasureDialog } from "@/components/measures";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n";
import { useMeasures, type Measure } from "@/lib/measures";

import { DangerScale } from "../_components/DangerScale";
import { EventsFeed } from "../_components/EventsFeed";
import { FactsCard } from "../_components/FactsCard";
import { MonthlyChart } from "../_components/MonthlyChart";
import { OrgMeasures } from "../_components/OrgMeasures";
import { SignalsCard } from "../_components/SignalsCard";
import type { OrgDetail } from "../_components/types";
import { WhyCard } from "../_components/WhyCard";
import { accidentsCount } from "../_components/words";

export default function OrgPage() {
  const t = useT("orgs");
  const f = useFormat();
  const { locale } = useLocale();
  const { id } = useParams<{ id: string }>();
  const orgId = decodeURIComponent(id);

  const { data, error, loading, refetch } = useApi<OrgDetail>(
    withQuery(`/api/orgs/${encodeURIComponent(orgId)}`, { lang: locale }),
  );
  const measures = useMeasures({ org_id: orgId });
  // Последняя открытая мера остаётся в диалоге, пока он закрывается.
  const [editing, setEditing] = useState<Measure | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const openMeasure = (m: Measure) => {
    setEditing(m);
    setDialogOpen(true);
  };

  const name = data?.rating.org_name;
  // Не найдена — в крошках «Организации / Организация не найдена», а не вечный скелетон.
  usePageContext({ page: "org", org_id: orgId, title: error?.status === 404 ? t("notFound.title") : name });

  if (error?.status === 404) {
    return (
      <div className="rounded-lg border bg-card shadow-xs">
        <EmptyState
          icon={SearchX}
          title={t("notFound.title")}
          description={t("notFound.description")}
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/orgs">
                <ChevronLeft aria-hidden="true" />
                {t("notFound.back")}
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (loading || (!data && !error)) return <OrgSkeleton />;

  if (!data) {
    return (
      <>
        <PageHeader title={t("title")} />
        <div className="rounded-lg border bg-card shadow-xs">
          <ErrorState error={error} onRetry={refetch} />
        </div>
      </>
    );
  }

  const r = data.rating;
  const rankText =
    data.rank === 1
      ? t("org.rankFirst", { count: data.orgs_total })
      : t("org.rank", { rank: data.rank, count: data.orgs_total });
  const items = measures.data?.items ?? [];

  return (
    <>
      <PageHeader
        eyebrow={data.period?.to ? t("org.eyebrow", { date: f.date(data.period.to) }) : undefined}
        title={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            {r.org_name}
            <LevelBadge level={r.level ?? r.risk_index} value={r.risk_index} size="md" />
          </span>
        }
        description={rankText}
        actions={
          <>
            <AskAIButton
              variant="outline"
              label={t("org.ask")}
              question={t("org.askQuestion", { name: r.org_name })}
            />
            <CreateMeasureButton
              source={{ kind: "manual" }}
              defaults={{ org_id: r.org_id, org_name: r.org_name }}
              variant="default"
              size="default"
            />
          </>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
          <DangerScale name={r.org_name} value={r.risk_index} level={r.level} />
          <WhyCard rating={r} accidents={accidentsCount(data.incidents_by_type)} />
          <MonthlyChart monthly={data.monthly} />
          <EventsFeed events={data.events} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <SignalsCard
            orgId={r.org_id}
            orgName={r.org_name}
            signals={data.signals}
            measures={items}
            onOpenMeasure={openMeasure}
          />
          <OrgMeasures
            orgId={r.org_id}
            orgName={r.org_name}
            items={items}
            loading={measures.loading}
            error={measures.error}
            unavailable={measures.unavailable}
            onRetry={measures.refetch}
            onOpen={openMeasure}
          />
          <FactsCard data={data} />
          <BarListCard
            title={t("categories.title")}
            description={t("categories.subtitle")}
            items={data.top_categories.map((c) => ({ key: c.category, label: c.category, value: c.count }))}
            total={r.total_violations || undefined}
            limit={6}
            emptyText={t("categories.empty")}
          />
        </div>
      </div>

      <MeasureDialog
        open={dialogOpen && editing !== null}
        onOpenChange={setDialogOpen}
        measure={editing}
      />
    </>
  );
}

function OrgSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-3 w-48" />
        <Skeleton className="h-7 w-72" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          <Skeleton className="h-36 rounded-lg" />
          <Skeleton className="h-64 rounded-lg" />
          <Skeleton className="h-72 rounded-lg" />
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-48 rounded-lg" />
        </div>
      </div>
    </>
  );
}
