"use client";

import { useState, type FormEvent } from "react";
import { Check, Database, Lock } from "lucide-react";
import { toast } from "sonner";

import { ErrorState, PageHeader, SectionCard } from "@/components/hse";
import { useDataSource, type DatasetInfo, type DataStatus } from "@/components/shell/DataSourceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiPost, DATASET_CHANGED_EVENT, PROFILE_CHANGED_EVENT } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { AiJournal } from "./_components/AiJournal";
import { SimulationCard } from "./_components/SimulationCard";
import { UploadCard } from "./_components/UploadCard";

type Dataset = "demo" | "uploaded";

export default function DataPage() {
  const t = useT("data");
  const { status, loading, error, refetch } = useDataSource();

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />

      {error && !status ? (
        <SectionCard>
          <ErrorState error={error} onRetry={refetch} />
        </SectionCard>
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-5">
            <SourceCard status={status} loading={loading} className="lg:col-span-3" />
            {status ? (
              // key: после сохранения или смены источника форма заново берёт значения с сервера
              <ProfileCard
                key={`${status.profile.company_name}|${status.profile.industry}`}
                companyName={status.profile.company_name}
                industry={status.profile.industry}
                className="lg:col-span-2"
              />
            ) : (
              <SectionCard className="lg:col-span-2">
                <div className="flex flex-col gap-3" aria-busy="true">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              </SectionCard>
            )}
          </div>

          {status?.dataset === "demo" ? <SimulationCard /> : null}

          <div className="grid items-start gap-3 lg:grid-cols-2">
            <UploadCard kind="incidents" current={status?.uploaded.incidents} onUploaded={refetch} />
            <UploadCard kind="audits" optional current={status?.uploaded.audits} onUploaded={refetch} />
          </div>

          <p className="max-w-3xl text-xs leading-relaxed text-subtle-foreground">{t("footnote")}</p>

          <AiJournal />
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Источник данных                                                     */
/* ------------------------------------------------------------------ */

function SourceCard({
  status,
  loading,
  className,
}: {
  status: DataStatus | undefined;
  loading: boolean;
  className?: string;
}) {
  const t = useT("data");
  const tc = useT();
  const f = useFormat();
  const [switching, setSwitching] = useState(false);

  const hasUploaded = Boolean(status?.uploaded.incidents);

  async function use(dataset: Dataset) {
    if (!status || status.dataset === dataset || switching) return;
    setSwitching(true);
    try {
      await apiPost(`/api/data/use/${dataset}`);
      toast.success(t("source.switched"));
      // Каркас, сайдбар и все страницы перезапросят данные по событию.
      window.dispatchEvent(new Event(DATASET_CHANGED_EVENT));
    } catch {
      toast.error(t("source.switchError"));
    } finally {
      setSwitching(false);
    }
  }

  const meta = (info: DatasetInfo | null | undefined) =>
    info
      ? t("source.meta", {
          incidents: tc("common.count.incidents", { count: f.number(info.rows) }),
          from: f.date(info.period?.[0]),
          to: f.date(info.period?.[1]),
        })
      : null;

  const options: { value: Dataset; title: string; text: string; meta: string | null; enabled: boolean }[] = [
    {
      value: "demo",
      title: t("source.demo"),
      text: t("source.demoText"),
      meta: meta(status?.demo.incidents),
      enabled: true,
    },
    {
      value: "uploaded",
      title: t("source.enterprise"),
      text: hasUploaded ? t("source.enterpriseText") : t("source.enterpriseLocked"),
      meta: meta(status?.uploaded.incidents),
      enabled: hasUploaded,
    },
  ];

  return (
    <SectionCard title={t("source.title")} description={t("source.description")} className={className}>
      {loading && !status ? (
        <div className="grid gap-3 sm:grid-cols-2" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <div role="radiogroup" aria-label={t("source.title")} className="grid gap-3 sm:grid-cols-2">
          {options.map((o) => {
            const active = status?.dataset === o.value;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={!o.enabled || switching}
                onClick={() => use(o.value)}
                className={cn(
                  "flex flex-col gap-1.5 rounded-lg border px-4 py-3 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  active
                    ? "border-brand bg-brand-muted/60"
                    : o.enabled
                      ? "hover:border-brand/40 hover:bg-muted/50"
                      : "cursor-not-allowed bg-muted/40",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-medium">
                    {o.enabled ? (
                      <Database aria-hidden="true" className="size-4 text-muted-foreground" />
                    ) : (
                      <Lock aria-hidden="true" className="size-4 text-muted-foreground" />
                    )}
                    {o.title}
                  </span>
                  {active ? (
                    <span className="inline-flex h-5 items-center gap-1 rounded-full bg-brand px-2 text-[11px] font-medium text-brand-foreground">
                      <Check aria-hidden="true" className="size-3" />
                      {t("source.active")}
                    </span>
                  ) : null}
                </span>
                <span className={cn("text-[13px]", o.enabled ? "text-muted-foreground" : "text-subtle-foreground")}>
                  {o.text}
                </span>
                {o.meta ? <span className="text-xs text-subtle-foreground tabular-nums">{o.meta}</span> : null}
              </button>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}

/* ------------------------------------------------------------------ */
/* Профиль предприятия                                                 */
/* ------------------------------------------------------------------ */

function ProfileCard({
  companyName,
  industry: initialIndustry,
  className,
}: {
  companyName: string;
  industry: string;
  className?: string;
}) {
  const t = useT("data");
  const [company, setCompany] = useState(companyName);
  const [industry, setIndustry] = useState(initialIndustry);
  const [saving, setSaving] = useState(false);

  const dirty = company.trim() !== companyName || industry.trim() !== initialIndustry;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!company.trim()) return;
    setSaving(true);
    try {
      await apiPost("/api/config/profile", { company_name: company.trim(), industry: industry.trim() });
      toast.success(t("profile.saved"));
      window.dispatchEvent(new Event(PROFILE_CHANGED_EVENT));
    } catch {
      toast.error(t("profile.saveError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionCard title={t("profile.title")} description={t("profile.description")} className={className}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-company" className="text-[13px]">
            {t("profile.company")}
          </Label>
          <Input id="profile-company" value={company} onChange={(e) => setCompany(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-industry" className="text-[13px]">
            {t("profile.industry")}
          </Label>
          <Input id="profile-industry" value={industry} onChange={(e) => setIndustry(e.target.value)} />
        </div>
        <div>
          <Button type="submit" variant="outline" disabled={saving || !dirty || !company.trim()}>
            {t("profile.save")}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}
