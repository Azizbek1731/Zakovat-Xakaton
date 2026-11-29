import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // `npm run dev:phone`: a phone on the same Wi-Fi opens the dev server by its LAN address.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  partialPrefetching: true,
  // PGlite loads its own WASM and data files at runtime, so it must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // SQL migrations are read from disk on first request (see src/db/index.ts).
  outputFileTracingIncludes: {
    "/*": ["./drizzle/**/*"],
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
