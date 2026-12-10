"use client";
/* eslint-disable @typescript-eslint/no-unused-vars -- `node` из react-markdown отбрасываем, чтобы не попал в DOM */

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "@/lib/utils";

const components: Components = {
  h1: ({ node: _n, ...p }) => <h3 className="mt-4 mb-2 text-[15px] font-semibold first:mt-0" {...p} />,
  h2: ({ node: _n, ...p }) => <h3 className="mt-4 mb-2 text-[15px] font-semibold first:mt-0" {...p} />,
  h3: ({ node: _n, ...p }) => <h4 className="mt-3 mb-1.5 text-sm font-semibold first:mt-0" {...p} />,
  h4: ({ node: _n, ...p }) => <h4 className="mt-3 mb-1.5 text-sm font-semibold first:mt-0" {...p} />,
  p: ({ node: _n, ...p }) => <p className="my-2 leading-relaxed first:mt-0 last:mb-0" {...p} />,
  ul: ({ node: _n, ...p }) => <ul className="my-2 list-disc space-y-1 pl-5 marker:text-muted-foreground" {...p} />,
  ol: ({ node: _n, ...p }) => <ol className="my-2 list-decimal space-y-1 pl-5 marker:text-muted-foreground" {...p} />,
  li: ({ node: _n, ...p }) => <li className="leading-relaxed" {...p} />,
  strong: ({ node: _n, ...p }) => <strong className="font-semibold text-foreground" {...p} />,
  a: ({ node: _n, ...p }) => (
    <a className="text-brand underline underline-offset-2 hover:text-brand-strong" target="_blank" rel="noreferrer" {...p} />
  ),
  blockquote: ({ node: _n, ...p }) => (
    <blockquote className="my-2 border-l-2 border-brand pl-3 text-muted-foreground" {...p} />
  ),
  hr: () => <hr className="my-3 border-border" />,
  code: ({ node: _n, className, ...p }) => (
    <code className={cn("rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]", className)} {...p} />
  ),
  pre: ({ node: _n, ...p }) => <pre className="my-2 overflow-x-auto rounded-md bg-muted p-3 text-xs" {...p} />,
  table: ({ node: _n, ...p }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-[13px]" {...p} />
    </div>
  ),
  th: ({ node: _n, ...p }) => (
    <th className="border-b bg-muted/60 px-3 py-1.5 text-left font-medium text-muted-foreground" {...p} />
  ),
  td: ({ node: _n, ...p }) => <td className="border-b border-border-subtle px-3 py-1.5 tabular-nums" {...p} />,
};

export type MarkdownProps = {
  /** Текст в Markdown (ответ ИИ, брифинг). */
  children: string;
  className?: string;
};

/** Markdown для ответов ИИ: GFM (таблицы, списки), стили только через токены. HTML не рендерится. */
export function Markdown({ children, className }: MarkdownProps) {
  return (
    <div className={cn("text-sm text-foreground", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
