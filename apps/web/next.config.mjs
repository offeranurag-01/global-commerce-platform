/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@gacp/core'],
  // Owner 23 Dec: the WhatsApp number for "Chat on WhatsApp" (digits with country code). Empty = built-in default.
  env: { WHATSAPP_NUMBER: process.env.WHATSAPP_NUMBER ?? '' },
  poweredByHeader: false,
  async headers() {
    // Every page refuses to be framed, except the free embeddable widgets under /embed (owner 18 Dec 2026), which other
    // websites show in an iframe. Those pages hold no account, checkout or admin features.
    return [
      { source: '/:path*', headers: [{ key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }] },
      { source: '/((?!embed(?:/|$)).*)', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
    ];
  },
  async rewrites() {
    // In development the browser talks to the API through Next; in production Caddy routes /api and /go.
    const api = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
    return [{ source: '/api/:path*', destination: `${api}/:path*` }, { source: '/go/:id', destination: `${api}/go/:id` }];
  },
};
export default nextConfig;
