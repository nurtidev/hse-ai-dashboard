"use client";

import { useParams } from "next/navigation";
import { Construction } from "lucide-react";

import { usePageContext } from "@/components/ai/AskAI";
import { EmptyState, PageHeader } from "@/components/hse";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/lib/api";
import { useT } from "@/lib/i18n";

type RatingsResponse = { ratings: { org_id: string; org_name: string }[] };

/** Заглушка страницы организации: название — в заголовке и хлебных крошках (через usePageContext). */
export default function OrgPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const orgId = decodeURIComponent(id);
  const { data, loading } = useApi<RatingsResponse>("/api/korgau/ratings");
  const name = data?.ratings.find((r) => r.org_id === orgId)?.org_name;

  usePageContext({ page: "org", org_id: orgId, title: name });

  return (
    <>
      <PageHeader title={name ?? (loading ? <Skeleton className="h-7 w-56" /> : t("orgs.title"))} />
      <div className="rounded-lg border bg-card shadow-xs">
        <EmptyState icon={Construction} title={t("common.stub.title")} description={t("common.stub.description")} />
      </div>
    </>
  );
}
