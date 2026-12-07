import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Safari reads the raw <head> when saving a Home Screen icon. Streamed metadata
  // lands in the body, so iOS keeps opening the site in a browser window.
  htmlLimitedBots: /.*/,
};

export default nextConfig;
