"use client";

import { ClipboardList, Clock, TrendingDown, TrendingUp, TriangleAlert, type LucideIcon } from "lucide-react";

import { AskAIButton } from "@/components/ai";
import { SectionCard } from "@/components/hse";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { usePlain, type FactorKey, type WhyLine } from "@/lib/plain";
import { cn } from "@/lib/utils";

import type { OrgRating } from "./types";

const ICON: Record<FactorKey, LucideIcon> = {
  severity: TriangleAlert,
  violations: ClipboardList,
  overdue: Clock,
  trend: TrendingUp,
};

/** «Почему так»: 4 строки из factors[] (lib/plain whyLines), у каждой — маленькая шкала «середина = типичная». */
export function WhyCard({ rating, accidents }: { rating: OrgRating; accidents: number }) {
  const t = useT("orgs");
  const tc = useT();
  const f = useFormat();
  const plain = usePlain();
  const lines = plain.whyLines(rating);

  const detail = (key: FactorKey): string => {
    switch (key) {
      case "severity": {
        const base = t("why.detail.incidents", {
          incidents: tc("common.count.incidents", { count: rating.total_incidents }),
        });
        return accidents > 0 ? `${base}; ${t("why.detail.accidents", { count: f.number(accidents) })}` : base;
      }
      case "violations":
        return t("why.detail.remarks", { remarks: tc("plain.count.remarks", { count: rating.total_violations }) });
      case "overdue":
        return t("why.detail.overdue", { count: f.number(rating.overdue_count), total: f.number(rating.total_violations) });
      case "trend":
        return t("why.detail.trend", { pct: f.percent(rating.violations_trend_pct, { signed: true }) });
    }
  };

  return (
    <SectionCard
      title={tc("plain.why.title")}
      description={tc("plain.why.scale")}
      actions={<AskAIButton question={t("why.ask", { name: rating.org_name })} />}
      flush
    >
      <ul className="divide-y">
        {lines.map((line) => (
          <WhyRow key={line.key} line={line} detail={detail(line.key)} />
        ))}
      </ul>
    </SectionCard>
  );
}

function WhyRow({ line, detail }: { line: WhyLine; detail: string }) {
  const Icon = line.key === "trend" && line.tone === "better" ? TrendingDown : ICON[line.key];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
      <span
        aria-hidden="true"
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted",
          line.tone === "worse" && "text-destructive",
          line.tone === "better" && "text-brand",
          line.tone === "same" && "text-muted-foreground",
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <div className="text-sm leading-snug font-medium">{line.text}</div>
        <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">{detail}</div>
      </div>
      <MiniScale position={line.position} tone={line.tone} />
    </li>
  );
}

/** Маленькая шкала: середина — типичная организация, отметка — эта организация (правее — хуже). */
function MiniScale({ position, tone }: { position: number; tone: WhyLine["tone"] }) {
  const pos = Math.min(1, Math.max(0, position)) * 100;
  return (
    <div aria-hidden="true" className="w-full pl-12 sm:w-36 sm:pl-0">
      <div className="relative h-4">
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-muted" />
      <div
        className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-chart-1/40"
        style={pos >= 50 ? { left: "50%", width: `${pos - 50}%` } : { left: `${pos}%`, width: `${50 - pos}%` }}
      />
      <div className="absolute top-0 left-1/2 h-4 -translate-x-1/2 border-l border-dashed border-muted-foreground" />
      <div
        className={cn(
          "absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card",
          tone === "worse" && "bg-destructive",
          tone === "better" && "bg-brand",
          tone === "same" && "bg-foreground",
        )}
        style={{ left: `${pos}%` }}
      />
      </div>
    </div>
  );
}
