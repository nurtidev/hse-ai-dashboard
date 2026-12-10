"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { Line, LineChart, YAxis } from "recharts";

import { CHART, noAnimation } from "@/lib/chart";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type KpiDelta = {
  /** Изменение: 12 → «▲ 12 %» (kind="percent") или «▲ 12» (kind="number"). Знак задаёт стрелку. */
  value: number;
  kind?: "percent" | "number";
  decimals?: number;
  /**
   * Какое направление хорошее. "down" — рост плохой (происшествия, нарушения, просрочки);
   * "up" — рост хороший (доля устранённых); "neutral" — без оценки.
   */
  good: "up" | "down" | "neutral";
  /** С чем сравниваем: «к прошлым 12 мес.» — выводится строкой под значением. */
  label?: ReactNode;
};

export type KpiStatProps = {
  label: ReactNode;
  /** Уже отформатированное значение (f.number(219)) или число — тогда форматируется само. */
  value: ReactNode;
  /** Единица после значения: «%», «₸», «дн.». */
  unit?: ReactNode;
  delta?: KpiDelta;
  /** Подпись под значением. */
  hint?: ReactNode;
  /** Мини-график динамики (значения по порядку). */
  sparkline?: number[];
  /** Обернуть в собственную карточку (по умолчанию да). false — для встраивания в SectionCard. */
  card?: boolean;
  className?: string;
};

/** Показатель KPI: подпись, крупное значение, дельта со смыслом «лучше/хуже», спарклайн. */
export function KpiStat({ label, value, unit, delta, hint, sparkline, card = true, className }: KpiStatProps) {
  const f = useFormat();
  const shown = typeof value === "number" ? f.number(value) : value;

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-2",
        card && "rounded-lg border bg-card px-4 py-4 text-card-foreground shadow-xs",
        className,
      )}
    >
      <div className="text-xs leading-snug text-muted-foreground">{label}</div>
      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-[28px] leading-none font-semibold tracking-tight tabular-nums">
            {shown}
            {unit ? <span className="ml-1 text-base font-medium text-muted-foreground">{unit}</span> : null}
          </span>
          {delta ? <DeltaChip delta={delta} /> : null}
        </div>
        {sparkline && sparkline.length > 1 ? <Sparkline values={sparkline} /> : null}
      </div>
      {delta?.label || hint ? (
        <div className="text-xs leading-snug text-subtle-foreground">
          {delta?.label}
          {delta?.label && hint ? " · " : null}
          {hint}
        </div>
      ) : null}
    </div>
  );
}

function DeltaChip({ delta }: { delta: KpiDelta }) {
  const t = useT();
  const f = useFormat();
  const { value, kind = "percent", decimals = 0, good } = delta;
  const direction = value > 0 ? "up" : value < 0 ? "down" : "flat";
  const verdict: "better" | "worse" | "neutral" =
    direction === "flat" || good === "neutral" ? "neutral" : direction === good ? "better" : "worse";

  const Icon = direction === "up" ? ArrowUp : direction === "down" ? ArrowDown : Minus;
  const abs = Math.abs(value);
  const text = kind === "percent" ? f.percent(abs, { decimals }) : f.number(abs, { decimals });

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
        verdict === "worse" && "text-destructive",
        verdict === "better" && "text-brand",
        verdict === "neutral" && "text-muted-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
      {text}
      <span className="sr-only">
        {" "}
        ({t(verdict === "worse" ? "common.delta.worse" : verdict === "better" ? "common.delta.better" : "common.delta.noChange")})
      </span>
    </span>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const data = values.map((v, i) => ({ i, v }));
  return (
    <div className="h-8 w-20 shrink-0" aria-hidden="true">
      <LineChart width={80} height={32} data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
        <YAxis hide domain={["dataMin", "dataMax"]} />
        <Line dataKey="v" type="monotone" stroke={CHART.neutral} strokeWidth={1.5} dot={false} {...noAnimation} />
      </LineChart>
    </div>
  );
}
