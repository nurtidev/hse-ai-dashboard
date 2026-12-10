"use client";

import { useCallback, useRef, useState } from "react";
import { Copy, FileText, RotateCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, ErrorState, Markdown } from "@/components/hse";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { apiPost, withQuery } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/types";

import type { BriefingResponse } from "./types";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; error: unknown }
  | { kind: "done"; data: BriefingResponse; lang: Locale };

/** Кнопка «Брифинг директору» + диалог: POST /api/briefing/generate?lang=, ответ в Markdown. */
export function BriefingButton() {
  const t = useT("overview");
  const tc = useT();
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ kind: "idle" });
  const reqId = useRef(0);

  const generate = useCallback(async () => {
    const id = ++reqId.current;
    setState({ kind: "loading" });
    try {
      const data = await apiPost<BriefingResponse>(withQuery("/api/briefing/generate", { lang: locale }));
      if (id === reqId.current) setState({ kind: "done", data, lang: locale });
    } catch (error) {
      if (id === reqId.current) setState({ kind: "error", error });
    }
  }, [locale]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    // Новый брифинг — если его ещё нет или он на другом языке.
    if (state.kind === "idle" || state.kind === "error" || (state.kind === "done" && state.lang !== locale)) {
      void generate();
    }
  };

  const copy = async () => {
    if (state.kind !== "done") return;
    try {
      await navigator.clipboard.writeText(state.data.briefing);
      toast.success(t("briefing.copied"));
    } catch {
      toast.error(t("briefing.copyFailed"));
    }
  };

  const text = state.kind === "done" ? state.data.briefing.trim() : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Button onClick={() => onOpenChange(true)}>
        <FileText aria-hidden="true" />
        {t("briefing.button")}
      </Button>
      <DialogContent showCloseButton={false} className="gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="flex-row items-start justify-between gap-4 border-b px-5 py-4">
          <div className="min-w-0 space-y-1">
            <DialogTitle className="text-base font-semibold">{t("briefing.title")}</DialogTitle>
            <DialogDescription className="text-[13px]">
              {state.kind === "done" && state.data.period
                ? t("briefing.period", { period: state.data.period })
                : t("briefing.subtitle")}
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <Button variant="ghost" size="icon-sm" aria-label={tc("common.action.close")}>
              <X aria-hidden="true" />
            </Button>
          </DialogClose>
        </DialogHeader>

        <div className="max-h-[60vh] min-h-56 overflow-y-auto px-5 py-5" aria-live="polite" aria-busy={state.kind === "loading"}>
          {state.kind === "loading" || state.kind === "idle" ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Sparkles aria-hidden="true" className="size-4 text-brand" />
                <span className="font-medium text-foreground">{t("briefing.loading")}</span>
                <span>{t("briefing.loadingHint")}</span>
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-[94%]" />
                <Skeleton className="h-3.5 w-[71%]" />
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-3.5 w-[97%]" />
                <Skeleton className="h-3.5 w-[88%]" />
                <Skeleton className="h-3.5 w-[55%]" />
              </div>
              <div className="flex flex-col gap-2 pl-4">
                <Skeleton className="h-3.5 w-[80%]" />
                <Skeleton className="h-3.5 w-[74%]" />
                <Skeleton className="h-3.5 w-[62%]" />
              </div>
            </div>
          ) : state.kind === "error" ? (
            <ErrorState compact error={state.error} description={tc("common.error.ai")} onRetry={generate} />
          ) : text ? (
            <Markdown>{text}</Markdown>
          ) : (
            <EmptyState compact description={t("briefing.empty")} />
          )}
        </div>

        <DialogFooter className="m-0 flex-row justify-end gap-2 border-t px-5 py-3">
          <Button variant="ghost" onClick={generate} disabled={state.kind === "loading"}>
            <RotateCw aria-hidden="true" />
            {t("briefing.regenerate")}
          </Button>
          <Button variant="outline" onClick={copy} disabled={!text}>
            <Copy aria-hidden="true" />
            {tc("common.action.copy")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
