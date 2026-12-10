import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Safari reads the raw <head> when saving a Home Screen icon. Streamed metadata
  // lands in the body, so iOS keeps opening the site in a browser window.
  htmlLimitedBots: /.*/,
  async redirects() {
    return [
      { source: "/fuel", destination: "/health", permanent: false },
      { source: "/vitals", destination: "/health", permanent: false },
      { source: "/performance", destination: "/health?screen=training", permanent: false },
      { source: "/performance/session/:id", destination: "/health/session/:id", permanent: false },
      { source: "/operations", destination: "/productivity", permanent: false },
      { source: "/protocols", destination: "/productivity", permanent: false },
      { source: "/intel", destination: "/productivity", permanent: false },
      { source: "/treasury", destination: "/finance", permanent: false },
      { source: "/assets", destination: "/finance", permanent: false },
    ];
  },
};

export default nextConfig;
