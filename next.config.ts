import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships WASM + data files it loads from its own folder; pg has optional native bits.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
};

export default nextConfig;
