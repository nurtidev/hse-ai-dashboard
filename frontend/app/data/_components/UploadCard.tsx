"use client";

import { useId, useRef, useState } from "react";
import { CircleAlert, Download, FileSpreadsheet, FileUp, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { SectionCard } from "@/components/hse";
import type { DatasetInfo } from "@/components/shell/DataSourceProvider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiUrl, DATASET_CHANGED_EVENT } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useT, type NsKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type UploadKind = "incidents" | "audits";

type UploadReport = {
  rows_in_file: number;
  rows_loaded: number;
  skipped_bad_date: number;
  columns: Record<string, string>;
  unknown_types?: string[];
  period: [string, string] | null;
  organizations: number;
};

type UploadError = { message: string; columns?: string[] };

const FIELDS = [
  "date",
  "time",
  "type",
  "org_name",
  "location",
  "description",
  "cause",
  "status",
  "obs_type",
  "category",
  "resolved",
] as const;
type Field = (typeof FIELDS)[number];
const isField = (v: string): v is Field => (FIELDS as readonly string[]).includes(v);

/** Ошибка FastAPI: detail — строка или { message, columns_in_file }. */
function parseDetail(detail: unknown): UploadError | null {
  if (typeof detail === "string") return { message: detail };
  if (detail && typeof detail === "object" && "message" in detail) {
    const d = detail as { message?: unknown; columns_in_file?: unknown };
    return {
      message: String(d.message ?? ""),
      columns: Array.isArray(d.columns_in_file) ? d.columns_in_file.map(String) : undefined,
    };
  }
  return null;
}

export function UploadCard({
  kind,
  optional,
  current,
  onUploaded,
}: {
  kind: UploadKind;
  optional?: boolean;
  current: DatasetInfo | null | undefined;
  onUploaded: () => void;
}) {
  const t = useT("data");
  const tc = useT();
  const f = useFormat();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [report, setReport] = useState<UploadReport | null>(null);
  const [error, setError] = useState<UploadError | null>(null);

  const title = t(`upload.${kind}.title` as NsKey<"data">);

  async function send(file: File) {
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const body = new FormData();
      body.append("file", file);
      // Свой fetch, а не apiPost: нужен объект detail с перечнем столбцов файла.
      const res = await fetch(apiUrl(`/api/data/upload/${kind}`), { method: "POST", body });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const detail = json && typeof json === "object" && "detail" in json ? (json as { detail: unknown }).detail : null;
        setError(parseDetail(detail) ?? { message: t("upload.errorGeneric") });
        return;
      }
      setReport((json as { report: UploadReport }).report);
      toast.success(t("upload.toast"));
      onUploaded();
      window.dispatchEvent(new Event(DATASET_CHANGED_EVENT));
    } catch {
      setError({ message: t("upload.errorNetwork") });
    } finally {
      setBusy(false);
    }
  }

  const orgs = (n: number | undefined) => tc("common.count.organizations", { count: f.number(n ?? 0) });

  return (
    <SectionCard
      title={
        <span className="inline-flex flex-wrap items-baseline gap-x-2">
          {title}
          {optional ? <span className="text-xs font-normal text-muted-foreground">{t("upload.optional")}</span> : null}
        </span>
      }
      description={t(`upload.${kind}.hint` as NsKey<"data">)}
    >
      <div className="flex flex-col gap-3">
        <label
          htmlFor={inputId}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const file = e.dataTransfer.files?.[0];
            if (file && !busy) void send(file);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-7 text-center transition-colors",
            "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
            drag ? "border-brand bg-brand-muted/50" : "border-input hover:border-brand/50 hover:bg-muted/50",
            busy && "pointer-events-none",
          )}
        >
          <input
            ref={input}
            id={inputId}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="sr-only"
            disabled={busy}
            aria-label={t("upload.dropLabel", { title })}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void send(file);
              e.target.value = "";
            }}
          />
          {busy ? (
            <div className="flex w-full max-w-xs flex-col items-center gap-2" aria-busy="true">
              <span className="text-[13px] text-muted-foreground">{t("upload.busy")}</span>
              <Skeleton className="h-2 w-full" />
            </div>
          ) : (
            <>
              <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <FileUp aria-hidden="true" className="size-[18px]" />
              </span>
              <span className="text-[13px] font-medium">{t("upload.drop")}</span>
              <span className="text-xs text-subtle-foreground">
                {t("upload.formats")} · {t(`upload.${kind}.required` as NsKey<"data">).toLowerCase()}
              </span>
            </>
          )}
        </label>

        {error ? (
          <div role="alert" className="flex gap-2.5 rounded-lg border border-destructive/30 px-3.5 py-3 text-[13px]">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div className="min-w-0 space-y-1">
              <div className="font-medium">{t("upload.error")}</div>
              <div className="text-muted-foreground">{error.message}</div>
              {error.columns?.length ? (
                <div className="text-xs text-subtle-foreground">
                  {t("upload.columnsInFile", { columns: error.columns.join(", ") })}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {report ? (
          <div role="status" className="flex flex-col gap-3 rounded-lg border px-3.5 py-3 text-[13px]">
            <div className="flex gap-2.5">
              <FileSpreadsheet aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
              <div className="min-w-0">
                <div className="font-medium tabular-nums">
                  {t("upload.success", { loaded: f.number(report.rows_loaded), total: f.number(report.rows_in_file) })}
                </div>
                {report.period ? (
                  <div className="text-muted-foreground tabular-nums">
                    {t("upload.successMeta", {
                      from: f.date(report.period[0]),
                      to: f.date(report.period[1]),
                      orgs: orgs(report.organizations),
                    })}
                  </div>
                ) : null}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">{t("upload.recognized")}</div>
              <table className="w-full border-separate border-spacing-0 text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th scope="col" className="border-b py-1.5 pr-3 font-medium">{t("upload.field")}</th>
                    <th scope="col" className="border-b py-1.5 font-medium">{t("upload.column")}</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(report.columns).map(([field, src]) => (
                    <tr key={field}>
                      <td className="border-b border-border-subtle py-1.5 pr-3">
                        {isField(field) ? t(`field.${field}`) : field}
                      </td>
                      <td className="border-b border-border-subtle py-1.5 font-mono text-xs text-muted-foreground">{src}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {report.skipped_bad_date > 0 || (report.unknown_types && report.unknown_types.length > 0) ? (
              <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                {report.skipped_bad_date > 0 ? (
                  <li className="flex gap-1.5">
                    <TriangleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                    {t("upload.skipped", { count: f.number(report.skipped_bad_date) })}
                  </li>
                ) : null}
                {report.unknown_types && report.unknown_types.length > 0 ? (
                  <li className="flex gap-1.5">
                    <TriangleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                    {t("upload.unknownTypes", { types: report.unknown_types.join(", ") })}
                  </li>
                ) : null}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-xs text-subtle-foreground tabular-nums">
            {!report && current
              ? t("upload.current", {
                  rows: t("count.records", { count: f.number(current.rows) }),
                  from: f.date(current.period?.[0]),
                  to: f.date(current.period?.[1]),
                  orgs: orgs(current.organizations),
                })
              : null}
          </p>
          <Button variant="outline" size="sm" asChild>
            <a href={apiUrl(`/api/data/template/${kind}`)} download>
              <Download aria-hidden="true" />
              {t("upload.template")}
            </a>
          </Button>
        </div>
      </div>
    </SectionCard>
  );
}
