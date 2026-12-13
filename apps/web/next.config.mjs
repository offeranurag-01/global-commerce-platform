/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@gacp/core'],
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ] }];
  },
  async rewrites() {
    // In development the browser talks to the API through Next; in production Caddy routes /api and /go.
    const api = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
    return [{ source: '/api/:path*', destination: `${api}/:path*` }, { source: '/go/:id', destination: `${api}/go/:id` }];
  },
};
export default nextConfig;
