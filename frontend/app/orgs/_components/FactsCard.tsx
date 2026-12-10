"use client";

import { BarList, SectionCard } from "@/components/hse";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import type { OrgDetail } from "./types";
import { accidentsCount, incidentTypeLabel } from "./words";

/** «Коротко»: четыре числа за 12 месяцев и какие происшествия были. */
export function FactsCard({ data }: { data: OrgDetail }) {
  const t = useT("orgs");
  const tc = useT();
  const f = useFormat();
  const r = data.rating;

  const stats = [
    { key: "incidents", label: t("facts.incidents"), value: r.total_incidents },
    { key: "accidents", label: t("facts.accidents"), value: accidentsCount(data.incidents_by_type) },
    { key: "remarks", label: t("facts.remarks"), value: r.total_violations },
    { key: "overdue", label: tc("plain.term.overdue"), value: r.overdue_count, warn: r.overdue_count > 0 },
  ];

  const byType = Object.entries(data.incidents_by_type ?? {}).map(([type, value]) => {
    const l = incidentTypeLabel(type, tc);
    return { key: type, label: <span title={l.hint}>{l.label}</span>, value };
  });

  return (
    <SectionCard title={t("facts.title")} actions={<span className="text-xs text-muted-foreground">{t("facts.period")}</span>}>
      <dl className="grid grid-cols-2 gap-2.5">
        {stats.map((s) => (
          <div key={s.key} className="flex flex-col justify-between rounded-lg border px-3 py-2.5">
            <dt className="text-xs leading-snug text-muted-foreground">{s.label}</dt>
            <dd className={cn("mt-1 text-xl font-semibold tabular-nums", s.warn && "text-destructive")}>{f.number(s.value)}</dd>
          </div>
        ))}
      </dl>
      {byType.length ? (
        <>
          <h3 className="mt-5 mb-3 text-xs font-semibold text-muted-foreground">{t("facts.byType")}</h3>
          <BarList items={byType} limit={5} total={r.total_incidents || undefined} />
        </>
      ) : null}
    </SectionCard>
  );
}
