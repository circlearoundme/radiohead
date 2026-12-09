import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  async headers() {
    const private_ = (source: string) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    });
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
      // Private routes carry buyer data and capability tokens: keep them out
      // of indexes even if a page forgets its own robots metadata.
      private_("/admin/:path*"),
      private_("/account/:path*"),
      private_("/orders/:path*"),
      private_("/payment/:path*"),
      private_("/api/:path*"),
    ];
  },
  async redirects() {
    return [
      { source: "/track", destination: "/orders/demo", permanent: false },
      { source: "/configure", destination: "/order", permanent: false },
      { source: "/cart", destination: "/order", permanent: false },
      { source: "/checkout", destination: "/order", permanent: false },
    ];
  },
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const config = process.env.SENTRY_DSN
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: true,
    })
  : nextConfig;

export default config;

// Security headers live here; the Content-Security-Policy is built per request
// in src/middleware.ts so it can carry a nonce for the inline theme script.
