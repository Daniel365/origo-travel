import type { NextConfig } from "next";

// 管理端 Nest API（apps/console）地址。rewrites() 在 next build 时求值写进 routes-manifest，
// 所以 BACKEND_ORIGIN 必须在构建期给（Dockerfile 用 build-arg 注入）。
const BACKEND = process.env.BACKEND_ORIGIN ?? "http://127.0.0.1:3000";

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: false,
  // Next 16 dev 默认拦截 127.0.0.1 的 /_next/* 资源，导致客户端 chunk 403、登录页不 hydrate。
  allowedDevOrigins: ["127.0.0.1", "localhost"],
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
