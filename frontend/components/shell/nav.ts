import {
  Building2,
  Database,
  FileText,
  LayoutDashboard,
  ListChecks,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import type { TKey } from "@/lib/i18n/dictionaries";

export type NavItem = {
  href: string;
  label: TKey;
  icon: LucideIcon;
  /** Справа от пункта — счётчик открытых мер. */
  badge?: "measuresOpen";
};

/** Пять разделов, без групп (docs/NEW_IA.md, раздел 1). «Спросить ИИ» — не пункт меню, а панель. */
export const NAV: NavItem[] = [
  { href: "/", label: "common.nav.summary", icon: LayoutDashboard },
  { href: "/orgs", label: "common.nav.orgs", icon: Building2 },
  { href: "/incidents", label: "common.nav.incidents", icon: TriangleAlert },
  { href: "/measures", label: "common.nav.measures", icon: ListChecks, badge: "measuresOpen" },
  { href: "/reports", label: "common.nav.reports", icon: FileText },
];

/** Ссылка внизу сайдбара — не пункт меню. */
export const DATA_NAV: NavItem = { href: "/data", label: "common.nav.data", icon: Database };

export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Раздел для текущего адреса — для хлебных крошек в верхней панели. */
export function findNav(pathname: string): NavItem | null {
  if (isActive(pathname, DATA_NAV.href)) return DATA_NAV;
  return NAV.find((item) => isActive(pathname, item.href)) ?? null;
}
