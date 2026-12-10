"use client";

import Link from "next/link";
import { CircleCheck } from "lucide-react";

import { AskAIButton } from "@/components/ai";
import { EmptyState, SectionCard, UrgencyBadge } from "@/components/hse";
import { CreateMeasureButton } from "@/components/measures";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "@/lib/i18n";
import type { Measure } from "@/lib/measures";
import { urgencyOf, urgencyRank, usePlain } from "@/lib/plain";

import type { OrgSignal } from "./types";

/** «Что требует внимания» по организации: срочность, фраза из rule+params, «Создать меру» или «Мера назначена». */
export function SignalsCard({
  orgId,
  orgName,
  signals,
  measures,
  onOpenMeasure,
}: {
  orgId: string;
  orgName: string;
  signals: OrgSignal[];
  /** Меры организации — чтобы открыть назначенную по сигналу. */
  measures: Measure[];
  onOpenMeasure: (m: Measure) => void;
}) {
  const t = useT("orgs");
  const tc = useT();
  const { locale } = useLocale();
  const plain = usePlain();

  const items = [...signals]
    .filter((s) => s.rule !== "improvement")
    .sort((a, b) => urgencyRank(urgencyOf(a)) - urgencyRank(urgencyOf(b)));

  return (
    <SectionCard
      title={tc("plain.term.attention")}
      actions={items.length ? <AskAIButton question={t("signals.ask", { name: orgName })} /> : null}
      flush={items.length > 0}
    >
      {items.length === 0 ? (
        <EmptyState compact icon={CircleCheck} title={t("signals.empty")} description={t("signals.emptyHint")} />
      ) : (
        <ul className="divide-y">
          {items.map((s) => {
            const sentence = plain.signalSentence(s);
            const assigned = s.measure_id ? measures.find((m) => m.id === s.measure_id) : undefined;
            return (
              <li key={s.id} className="flex flex-col gap-2 px-5 py-3">
                <UrgencyBadge urgency={s} className="self-start" />
                <p className="text-sm leading-snug">{sentence}</p>
                <div className="flex flex-wrap gap-2">
                  {s.measure_id ? (
                    assigned ? (
                      <Button type="button" variant="ghost" size="sm" className="text-brand" onClick={() => onOpenMeasure(assigned)}>
                        <CircleCheck aria-hidden="true" />
                        {t("signals.measureAssigned")}
                      </Button>
                    ) : (
                      <Button asChild variant="ghost" size="sm" className="text-brand">
                        <Link href="/measures">
                          <CircleCheck aria-hidden="true" />
                          {t("signals.measureAssigned")}
                        </Link>
                      </Button>
                    )
                  ) : (
                    <CreateMeasureButton
                      source={{ kind: "signal", ref: s.id, label: sentence }}
                      defaults={{
                        org_id: orgId,
                        org_name: orgName,
                        // Готовое действие бэкенд пишет по-русски — в казахском интерфейсе не подставляем.
                        title: locale === "ru" && s.recommended_action ? s.recommended_action : undefined,
                        due_days: urgencyOf(s) === "today" ? 3 : 7,
                      }}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
