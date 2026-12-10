"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FileText, Send, Wallet } from "lucide-react";

import { usePageContext } from "@/components/ai";
import { PageHeader } from "@/components/hse";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useT } from "@/lib/i18n";

import { EffectTab } from "./_components/EffectTab";
import { MailingTab } from "./_components/MailingTab";
import { ReportTab } from "./_components/ReportTab";

const TABS = ["report", "effect", "mailing"] as const;
type Tab = (typeof TABS)[number];
const isTab = (v: string | null): v is Tab => (TABS as readonly (string | null)[]).includes(v);

export default function ReportsPage() {
  // useSearchParams в клиентской странице — только внутри Suspense (иначе сборка падает на пререндере).
  return (
    <Suspense fallback={<ReportsFallback />}>
      <Reports />
    </Suspense>
  );
}

function Reports() {
  const t = useT("report");
  const tk = useT("kpi");
  const tt = useT("telegram");
  const tc = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  usePageContext({ page: "reports" });

  const raw = params.get("tab");
  const tab: Tab = isTab(raw) ? raw : "report";

  const onTabChange = (value: string) => {
    if (!isTab(value)) return;
    const next = new URLSearchParams(params.toString());
    if (value === "report") next.delete("tab");
    else next.set("tab", value);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <>
      <PageHeader className="print:hidden" title={tc("common.nav.reports")} description={t("page.subtitle")} />
      <Tabs value={tab} onValueChange={onTabChange} className="gap-5 print:gap-0">
        <TabsList aria-label={t("page.tabs")} className="h-auto max-w-full flex-wrap justify-start print:hidden">
          <TabsTrigger value="report" className="h-8 flex-none px-3">
            <FileText aria-hidden="true" />
            {t("tab")}
          </TabsTrigger>
          <TabsTrigger value="effect" className="h-8 flex-none px-3">
            <Wallet aria-hidden="true" />
            {tk("tab")}
          </TabsTrigger>
          <TabsTrigger value="mailing" className="h-8 flex-none px-3">
            <Send aria-hidden="true" />
            {tt("tab")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="report">
          <ReportTab />
        </TabsContent>
        <TabsContent value="effect">
          <EffectTab />
        </TabsContent>
        <TabsContent value="mailing">
          <MailingTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

function ReportsFallback() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-8 w-96 max-w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}
