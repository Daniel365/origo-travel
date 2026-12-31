import type { NextConfig } from "next";

// 管理端 Nest API（apps/console）地址。rewrites() 在 next build 时求值写进 routes-manifest，
// 所以 BACKEND_ORIGIN 必须在构建期给（Dockerfile 用 build-arg 注入）。
const BACKEND = process.env.BACKEND_ORIGIN ?? "http://127.0.0.1:3000";

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND}/api/:path*` }];
  },
};

export default nextConfig;
