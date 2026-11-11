import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },

  async redirects() {
    return [
      {
        // www -> canonical bare host (takes effect once www has DNS and is
        // attached to the project).
        source: "/:path*",
        has: [{ type: "host", value: "www.sweep.reverbsolution.com" }],
        destination: "https://sweep.reverbsolution.com/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
