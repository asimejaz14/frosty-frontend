import type { NextConfig } from "next";

/**
 * The POS is a client-rendered app (data comes from the API layer in the
 * browser), so Cache Components / partial prefetching are left off.
 */
const nextConfig: NextConfig = {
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
