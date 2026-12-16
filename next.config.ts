import os from 'node:os';
import type { NextConfig } from 'next';

/**
 * Dev-only: allow opening the dev server from this machine's LAN IPs (e.g. http://192.168.x.x:3000
 * on a phone for PWA/mobile testing). Without this, Next.js blocks /_next dev resources
 * cross-origin, the page never hydrates and every client-side button silently does nothing.
 * Extra hosts can be added via DEV_ALLOWED_ORIGINS="host1,host2".
 */
function resolveAllowedDevOrigins(): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1']);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const iface of list ?? []) {
      if (iface.family === 'IPv4' && !iface.internal) hosts.add(iface.address);
    }
  }
  for (const extra of (process.env.DEV_ALLOWED_ORIGINS ?? '').split(',')) {
    const h = extra.trim();
    if (h) hosts.add(h);
  }
  return [...hosts];
}

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }
];

const nextConfig: NextConfig = {
  output: process.env.BUILD_STANDALONE === 'true' ? 'standalone' : undefined,
  allowedDevOrigins: resolveAllowedDevOrigins(),
  serverExternalPackages: ['better-sqlite3', 'nodemailer'],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'avatars.githubusercontent.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' }
    ]
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' }
        ]
      }
    ];
  }
};

export default nextConfig;
