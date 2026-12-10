"use client";

import { useId, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useApi } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  MEASURE_STATUSES,
  OWNER_PRESET_KEYS,
  createMeasure,
  deleteMeasure,
  dueInDays,
  isMeasuresUnavailable,
  measureSourceKey,
  updateMeasure,
  type Measure,
  type MeasureSourceInput,
  type MeasureStatus,
} from "@/lib/measures";
import { cn } from "@/lib/utils";

/** Предзаполнение формы новой меры. */
export type MeasureDefaults = {
  title?: string;
  org_id?: string | null;
  /** Название организации — чтобы показать её в списке, пока он грузится. */
  org_name?: string | null;
  owner?: string;
  /** Срок "YYYY-MM-DD"; или due_days — через сколько дней от сегодня. По умолчанию — через 7 дней. */
  due?: string;
  due_days?: number;
};

export type MeasureDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Мера для редактирования. Нет — создаётся новая. */
  measure?: Measure | null;
  /** Источник новой меры (в форме не показывается). По умолчанию { kind: "manual" }. */
  source?: MeasureSourceInput;
  defaults?: MeasureDefaults;
  onSaved?: (measure: Measure) => void;
  onDeleted?: (id: string) => void;
  /** Куда вернуть фокус после закрытия (по умолчанию Radix возвращает его на элемент, с которого открыли). */
  returnFocusRef?: RefObject<HTMLElement | null>;
};

type OrgOption = { org_id: string; org_name: string };
type RatingsResponse = { ratings: OrgOption[] };

const NO_ORG = "__none";

/**
 * Создание и редактирование меры: что сделать, организация, ответственный (должность или свой текст), срок.
 * При редактировании — ещё статус, результат и удаление. Источник передаётся пропсом и в форме скрыт.
 */
export function MeasureDialog(props: MeasureDialogProps) {
  const { open, onOpenChange, measure, returnFocusRef } = props;
  const t = useT("measures");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="gap-0 p-0 sm:max-w-lg"
        onCloseAutoFocus={(e) => {
          const el = returnFocusRef?.current;
          if (el?.isConnected) {
            e.preventDefault();
            el.focus();
          }
        }}
      >
        <DialogHeader className="border-b px-5 pt-5 pb-4">
          <DialogTitle className="text-[15px] font-semibold">
            {t(measure ? "dialog.editTitle" : "dialog.createTitle")}
          </DialogTitle>
          <DialogDescription className="text-[13px]">{t("dialog.description")}</DialogDescription>
        </DialogHeader>
        {/* форма монтируется заново при каждом открытии — состояние не тянется из прошлого раза */}
        {open ? <MeasureForm {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function MeasureForm({ measure, source, defaults, onOpenChange, onSaved, onDeleted }: MeasureDialogProps) {
  const t = useT("measures");
  const tc = useT();
  const router = useRouter();
  const uid = useId();
  const editing = Boolean(measure);

  const [title, setTitle] = useState(measure?.title ?? defaults?.title ?? "");
  const [orgId, setOrgId] = useState<string>(measure?.org_id ?? defaults?.org_id ?? NO_ORG);
  const [owner, setOwner] = useState(measure?.owner ?? defaults?.owner ?? "");
  const [due, setDue] = useState(
    measure?.due ?? defaults?.due ?? dueInDays(defaults?.due_days ?? 7),
  );
  const [status, setStatus] = useState<MeasureStatus>(measure?.status ?? "new");
  const [result, setResult] = useState(measure?.result ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Организация меняется только у новой меры: у существующей она привязана к источнику.
  const { data: ratings } = useApi<RatingsResponse>(editing ? null : "/api/korgau/ratings");
  const orgOptions: OrgOption[] = (() => {
    const list = [...(ratings?.ratings ?? [])].sort((a, b) => a.org_name.localeCompare(b.org_name, "ru"));
    const knownId = measure?.org_id ?? defaults?.org_id;
    const knownName = measure?.org_name ?? defaults?.org_name;
    if (knownId && knownName && !list.some((o) => o.org_id === knownId)) {
      list.unshift({ org_id: knownId, org_name: knownName });
    }
    return list;
  })();

  const errors = {
    title: !title.trim() ? t("error.titleRequired") : null,
    owner: !owner.trim() ? t("error.ownerRequired") : null,
    due: !due ? t("error.dueRequired") : null,
  };
  const invalid = Boolean(errors.title || errors.owner || errors.due);

  function failToast(err: unknown) {
    toast.error(isMeasuresUnavailable(err) ? t("toast.unavailable") : t("toast.error"));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (invalid || busy) return;
    setBusy(true);
    try {
      let saved: Measure;
      if (measure) {
        saved = await updateMeasure(measure.id, {
          title: title.trim(),
          owner: owner.trim(),
          due,
          status,
          result: result.trim() || null,
        });
        toast.success(t("toast.updated"));
      } else {
        const kind = source?.kind ?? "manual";
        saved = await createMeasure({
          title: title.trim(),
          org_id: orgId === NO_ORG ? null : orgId,
          source_kind: kind,
          source_ref: source?.ref ?? null,
          source_label: source?.label ?? tc(measureSourceKey(kind)),
          owner: owner.trim(),
          due,
        });
        toast.success(t("toast.created"), {
          action: { label: t("action.open"), onClick: () => router.push("/measures") },
        });
      }
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      failToast(err);
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!measure) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      await deleteMeasure(measure.id);
      toast.success(t("toast.deleted"));
      onDeleted?.(measure.id);
      onOpenChange(false);
    } catch (err) {
      failToast(err);
    } finally {
      setBusy(false);
    }
  }

  const showErr = (key: keyof typeof errors) => (submitted ? errors[key] : null);
  const id = (name: string) => `${uid}-${name}`;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col">
      <div className="flex max-h-[min(70vh,560px)] flex-col gap-4 overflow-y-auto px-5 py-4">
        <Field id={id("title")} label={t("field.title")} error={showErr("title")}>
          <Textarea
            id={id("title")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("field.titlePlaceholder")}
            rows={2}
            autoFocus
            aria-invalid={Boolean(showErr("title")) || undefined}
            aria-describedby={showErr("title") ? id("title-error") : undefined}
            className="min-h-16 resize-y"
          />
        </Field>

        {editing ? (
          measure?.org_name ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("field.org")}</span>
              <span className="text-sm">{measure.org_name}</span>
            </div>
          ) : null
        ) : (
          <Field id={id("org")} label={t("field.org")}>
            <Select value={orgId} onValueChange={setOrgId}>
              <SelectTrigger id={id("org")} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" className="max-h-72">
                <SelectItem value={NO_ORG}>{t("field.orgNone")}</SelectItem>
                {orgOptions.map((o) => (
                  <SelectItem key={o.org_id} value={o.org_id}>
                    {o.org_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}

        <Field id={id("owner")} label={t("field.owner")} error={showErr("owner")}>
          <Input
            id={id("owner")}
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            placeholder={t("field.ownerPlaceholder")}
            aria-invalid={Boolean(showErr("owner")) || undefined}
            aria-describedby={showErr("owner") ? id("owner-error") : undefined}
          />
          <div role="group" aria-label={t("field.ownerPresets")} className="flex flex-wrap gap-1.5">
            {OWNER_PRESET_KEYS.map((key) => {
              const label = tc(key);
              const selected = owner.trim() === label;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setOwner(label)}
                  className={cn(
                    "h-7 rounded-full border px-2.5 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "border-brand/40 bg-brand-muted font-medium text-brand-strong"
                      : "bg-card text-foreground hover:bg-muted",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={id("due")} label={t("field.due")} error={showErr("due")}>
            <Input
              id={id("due")}
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              aria-invalid={Boolean(showErr("due")) || undefined}
              aria-describedby={showErr("due") ? id("due-error") : undefined}
              className="tabular-nums"
            />
          </Field>
          {editing ? (
            <Field id={id("status")} label={t("field.status")}>
              <Select value={status} onValueChange={(v) => setStatus(v as MeasureStatus)}>
                <SelectTrigger id={id("status")} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {MEASURE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`status.${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
        </div>

        {editing && (status === "done" || result) ? (
          <Field id={id("result")} label={t("field.result")}>
            <Textarea
              id={id("result")}
              value={result}
              onChange={(e) => setResult(e.target.value)}
              placeholder={t("field.resultPlaceholder")}
              rows={2}
              className="min-h-16 resize-y"
            />
          </Field>
        ) : null}
      </div>

      <DialogFooter className="mx-0 mb-0 items-center rounded-b-xl px-5 py-3">
        {editing ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onDelete}
            disabled={busy}
            className="mr-auto text-destructive hover:text-destructive"
          >
            <Trash2 aria-hidden="true" />
            {t(confirmDelete ? "action.confirmDelete" : "action.delete")}
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
          {tc("common.action.cancel")}
        </Button>
        <Button type="submit" disabled={busy}>
          {t(editing ? "action.save" : "action.create")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function Field({ id, label, error, children }: { id: string; label: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
