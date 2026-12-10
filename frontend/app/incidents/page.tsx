"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { usePageContext } from "@/components/ai";
import { PageHeader } from "@/components/hse";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";

import { useAsOf } from "../_components/dates";
import { ClassifyDialog } from "./_components/ClassifyDialog";
import { IncidentFeed, type FeedControls } from "./_components/IncidentFeed";
import { IncidentStory, StoryEmpty, StorySkeleton, type OrgLevel } from "./_components/IncidentStory";
import { useIsDesktop, useTypeLabel } from "./_components/labels";
import type { IncidentListItem, IncidentListResponse, OrgsResponse } from "./_components/types";
import { useIncidentFeed } from "./_components/useIncidentFeed";
import { YearStrip } from "./_components/YearStrip";

/** Высота верхней панели каркаса (h-14) + зазор: под ней прилипает лента. */
const STICKY_TOP = "lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)]";

export default function IncidentsPage() {
  // useSearchParams требует границу Suspense при статической сборке.
  return (
    <Suspense fallback={<PageFallback />}>
      <IncidentsScreen />
    </Suspense>
  );
}

function IncidentsScreen() {
  const t = useT("incidents");
  const f = useFormat();
  const typeLabel = useTypeLabel();
  const asOf = useAsOf();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const idParam = params.get("id");
  const isDesktop = useIsDesktop();

  /* ---------- Фильтры ленты ---------- */
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [orgId, setOrgId] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [serious, setSerious] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const controls: FeedControls = {
    search,
    setSearch,
    orgId,
    setOrgId,
    type,
    setType,
    serious,
    setSerious,
    reset: () => {
      setSearch("");
      setQ("");
      setOrgId(null);
      setType(null);
      setSerious(false);
    },
  };

  const feed = useIncidentFeed({ q, org_id: orgId, incident_type: type, serious_only: serious });

  /* ---------- Выбранное происшествие ---------- */
  // Без ?id= — самое свежее серьёзное (на широком экране сразу видна его история).
  const latest = useApi<IncidentListResponse>(idParam ? null : "/api/incidents/list?serious_only=true&limit=1");
  const selectedId = idParam ?? latest.data?.items[0]?.id ?? null;

  // Последнее выбранное вручную (например, из «Похожих случаев», которых нет в ленте).
  const [picked, setPicked] = useState<IncidentListItem | null>(null);
  const hint =
    feed.items.find((i) => i.id === selectedId) ??
    (picked?.id === selectedId ? picked : undefined) ??
    latest.data?.items.find((i) => i.id === selectedId);

  const storyRef = useRef<HTMLDivElement>(null);
  const select = useCallback(
    (item: IncidentListItem) => {
      setPicked(item);
      router.replace(`${pathname}?id=${encodeURIComponent(item.id)}`, { scroll: false });
      const el = storyRef.current;
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
    },
    [router, pathname],
  );
  const closeSheet = useCallback(() => router.replace(pathname, { scroll: false }), [router, pathname]);

  const orgs = useApi<OrgsResponse>("/api/orgs");
  const orgLevels = useMemo(
    () => new Map<string, OrgLevel>((orgs.data?.orgs ?? []).map((o) => [o.org_id, { level: o.level, risk_index: o.risk_index }])),
    [orgs.data],
  );

  const sheetOpen = !isDesktop && Boolean(idParam);
  const storyVisible = Boolean(selectedId) && (isDesktop || sheetOpen);
  const storyTitle = hint ? `${typeLabel(hint.type)}, ${f.date(hint.date)}` : undefined;
  usePageContext({
    page: storyVisible ? "incident" : "incidents",
    incident_id: storyVisible ? (selectedId ?? undefined) : undefined,
    title: storyVisible ? storyTitle : undefined,
  });

  const story = selectedId ? (
    <IncidentStory key={selectedId} id={selectedId} hint={hint} orgLevels={orgLevels} onSelect={select} />
  ) : latest.loading ? (
    <StorySkeleton />
  ) : (
    <StoryEmpty />
  );

  const description = [t("subtitle"), asOf ? t("asOf", { date: f.date(asOf.date) }) : null].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader title={t("title")} description={description} actions={<ClassifyDialog />} />

      <YearStrip activeType={type} onPickType={setType} />

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
        <IncidentFeed
          feed={feed}
          controls={controls}
          selectedId={isDesktop || sheetOpen ? selectedId : null}
          onSelect={select}
          className={`lg:sticky ${STICKY_TOP}`}
        />
        {isDesktop ? (
          <div ref={storyRef} className="min-w-0 scroll-mt-[4.5rem]">
            {story}
          </div>
        ) : null}
      </div>

      {isDesktop ? null : (
        <Sheet open={sheetOpen} onOpenChange={(open) => (open ? null : closeSheet())}>
          <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-background p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
            <SheetHeader className="sticky top-0 z-10 border-b bg-card px-4 py-3 pr-12">
              <SheetTitle className="text-[15px] font-semibold">{storyTitle ?? t("story.eyebrow")}</SheetTitle>
              <SheetDescription className="sr-only">{t("story.eyebrow")}</SheetDescription>
            </SheetHeader>
            <div className="p-3">{story}</div>
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

function PageFallback() {
  const t = useT("incidents");
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <div aria-busy="true" className="flex flex-col gap-3 rounded-lg border bg-card px-5 py-4 shadow-xs">
        <Skeleton className="h-5 w-80 max-w-full" />
        <Skeleton className="h-7 w-full max-w-xl" />
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="h-96 rounded-lg border bg-card shadow-xs" />
        <StorySkeleton />
      </div>
    </>
  );
}
