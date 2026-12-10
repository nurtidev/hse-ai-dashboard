"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, ShieldCheck } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { useDataSource } from "./DataSourceProvider";
import { NAV, isActive } from "./nav";

const ACTIVE =
  "data-[active=true]:bg-brand-muted data-[active=true]:font-medium data-[active=true]:text-brand-strong data-[active=true]:[&>svg]:text-brand";

export function AppSidebar() {
  const pathname = usePathname();
  const t = useT();
  const { isMobile, setOpenMobile } = useSidebar();
  const { companyName } = useDataSource();

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" aria-label={t("shell.mainNav")}>
      <SidebarHeader className="px-3 pt-4 pb-2">
        <Link
          href="/"
          onClick={closeOnMobile}
          className="flex items-center gap-2.5 rounded-md p-1 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:p-0"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand text-brand-foreground">
            <ShieldCheck aria-hidden="true" className="size-[18px]" strokeWidth={2} />
          </span>
          <span className="min-w-0 group-data-[collapsible=icon]:hidden">
            <span className="block text-sm leading-tight font-semibold text-foreground">{t("shell.appName")}</span>
            <span className="block truncate text-xs text-muted-foreground" title={companyName}>
              {companyName || t("shell.tagline")}
            </span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="gap-0 px-1">
        {NAV.map((group) => (
          <SidebarGroup key={group.id} className="py-1.5">
            <SidebarGroupLabel className="h-7 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              {t(group.label)}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  const label = t(item.label);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton asChild isActive={active} tooltip={label} className={ACTIVE}>
                        <Link href={item.href} onClick={closeOnMobile} aria-current={active ? "page" : undefined}>
                          <item.icon aria-hidden="true" />
                          <span>{label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      {/* в свёрнутом виде блок скрыт: «Данные» остаётся пунктом меню */}
      <SidebarFooter className="p-3 group-data-[collapsible=icon]:hidden">
        <DataSourceCard onNavigate={closeOnMobile} />
      </SidebarFooter>
      <SidebarRail aria-label={t("shell.sidebar.toggle")} title={t("shell.sidebar.toggle")} />
    </Sidebar>
  );
}

/** Блок «Источник данных» внизу сайдбара: набор, число происшествий, ссылка на /data. */
function DataSourceCard({ onNavigate }: { onNavigate: () => void }) {
  const t = useT();
  const f = useFormat();
  const pathname = usePathname();
  const { status, error, isDemo, incidentRows } = useDataSource();
  const active = pathname === "/data";
  const label = error
    ? t("shell.dataSource.unavailable")
    : status
      ? t(isDemo ? "shell.dataSource.demo" : "shell.dataSource.enterprise")
      : t("common.word.loading");

  return (
    <>
      <Link
        href="/data"
        onClick={onNavigate}
        className={cn(
          "block rounded-lg border px-3 py-2.5 text-xs transition-colors outline-none group-data-[collapsible=icon]:hidden focus-visible:ring-2 focus-visible:ring-sidebar-ring",
          active ? "border-brand/40 bg-brand-muted" : "bg-sidebar hover:bg-sidebar-accent",
        )}
      >
        <div className="mb-1.5 text-[11px] text-muted-foreground">{t("shell.dataSource.title")}</div>
        <div className="flex min-w-0 items-center gap-2 font-medium text-foreground">
          <span
            aria-hidden="true"
            className={cn("size-1.5 shrink-0 rounded-full", error ? "bg-destructive" : isDemo ? "bg-muted-foreground" : "bg-brand")}
          />
          <span className="truncate">{label}</span>
        </div>
        {incidentRows != null ? (
          <div className="mt-0.5 pl-3.5 text-[11px] text-muted-foreground tabular-nums">
            {t("shell.dataSource.incidents", { count: f.number(incidentRows) })}
          </div>
        ) : null}
        <div className="mt-1.5 flex items-center gap-0.5 text-brand">
          {t(isDemo ? "shell.dataSource.uploadOwn" : "shell.dataSource.manage")}
          <ChevronRight aria-hidden="true" className="size-3.5" />
        </div>
      </Link>
    </>
  );
}
