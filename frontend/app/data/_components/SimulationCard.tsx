"use client";

import { useState } from "react";
import { FlaskConical, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { ErrorState, SectionCard } from "@/components/hse";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiPost, DATASET_CHANGED_EVENT, useApi, withQuery } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { incidentTypeKey } from "@/lib/incident-types";

type Org = { org_id: string; org_name: string };
type SimIncident = { id: string; date: string; time: string; type: string; org_name: string };
type SimStatus = { total_simulated: number; incidents: SimIncident[] };
type SimAdded = { added: SimIncident; total_simulated: number };

const RANDOM = "__random__";
const SHOW_LAST = 5;

/** Демо-режим: живое добавление происшествия в статистику и сигналы. Показывается только на демо-наборе. */
export function SimulationCard() {
  const t = useT("data");
  const tc = useT();
  const f = useFormat();

  const orgs = useApi<{ organizations: Org[] }>("/api/data/organizations");
  const sim = useApi<SimStatus>("/api/simulate/status");
  // Виды, которые принимает /api/simulate/incident: значения из данных, на экран — через common.incidentType.
  const types = useApi<{ types: string[] }>("/api/simulate/types", { refetchOnDatasetChange: false });

  const [orgId, setOrgId] = useState(RANDOM);
  const [type, setType] = useState(RANDOM);
  const [busy, setBusy] = useState<"run" | "reset" | null>(null);

  const typeLabel = (v: string) => tc(`common.incidentType.${incidentTypeKey(v)}`);
  const total = sim.data?.total_simulated ?? 0;
  const recent = [...(sim.data?.incidents ?? [])].reverse().slice(0, SHOW_LAST);

  /** Статистика, сигналы и этот список перезапросятся сами (useApi слушает событие). */
  function changed() {
    window.dispatchEvent(new Event(DATASET_CHANGED_EVENT));
  }

  async function run() {
    setBusy("run");
    try {
      const res = await apiPost<SimAdded>(
        withQuery("/api/simulate/incident", {
          org_id: orgId === RANDOM ? null : orgId,
          incident_type: type === RANDOM ? null : type,
        }),
      );
      toast.success(t("sim.added", { type: typeLabel(res.added.type), org: res.added.org_name }));
      changed();
    } catch {
      toast.error(t("sim.addError"));
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    setBusy("reset");
    try {
      await apiPost("/api/simulate/reset");
      toast.success(t("sim.resetDone"));
      changed();
    } catch {
      toast.error(t("sim.resetError"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <FlaskConical aria-hidden="true" className="size-4 text-muted-foreground" />
          {t("sim.title")}
        </span>
      }
      description={t("sim.description")}
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="sim-org" className="text-[13px]">
              {t("sim.org")}
            </Label>
            {orgs.loading ? (
              <Skeleton className="h-8 w-full" />
            ) : (
              <Select value={orgId} onValueChange={setOrgId}>
                <SelectTrigger id="sim-org" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={RANDOM}>{t("sim.random")}</SelectItem>
                  {(orgs.data?.organizations ?? []).map((o) => (
                    <SelectItem key={o.org_id} value={o.org_id}>
                      {o.org_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="sim-type" className="text-[13px]">
              {t("sim.type")}
            </Label>
            {types.loading ? (
              <Skeleton className="h-8 w-full" />
            ) : (
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id="sim-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={RANDOM}>{t("sim.random")}</SelectItem>
                  {(types.data?.types ?? []).map((v) => (
                    <SelectItem key={v} value={v}>
                      {typeLabel(v)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-1">
            <Button onClick={run} disabled={busy !== null}>
              {t("sim.run")}
            </Button>
            <Button variant="ghost" onClick={reset} disabled={busy !== null || total === 0}>
              <RotateCcw aria-hidden="true" />
              {t("sim.reset")}
            </Button>
          </div>
        </div>

        {sim.error ? (
          <ErrorState compact error={sim.error} onRetry={sim.refetch} />
        ) : sim.loading ? (
          <Skeleton className="h-10 w-full" />
        ) : (
          <div className="rounded-lg border">
            <div className="flex items-center justify-between gap-3 border-b bg-muted/60 px-4 py-2 text-xs font-medium text-muted-foreground">
              <span className="tabular-nums">{total > 0 ? t("sim.count", { count: total }) : t("sim.none")}</span>
            </div>
            {recent.length > 0 ? (
              <ul className="divide-y divide-border-subtle">
                {recent.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-0.5 px-4 py-2 text-[13px]">
                    <span className="w-32 shrink-0 text-muted-foreground tabular-nums">
                      {f.date(i.date)}, {i.time}
                    </span>
                    <span className="min-w-0 flex-1 font-medium">{typeLabel(i.type)}</span>
                    <span className="text-muted-foreground">{i.org_name}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}

        <p className="text-xs leading-relaxed text-subtle-foreground">{t("sim.note")}</p>
      </div>
    </SectionCard>
  );
}
