"use client";

import { SectionCard } from "@/components/hse";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { levelLabel } from "@/lib/plain";
import { normalizeRisk, RISK_THRESHOLDS, type RiskLevel } from "@/lib/risk";
import { cn } from "@/lib/utils";

/** Отрезки шкалы 0–100 по порогам уровней (40 / 60 / 80), слева направо. */
const SEGMENTS: { level: RiskLevel; from: number; to: number; bar: string; text: string }[] = [
  { level: "low", from: 0, to: RISK_THRESHOLDS.medium, bar: "bg-risk-low-muted", text: "text-risk-low-foreground" },
  { level: "medium", from: RISK_THRESHOLDS.medium, to: RISK_THRESHOLDS.high, bar: "bg-risk-medium-muted", text: "text-risk-medium-foreground" },
  { level: "high", from: RISK_THRESHOLDS.high, to: RISK_THRESHOLDS.critical, bar: "bg-risk-high-muted", text: "text-risk-high-foreground" },
  { level: "critical", from: RISK_THRESHOLDS.critical, to: 100, bar: "bg-risk-critical-muted", text: "text-risk-critical-foreground" },
];

const TYPICAL = 50;

/**
 * «Уровень опасности»: шкала по уровням, отметка организации и пунктир «Типичная организация» посередине.
 * Число уровня на экран не выводится — только в подсказке у отметки.
 */
export function DangerScale({
  name,
  value,
  level,
}: {
  name: string;
  /** risk_index 0–100. */
  value: number;
  level: string;
}) {
  const t = useT("orgs");
  const tc = useT();
  const f = useFormat();
  const pos = Math.min(100, Math.max(0, value));
  const label = levelLabel(level, tc);
  const hint = tc("plain.level.hint", { value: f.number(value, { decimals: 1, minDecimals: 1 }) });
  // Подпись организации — справа от отметки, у правого края шкалы — слева.
  const nameLeft = pos > 70;
  const current = normalizeRisk(level ?? value);

  return (
    <SectionCard title={tc("plain.level.title")}>
      <p className="sr-only">{t("scale.sr", { name, level: label })}</p>
      <div className="relative pt-7 pb-1">
        {/* Отметка организации */}
        <div
          className={cn(
            "absolute top-0 flex max-w-[60%] items-baseline text-xs font-semibold whitespace-nowrap text-foreground",
            nameLeft ? "-translate-x-full pr-2" : "pl-2",
          )}
          style={{ left: `${pos}%` }}
          aria-hidden="true"
        >
          <span className="truncate">{name}</span>
        </div>
        <div className="relative">
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-md" aria-hidden="true">
            {SEGMENTS.map((s) => (
              <div key={s.level} className={s.bar} style={{ width: `${s.to - s.from}%` }} />
            ))}
          </div>
          {/* Типичная организация */}
          <div
            aria-hidden="true"
            className="absolute -top-1.5 h-6 border-l-2 border-dashed border-muted-foreground"
            style={{ left: `${TYPICAL}%` }}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                role="img"
                aria-label={`${t("scale.marker", { name })}. ${label}. ${hint}`}
                className="absolute -top-2.5 h-8 w-3 -translate-x-1/2 cursor-default rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{ left: `${pos}%` }}
              >
                <span className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 rounded-sm bg-foreground" />
              </span>
            </TooltipTrigger>
            <TooltipContent>{hint}</TooltipContent>
          </Tooltip>
        </div>
        <div className="relative mt-2 h-4 text-xs text-muted-foreground" aria-hidden="true">
          <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${TYPICAL}%` }}>
            {tc("plain.term.typicalOrg")}
          </span>
        </div>
        <div className="mt-2 flex text-[11px] leading-tight font-medium sm:text-xs" aria-hidden="true">
          {SEGMENTS.map((s) => (
            <span
              key={s.level}
              className={cn("pr-1", s.text, s.level === current ? "font-semibold" : "opacity-80")}
              style={{ width: `${s.to - s.from}%` }}
            >
              {levelLabel(s.level, tc)}
            </span>
          ))}
        </div>
      </div>
    </SectionCard>
  );
}
