"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { useFormat } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useMeasures } from "@/lib/measures";
import { cn } from "@/lib/utils";

import { useDataSource } from "./DataSourceProvider";
import { DATA_NAV, NAV, isActive } from "./nav";

/** Пункт меню на тёмном сайдбаре: наведение — чуть светлее, активный — #23272e + белый. */
const ITEM =
  "h-9 gap-2.5 px-2.5 text-[13px] text-sidebar-foreground hover:bg-sidebar-hover hover:text-white active:bg-sidebar-hover active:text-white data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground [&>svg]:text-sidebar-muted-foreground hover:[&>svg]:text-white data-active:[&>svg]:text-white";

export function AppSidebar() {
  const pathname = usePathname();
  const t = useT();
  const { isMobile, setOpenMobile } = useSidebar();
  const { companyName } = useDataSource();
  const { data: measures } = useMeasures();
  const openMeasures = measures?.summary.open ?? 0;

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" aria-label={t("shell.mainNav")}>
      <SidebarHeader className="px-3 pt-4 pb-3">
        <Link
          href="/"
          onClick={closeOnMobile}
          className="flex items-center gap-2.5 rounded-md p-1 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:p-0"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <ShieldCheck aria-hidden="true" className="size-[18px]" strokeWidth={2} />
          </span>
          <span className="min-w-0 group-data-[collapsible=icon]:hidden">
            <span className="block text-sm leading-tight font-semibold text-white">{t("shell.appName")}</span>
            <span className="block truncate text-[11px] text-sidebar-muted-foreground" title={companyName}>
              {companyName || t("shell.tagline")}
            </span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="gap-0 px-1">
        <SidebarGroup className="py-1">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {NAV.map((item) => {
                const active = isActive(pathname, item.href);
                const label = t(item.label);
                const count = item.badge === "measuresOpen" ? openMeasures : 0;
                const countText = count > 0 ? t("shell.measures.open", { count }) : null;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={countText ? `${label} · ${countText}` : label}
                      className={ITEM}
                    >
                      <Link href={item.href} onClick={closeOnMobile} aria-current={active ? "page" : undefined}>
                        <item.icon aria-hidden="true" />
                        <span>
                          {label}
                          {countText ? <span className="sr-only">, {countText}</span> : null}
                        </span>
                      </Link>
                    </SidebarMenuButton>
                    {count > 0 ? (
                      <SidebarMenuBadge
                        aria-hidden="true"
                        className="right-2 rounded-full bg-sidebar-divider px-1.5 text-[11px] font-semibold text-white peer-hover/menu-button:text-white peer-data-active/menu-button:text-white peer-data-[size=default]/menu-button:top-2"
                      >
                        {count}
                      </SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3 group-data-[collapsible=icon]:px-2">
        <DataSourceFooter onNavigate={closeOnMobile} />
      </SidebarFooter>
      <SidebarRail aria-label={t("shell.sidebar.toggle")} title={t("shell.sidebar.toggle")} />
    </Sidebar>
  );
}

/** Низ сайдбара: «Данные: демо-набор · 600 происшествий» и ссылка «Настройки данных». */
function DataSourceFooter({ onNavigate }: { onNavigate: () => void }) {
  const t = useT();
  const f = useFormat();
  const pathname = usePathname();
  const { status, error, isDemo, incidentRows } = useDataSource();
  const active = isActive(pathname, DATA_NAV.href);
  const settings = t(DATA_NAV.label);

  const source = error
    ? t("shell.dataSource.unavailable")
    : t(isDemo ? "shell.dataSource.demoSet" : "shell.dataSource.ownSet");
  const line =
    status && incidentRows != null
      ? `${t("shell.dataSource.line", { source })} · ${t("shell.dataSource.incidents", { count: f.number(incidentRows) })}`
      : t("shell.dataSource.line", { source });

  return (
    <>
      {/* развёрнутый сайдбар */}
      <div className="rounded-lg border border-sidebar-divider px-3 py-2.5 text-xs leading-relaxed group-data-[collapsible=icon]:hidden">
        <div className={cn("text-sidebar-muted-foreground", !status && !error && "invisible")}>{line}</div>
        <Link
          href={DATA_NAV.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "mt-0.5 inline-block rounded-sm underline-offset-2 outline-none hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-sidebar-ring",
            active ? "font-medium text-white" : "text-sidebar-foreground",
          )}
        >
          {settings}
        </Link>
      </div>
      {/* свёрнутый сайдбар: только иконка */}
      <SidebarMenu className="hidden group-data-[collapsible=icon]:flex">
        <SidebarMenuItem>
          <SidebarMenuButton asChild isActive={active} tooltip={`${settings} · ${line}`} className={ITEM}>
            <Link href={DATA_NAV.href} onClick={onNavigate} aria-current={active ? "page" : undefined}>
              <DATA_NAV.icon aria-hidden="true" />
              <span>{settings}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </>
  );
}
