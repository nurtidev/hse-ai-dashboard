"use client";

import type { ReactNode } from "react";

import { AskAIProvider } from "@/components/ai/AskAI";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ChartDefs } from "@/lib/chart";
import { useT } from "@/lib/i18n";

import { AppSidebar } from "./AppSidebar";
import { DataSourceProvider } from "./DataSourceProvider";
import { TopBar } from "./TopBar";

/**
 * Каркас: сворачиваемый тёмный сайдбар + верхняя панель + область страницы + панель «Спросить ИИ».
 * Страница рендерит только своё содержимое (PageHeader, секции) — без внешних обёрток и фона.
 */
export function AppShell({ children, defaultOpen = true }: { children: ReactNode; defaultOpen?: boolean }) {
  const t = useT();
  return (
    <TooltipProvider delayDuration={300}>
      <DataSourceProvider>
        <AskAIProvider>
          <SidebarProvider defaultOpen={defaultOpen}>
            <a
              href="#main"
              className="sr-only z-50 rounded-md bg-card px-3 py-2 text-sm font-medium shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
            >
              {t("shell.skipToContent")}
            </a>
            <AppSidebar />
            <SidebarInset className="min-w-0 bg-background">
              <TopBar />
              <main id="main" tabIndex={-1} className="flex-1 outline-none">
                <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 py-6 md:px-6 lg:px-8">
                  {children}
                </div>
              </main>
            </SidebarInset>
            <ChartDefs />
            <Toaster position="bottom-right" />
          </SidebarProvider>
        </AskAIProvider>
      </DataSourceProvider>
    </TooltipProvider>
  );
}
