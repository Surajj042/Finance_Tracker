import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentUpgrade: "security",
    staleTimes: {
      dynamic: 30, // Retain dynamically rendered routes in client cache for 30s during tab transitions
      static: 180, // Cache static and prefetched page segments for 3 minutes
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
