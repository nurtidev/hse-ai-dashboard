import {
  ClipboardCheck,
  Database,
  FileSearch,
  FileText,
  LayoutDashboard,
  ListChecks,
  MessageSquareText,
  Send,
  TrendingDown,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import type { TKey } from "@/lib/i18n/dictionaries";

export type NavItem = { href: string; label: TKey; icon: LucideIcon };
export type NavGroup = { id: string; label: TKey; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    id: "monitoring",
    label: "common.navGroup.monitoring",
    items: [
      { href: "/", label: "common.nav.overview", icon: LayoutDashboard },
      { href: "/incidents", label: "common.nav.incidents", icon: TriangleAlert },
      { href: "/korgau", label: "common.nav.audits", icon: ClipboardCheck },
    ],
  },
  {
    id: "analysis",
    label: "common.navGroup.analysis",
    items: [
      { href: "/investigate", label: "common.nav.investigate", icon: FileSearch },
      { href: "/recommendations", label: "common.nav.recommendations", icon: ListChecks },
      { href: "/chat", label: "common.nav.chat", icon: MessageSquareText },
    ],
  },
  {
    id: "reporting",
    label: "common.navGroup.reporting",
    items: [
      { href: "/kpi", label: "common.nav.kpi", icon: TrendingDown },
      { href: "/report", label: "common.nav.report", icon: FileText },
      { href: "/telegram", label: "common.nav.telegram", icon: Send },
    ],
  },
  {
    id: "settings",
    label: "common.navGroup.settings",
    items: [{ href: "/data", label: "common.nav.data", icon: Database }],
  },
];

export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Группа и пункт навигации для текущего адреса — для заголовка в верхней панели. */
export function findNav(pathname: string): { group: NavGroup; item: NavItem } | null {
  for (const group of NAV) {
    for (const item of group.items) {
      if (isActive(pathname, item.href)) return { group, item };
    }
  }
  return null;
}
