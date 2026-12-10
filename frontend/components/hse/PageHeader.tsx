import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type PageHeaderProps = {
  /** Заголовок страницы (h1). */
  title: ReactNode;
  /** Подзаголовок: что показывает страница, одной строкой. */
  description?: ReactNode;
  /** Строка над заголовком: «Демо-предприятие · данные на 10.12.2026». */
  eyebrow?: ReactNode;
  /** Кнопки справа (только рабочие действия). */
  actions?: ReactNode;
  className?: string;
};

export function PageHeader({ title, description, eyebrow, actions, className }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0 space-y-1">
        {eyebrow ? <div className="text-xs text-muted-foreground">{eyebrow}</div> : null}
        <h1 className="text-2xl leading-tight font-semibold tracking-tight text-foreground">{title}</h1>
        {description ? (
          <div className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{description}</div>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
