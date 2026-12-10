import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";

import { AppShell } from "@/components/shell/AppShell";
import { ThemeProvider } from "@/components/shell/ThemeProvider";
import { LocaleProvider } from "@/lib/i18n";

import "./globals.css";

// cyrillic-ext — казахские ә ғ қ ң ө ұ ү һ і
const inter = Inter({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "HSE AI Dashboard",
  description: "ИИ-аналитика охраны труда и промышленной безопасности",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // состояние сайдбара (свёрнут/развёрнут) хранится в cookie shadcn sidebar
  const cookieStore = await cookies();
  const sidebarCookie = cookieStore.get("sidebar_state")?.value;
  const defaultOpen = sidebarCookie === undefined ? true : sidebarCookie === "true";

  return (
    <html lang="ru" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-svh bg-background font-sans text-foreground antialiased">
        <ThemeProvider>
          <LocaleProvider>
            <AppShell defaultOpen={defaultOpen}>{children}</AppShell>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
