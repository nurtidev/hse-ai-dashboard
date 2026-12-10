"use client";

import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import type { Measure, MeasureSourceInput } from "@/lib/measures";

import { MeasureDialog, type MeasureDefaults } from "./MeasureDialog";

export type CreateMeasureButtonProps = {
  /** Откуда мера: { kind: "signal", ref: todo.id, label: фраза сигнала } и т. п. */
  source: MeasureSourceInput;
  /** Предзаполнение: название, организация, ответственный, срок. */
  defaults?: MeasureDefaults;
  /** Подпись кнопки, по умолчанию «Создать меру». */
  label?: ReactNode;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
  /** Без иконки «+». */
  hideIcon?: boolean;
  onCreated?: (measure: Measure) => void;
};

/** Кнопка «Создать меру» + MeasureDialog. После закрытия фокус возвращается на кнопку. */
export function CreateMeasureButton({
  source,
  defaults,
  label,
  variant = "outline",
  size = "sm",
  className,
  hideIcon,
  onCreated,
}: CreateMeasureButtonProps) {
  const t = useT("measures");
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button ref={buttonRef} type="button" variant={variant} size={size} className={className} onClick={() => setOpen(true)}>
        {hideIcon ? null : <Plus aria-hidden="true" />}
        {label ?? t("action.create")}
      </Button>
      <MeasureDialog
        open={open}
        onOpenChange={setOpen}
        source={source}
        defaults={defaults}
        onSaved={onCreated}
        returnFocusRef={buttonRef}
      />
    </>
  );
}
