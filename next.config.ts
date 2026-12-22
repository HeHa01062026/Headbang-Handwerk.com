import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  serverExternalPackages: ["firebase-admin", "mysql2"],
  async headers() {
    return [
      {
        // Die Festivalbörse ist bewusst nur per Direktlink erreichbar und
        // wird nicht indexiert (zusätzlich zu robots-Metadaten der Seite).
        source: "/boerse",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
