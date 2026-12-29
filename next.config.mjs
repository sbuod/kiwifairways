/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  // Static export has no image optimisation server
  images: { unoptimized: true },
  reactStrictMode: true,
  // Don't let Next.js write its own notes for AI tools (AGENTS.md); see CLAUDE.md
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: https:",
              "connect-src 'self' https://*.supabase.co https://nominatim.openstreetmap.org",
              "frame-ancestors 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
