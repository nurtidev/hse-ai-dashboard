import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // индикатор dev-режима Next не должен попадать в видеодемо и скриншоты
  devIndicators: false,
};

export default nextConfig;
