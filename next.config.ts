import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  // Pin the missing/invalid default too, so a runtime environment change
  // cannot enable the API in a build whose client has no selector.
  env: {
    NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE:
      process.env.NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE ?? "false",
  },
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: false },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        // Protect learner accounts and classroom views against framing,
        // content-type sniffing and unnecessary device permission prompts.
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=(), payment=()" },
        // Keep Next.js script loading intact; only restrict embeddings and
        // legacy plugin objects until a nonce-based CSP can be validated.
        { key: "Content-Security-Policy",
          value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
        ...(process.env.NODE_ENV === "production" ? [{
          key: "Strict-Transport-Security",
          // Do not force HTTPS on unrelated subdomains of future custom domains.
          value: "max-age=31536000",
        }] : []),
      ],
    }, {
      // Studio switches views in place on the root document. Keep all other
      // routes denied and require browser permission for same-origin audio.
      source: "/",
      headers: [{ key: "Permissions-Policy",
        value: "camera=(), microphone=(self), geolocation=(), payment=()" }],
    }];
  },
};
export default nextConfig;
