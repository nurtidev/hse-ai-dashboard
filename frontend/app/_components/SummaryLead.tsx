"use client";

import { Fragment, type ReactNode } from "react";
import Link from "next/link";

import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { normalizeRisk } from "@/lib/risk";

import type { Summary, SummaryOrg } from "./summary";

/** Изменения меньше этого (по модулю, %) считаем «почти не изменилось». */
const SAME_PCT = 5;

const SLOT = "\u0000";

/** Подставить узлы React вместо {slot} в уже переведённой строке. */
function rich(text: string, slots: Record<string, ReactNode>): ReactNode {
  const parts = text.split(new RegExp(`${SLOT}(\\w+)${SLOT}`));
  return parts.map((p, i) => (i % 2 === 1 ? <Fragment key={i}>{slots[p]}</Fragment> : p));
}

function OrgLinks({ orgs }: { orgs: SummaryOrg[] }) {
  return (
    <>
      {orgs.map((o, i) => (
        <Fragment key={o.org_id}>
          {i > 0 ? ", " : null}
          <Link href={`/orgs/${encodeURIComponent(o.org_id)}`} className="font-semibold text-brand hover:text-brand-strong hover:underline">
            {o.org_name}
          </Link>
        </Fragment>
      ))}
    </>
  );
}

/** Фраза-итог: кто требует внимания, как изменились происшествия за год и за последние 3 месяца. */
export function SummaryLead({ data }: { data: Summary }) {
  const t = useT("overview");
  const f = useFormat();
  const slot = (name: string) => `${SLOT}${name}${SLOT}`;

  const danger = data.orgs.filter((o) => normalizeRisk(o.level) === "critical");
  const attention = data.orgs.filter((o) => {
    const l = normalizeRisk(o.level);
    return l === "critical" || l === "high";
  });

  const attentionText =
    attention.length === 0
      ? t("lead.attention.none")
      : attention.length === 1
        ? t("lead.attention.one", { names: slot("names") })
        : t("lead.attention.many", { count: attention.length, names: slot("names") });
  const dangerText = danger.length ? t("lead.danger", { names: slot("danger") }) : null;

  // За год и последние 3 месяца против предыдущих 3.
  const year = data.change_pct;
  const quarter = data.last_3m_vs_prev_3m_pct;
  const dir = (v: number) => (v >= SAME_PCT ? 1 : v <= -SAME_PCT ? -1 : 0);
  let trend: string | null = null;
  if (typeof year === "number") {
    const yd = dir(year);
    const pct = f.percent(Math.abs(year));
    trend = yd > 0 ? t("lead.year.more", { pct }) : yd < 0 ? t("lead.year.less", { pct }) : t("lead.year.same");
    if (typeof quarter === "number" && data.last_3m) {
      const qd = dir(quarter);
      const period = f.monthRange(data.last_3m.from, data.last_3m.to);
      const qpct = f.percent(Math.abs(quarter));
      const q =
        qd > 0
          ? t("lead.quarter.more", { period, pct: qpct })
          : qd < 0
            ? t("lead.quarter.less", { period, pct: qpct })
            : t("lead.quarter.same", { period });
      trend += (qd !== 0 && qd === yd ? t("lead.and") : t("lead.but")) + q;
    } else {
      trend += ".";
    }
  }

  return (
    <>
      {rich(attentionText, { names: <OrgLinks orgs={attention} /> })}
      {dangerText ? <> {rich(dangerText, { danger: <OrgLinks orgs={danger} /> })}</> : null}
      {trend ? ` ${trend}` : null}
    </>
  );
}
