"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useLocale, useT, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { useDataSource } from "./DataSourceProvider";
import { findNav } from "./nav";

export function TopBar() {
  const pathname = usePathname();
  const t = useT();
  const found = findNav(pathname);

  return (
    <header data-slot="topbar" className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:px-4">
      <SidebarTrigger className="-ml-1" aria-label={t("shell.sidebar.toggle")} />
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
      <nav aria-label={t("shell.breadcrumb")} className="flex min-w-0 items-center gap-1.5 text-sm">
        {found ? (
          <>
            <span className="hidden truncate text-muted-foreground sm:inline">{t(found.group.label)}</span>
            <span aria-hidden="true" className="hidden text-muted-foreground/60 sm:inline">
              /
            </span>
            <span className="truncate font-medium text-foreground" aria-current="page">
              {t(found.item.label)}
            </span>
          </>
        ) : (
          <span className="font-medium">{t("shell.appName")}</span>
        )}
      </nav>
      <div className="ml-auto flex items-center gap-1.5 md:gap-2">
        <DataSourceBadge />
        <LocaleToggle />
        <ThemeToggle />
      </div>
    </header>
  );
}

function DataSourceBadge() {
  const t = useT();
  const { status, error, isDemo } = useDataSource();
  if (!status && !error) return null;
  const label = error
    ? t("shell.dataSource.unavailable")
    : t(isDemo ? "shell.dataSource.demo" : "shell.dataSource.enterprise");
  return (
    <Link
      href="/data"
      title={t("shell.dataSource.title")}
      className={cn(
        "hidden h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-accent sm:inline-flex",
        error
          ? "border-destructive/40 text-destructive"
          : isDemo
            ? "bg-card text-muted-foreground"
            : "border-brand/30 bg-brand-muted text-brand-strong",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", error ? "bg-destructive" : isDemo ? "bg-muted-foreground" : "bg-brand")}
      />
      {label}
    </Link>
  );
}

function LocaleToggle() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  return (
    <ToggleGroup
      type="single"
      value={locale}
      onValueChange={(v) => v && setLocale(v as Locale)}
      variant="outline"
      size="sm"
      spacing={0}
      aria-label={t("shell.language.label")}
    >
      <ToggleGroupItem
        value="ru"
        aria-label={t("shell.language.ru")}
        className="px-2 text-xs font-medium data-[state=on]:bg-brand-muted data-[state=on]:text-brand-strong"
      >
        RU
      </ToggleGroupItem>
      <ToggleGroupItem
        value="kk"
        aria-label={t("shell.language.kk")}
        className="px-2 text-xs font-medium data-[state=on]:bg-brand-muted data-[state=on]:text-brand-strong"
      >
        KK
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

function ThemeToggle() {
  const t = useT();
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const label = t(isDark ? "shell.theme.light" : "shell.theme.dark");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setTheme(isDark ? "light" : "dark")}
          aria-label={t("shell.theme.label")}
        >
          <Sun aria-hidden="true" className="hidden dark:block" />
          <Moon aria-hidden="true" className="dark:hidden" />
        </Button>
      </TooltipTrigger>
      <TooltipContent suppressHydrationWarning>{label}</TooltipContent>
    </Tooltip>
  );
}
