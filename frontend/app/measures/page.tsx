"use client";

import { useRef, useState } from "react";
import { ListChecks } from "lucide-react";
import { toast } from "sonner";

import { usePageContext } from "@/components/ai";
import { EmptyState, ErrorState, PageHeader, SectionCard } from "@/components/hse";
import { CreateMeasureButton, MeasureDialog } from "@/components/measures";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  isMeasuresUnavailable,
  updateMeasure,
  useMeasures,
  type Measure,
  type MeasureStatus,
} from "@/lib/measures";

import { AiProposals } from "./_components/AiProposals";
import { doneWithin30d } from "./_components/helpers";
import { BoardSkeleton, MeasuresBoard } from "./_components/MeasuresBoard";

type OrgOption = { org_id: string; org_name: string };

const ALL = "__all";

export default function MeasuresPage() {
  const t = useT("measures");
  const [orgId, setOrgId] = useState<string>(ALL);
  const org = orgId === ALL ? undefined : orgId;
  usePageContext({ page: "measures", org_id: org });

  // Все меры одним запросом: фильтр по организации — на клиенте, а «Уже в мерах» сверяется со всеми.
  const { data, error, loading, refetch, unavailable } = useMeasures({});
  const orgs = useApi<{ orgs: OrgOption[] }>("/api/orgs");

  const all = data?.items ?? [];
  const items = org ? all.filter((m) => m.org_id === org) : all;

  // Список организаций: из /api/orgs, а пока он не пришёл — из самих мер.
  const orgOptions: OrgOption[] = orgs.data?.orgs?.length
    ? orgs.data.orgs.map(({ org_id, org_name }) => ({ org_id, org_name }))
    : [...new Map(all.filter((m) => m.org_id).map((m) => [m.org_id!, m.org_name ?? m.org_id!])).entries()].map(
        ([org_id, org_name]) => ({ org_id, org_name }),
      );
  orgOptions.sort((a, b) => a.org_name.localeCompare(b.org_name, "ru"));
  const orgName = orgOptions.find((o) => o.org_id === org)?.org_name ?? null;

  // Мера в диалоге остаётся после закрытия, чтобы заголовок не менялся во время анимации.
  const [opened, setOpened] = useState<Measure | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);
  const openMeasure = (m: Measure, opener: HTMLElement) => {
    openerRef.current = opener;
    setOpened(m);
    setDialogOpen(true);
  };

  const [busyId, setBusyId] = useState<string | null>(null);
  async function move(m: Measure, status: MeasureStatus) {
    setBusyId(m.id);
    try {
      await updateMeasure(m.id, { status });
      toast.success(t("toast.updated"));
    } catch (err) {
      toast.error(t(isMeasuresUnavailable(err) ? "toast.unavailable" : "toast.error"));
    } finally {
      setBusyId(null);
    }
  }

  const open = items.filter((m) => m.status !== "done").length;
  const overdue = items.filter((m) => m.status !== "done" && m.overdue).length;
  const done30 = items.filter(doneWithin30d).length;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={
          data ? (
            <span className="tabular-nums">
              <b className="font-semibold text-foreground">{t("page.summary.open", { count: open })}</b>
              {", "}
              {overdue > 0 ? (
                <b className="font-semibold text-destructive">{t("page.summary.overdue", { count: overdue })}</b>
              ) : (
                t("page.summary.overdueNone")
              )}
              {", "}
              <b className="font-semibold text-foreground">{t("page.summary.done30", { count: done30 })}</b>
            </span>
          ) : loading ? (
            <Skeleton className="h-4 w-72" />
          ) : (
            t("subtitle")
          )
        }
        actions={
          <>
            <Select value={orgId} onValueChange={setOrgId}>
              <SelectTrigger aria-label={t("page.filter.org")} className="w-full min-w-48 sm:w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("page.filter.all")}</SelectItem>
                {orgOptions.map((o) => (
                  <SelectItem key={o.org_id} value={o.org_id}>
                    {o.org_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <CreateMeasureButton
              source={{ kind: "manual" }}
              defaults={org ? { org_id: org, org_name: orgName } : undefined}
              label={t("page.new")}
              variant="default"
              size="default"
            />
          </>
        }
      />

      {loading && !data ? (
        <BoardSkeleton />
      ) : unavailable ? (
        <SectionCard>
          <EmptyState icon={ListChecks} title={t("page.empty.title")} description={t("toast.unavailable")} />
        </SectionCard>
      ) : error && !data ? (
        <SectionCard>
          <ErrorState error={error} onRetry={refetch} />
        </SectionCard>
      ) : !all.length ? (
        <SectionCard>
          <EmptyState icon={ListChecks} title={t("page.empty.title")} description={t("page.empty.description")} />
        </SectionCard>
      ) : !items.length ? (
        <SectionCard>
          <EmptyState icon={ListChecks} title={t("page.empty.org")} description={t("page.empty.orgHint")} />
        </SectionCard>
      ) : (
        <MeasuresBoard items={items} busyId={busyId} onOpen={openMeasure} onMove={move} />
      )}

      <AiProposals measures={all} onOpenMeasure={openMeasure} />

      <MeasureDialog
        open={dialogOpen && opened !== null}
        onOpenChange={setDialogOpen}
        measure={opened}
        returnFocusRef={openerRef}
      />
    </>
  );
}
