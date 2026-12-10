"use client";

import Link from "next/link";
import { Building2 } from "lucide-react";

import { AskAIButton, usePageContext } from "@/components/ai";
import { EmptyState, ErrorState, PageHeader } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/api";
import { useT } from "@/lib/i18n";

import { OrgList, OrgListSkeleton } from "./_components/OrgList";
import type { OrgsResponse } from "./_components/types";

export default function OrgsPage() {
  const t = useT("orgs");
  const tc = useT();
  const { data, error, loading, refetch } = useApi<OrgsResponse>("/api/orgs");
  usePageContext({ page: "orgs" });

  const orgs = data?.orgs ?? [];

  return (
    <>
      <PageHeader
        eyebrow={t("list.eyebrow")}
        title={t("title")}
        description={t("subtitle")}
        actions={<AskAIButton variant="outline" question={tc("ai.suggest.orgs.1")} />}
      />
      {loading ? (
        <OrgListSkeleton />
      ) : error && !data ? (
        <div className="rounded-lg border bg-card shadow-xs">
          <ErrorState error={error} onRetry={refetch} />
        </div>
      ) : orgs.length === 0 ? (
        <div className="rounded-lg border bg-card shadow-xs">
          <EmptyState
            icon={Building2}
            title={t("list.empty.title")}
            description={t("list.empty.description")}
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/data">{tc("common.nav.data")}</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <OrgList orgs={orgs} />
      )}
    </>
  );
}
