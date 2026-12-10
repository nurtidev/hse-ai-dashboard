import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // индикатор dev-режима Next не должен попадать в видеодемо и скриншоты
  devIndicators: false,

  // Старые адреса → новые разделы (docs/NEW_IA.md, раздел 1). Временные: папки старых страниц
  // ещё лежат в app/, из них переносят компоненты.
  async redirects() {
    return [
      { source: "/korgau", destination: "/orgs", permanent: false },
      { source: "/investigate", destination: "/incidents", permanent: false },
      { source: "/recommendations", destination: "/measures", permanent: false },
      { source: "/chat", destination: "/?ask=1", permanent: false },
      { source: "/kpi", destination: "/reports?tab=effect", permanent: false },
      { source: "/report", destination: "/reports", permanent: false },
      { source: "/telegram", destination: "/reports?tab=mailing", permanent: false },
    ];
  },
};

export default nextConfig;
