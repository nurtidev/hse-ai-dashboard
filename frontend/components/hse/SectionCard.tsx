import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type SectionCardProps = {
  title?: ReactNode;
  description?: ReactNode;
  /** Справа в шапке: ссылка «Все →», переключатель, кнопка. */
  actions?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  /** Без внутренних отступов у содержимого — для таблиц и списков во всю ширину. */
  flush?: boolean;
  className?: string;
  contentClassName?: string;
  /** aria-label секции, если нет видимого заголовка. */
  ariaLabel?: string;
};

/** Белая карточка-секция: заголовок 15px, описание, действия, содержимое. */
export function SectionCard({
  title,
  description,
  actions,
  footer,
  children,
  flush = false,
  className,
  contentClassName,
  ariaLabel,
}: SectionCardProps) {
  const hasHeader = Boolean(title || description || actions);
  return (
    <section
      aria-label={ariaLabel}
      className={cn(
        "flex min-w-0 flex-col rounded-lg border bg-card text-card-foreground shadow-xs",
        className,
      )}
    >
      {hasHeader ? (
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-4 pb-3">
          <div className="min-w-0 space-y-1">
            {title ? <h2 className="text-[15px] leading-snug font-semibold">{title}</h2> : null}
            {description ? (
              <p className="text-[13px] leading-relaxed text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div
        className={cn(
          "min-w-0 flex-1",
          !flush && "px-5 pb-5",
          !flush && !hasHeader && "pt-5",
          flush && hasHeader && "border-t",
          contentClassName,
        )}
      >
        {children}
      </div>
      {footer ? (
        <div className="border-t px-5 py-3 text-[13px] text-muted-foreground">{footer}</div>
      ) : null}
    </section>
  );
}
