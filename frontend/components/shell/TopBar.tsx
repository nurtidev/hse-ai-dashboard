"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";

import { AskAITrigger, useCurrentPageContext } from "@/components/ai/AskAI";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useLocale, useT, type Locale } from "@/lib/i18n";

import { useDataSource } from "./DataSourceProvider";
import { findNav } from "./nav";

export function TopBar() {
  return (
    <header
      data-slot="topbar"
      className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:px-4 lg:px-6"
    >
      <SidebarTrigger className="-ml-1" aria-label={useT()("shell.sidebar.toggle")} />
      <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
      <Breadcrumbs />
      <div className="ml-auto flex shrink-0 items-center gap-1.5 md:gap-2">
        <AskAITrigger />
        <LocaleToggle />
        <ThemeToggle />
      </div>
    </header>
  );
}

/**
 * Хлебные крошки: «Предприятие / Раздел»; на странице организации или происшествия —
 * «Раздел / Название» (название страница сообщает через usePageContext({ title })).
 */
function Breadcrumbs() {
  const pathname = usePathname();
  const t = useT();
  const { companyName } = useDataSource();
  const ctx = useCurrentPageContext();
  const item = findNav(pathname);

  const section = item ? t(item.label) : t("shell.appName");
  // Без названия (происшествие не найдено, ещё не загружено) крошка «Раздел / Раздел» не нужна —
  // показываем обычную «Предприятие / Раздел». Организация: пока грузится — скелетон на месте названия.
  const isDetail = (ctx?.page === "org" || ctx?.page === "incident") && Boolean(ctx?.title);
  const nestedOrg = pathname.startsWith("/orgs/");

  return (
    <nav aria-label={t("shell.breadcrumb")} className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1.5 text-[13px]">
        {(isDetail || nestedOrg) && item ? (
          <>
            <li className="hidden shrink-0 sm:block">
              <Link
                href={item.href}
                className="rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {section}
              </Link>
            </li>
            <li aria-hidden="true" className="hidden text-subtle-foreground/70 sm:block">
              /
            </li>
            <li className="min-w-0 truncate font-medium text-foreground" aria-current="page">
              {ctx?.title ? ctx.title : <Skeleton className="h-4 w-32" />}
            </li>
          </>
        ) : (
          <>
            {companyName ? (
              <>
                <li className="hidden max-w-56 truncate text-muted-foreground sm:block" title={companyName}>
                  {companyName}
                </li>
                <li aria-hidden="true" className="hidden text-subtle-foreground/70 sm:block">
                  /
                </li>
              </>
            ) : null}
            <li className="min-w-0 truncate font-medium text-foreground" aria-current="page">
              {section}
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}

function LocaleToggle() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const item =
    "h-8 px-2.5 text-xs font-medium text-muted-foreground data-[state=on]:bg-foreground data-[state=on]:text-background";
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
      <ToggleGroupItem value="ru" aria-label={t("shell.language.ru")} className={item}>
        RU
      </ToggleGroupItem>
      <ToggleGroupItem value="kk" aria-label={t("shell.language.kk")} className={item}>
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
          variant="outline"
          size="icon"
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
