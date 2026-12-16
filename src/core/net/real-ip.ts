/**
 * Adaptive Real Client IP Resolution.
 *
 * Supports all common deployment topologies via `TRUST_PROXY`:
 *  - `auto` (default): detects Cloudflare (`CF-Connecting-IP` + `CF-Ray`),
 *    then Nginx (`X-Real-IP` / `X-Forwarded-For` rightmost untrusted hop),
 *    then falls back to direct socket/unknown.
 *  - `cloudflare`: trusts `CF-Connecting-IP`, falls back to Nginx chain
 *    (supports CF -> Nginx -> Node.js).
 *  - `nginx`: trusts `X-Real-IP`, then `X-Forwarded-For` skipping `TRUSTED_PROXY_COUNT` hops.
 *  - `direct`: ignores proxy headers to prevent IP spoofing when directly exposed.
 */

export type TrustProxyMode = 'auto' | 'cloudflare' | 'nginx' | 'direct';

export const UNKNOWN_IP = 'unknown';

export function trustProxyMode(): TrustProxyMode {
  const raw = (process.env.TRUST_PROXY ?? 'auto').trim().toLowerCase();
  if (raw === 'cloudflare' || raw === 'nginx' || raw === 'direct' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

export function isPlausibleIp(value: string): boolean {
  const v = value.trim();
  if (v.length === 0 || v.length > 45) return false;
  if (v.includes(':')) {
    return /^[0-9a-fA-F:.]+$/.test(v) && (v.match(/:/g)?.length ?? 0) >= 2;
  }
  const parts = v.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}

function pickFromXff(xff: string, trustedCount: number): string | null {
  const hops = xff
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  if (hops.length === 0) return null;
  if (trustedCount <= 0) return null;
  const idx = Math.max(0, hops.length - trustedCount);
  const hop = hops[idx] ?? '';
  return isPlausibleIp(hop) ? hop : null;
}

export interface HeaderReadable {
  get(name: string): string | null;
}

export function clientIpFromHeaders(
  headers: HeaderReadable,
  options?: { mode?: TrustProxyMode; trustedProxyCount?: number; remoteAddress?: string | null }
): string {
  const mode = options?.mode ?? trustProxyMode();

  if (mode === 'direct') {
    const remote = options?.remoteAddress?.trim();
    if (remote && isPlausibleIp(remote)) return remote;
    return UNKNOWN_IP;
  }

  // Cloudflare header (in `cloudflare` mode always checked; in `auto` mode checked when CF-Ray or CF-Connecting-IP is present)
  if (mode === 'cloudflare' || mode === 'auto') {
    const cfIp = headers.get('cf-connecting-ip');
    const hasCfSignal = mode === 'cloudflare' || Boolean(headers.get('cf-ray'));
    if (cfIp && hasCfSignal && isPlausibleIp(cfIp)) {
      return cfIp.trim();
    }
  }

  // Nginx / reverse proxy headers
  const realIp = headers.get('x-real-ip');
  if (realIp && isPlausibleIp(realIp)) {
    return realIp.trim();
  }

  const rawCount =
    options?.trustedProxyCount ?? Number(process.env.TRUSTED_PROXY_COUNT ?? 1);
  const trustedCount =
    Number.isFinite(rawCount) && rawCount >= 0 ? Math.floor(rawCount) : 1;

  const xff = headers.get('x-forwarded-for');
  if (xff) {
    const picked = pickFromXff(xff, trustedCount);
    if (picked) return picked;
  }

  // Fallback for direct socket if provided
  const remote = options?.remoteAddress?.trim();
  if (remote && isPlausibleIp(remote)) return remote;

  return UNKNOWN_IP;
}

export function clientIp(req: Request): string {
  return clientIpFromHeaders(req.headers);
}

function ipv6Groups(value: string): number[] | null {
  let s = value.toLowerCase();
  const v4 = s.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) {
    const o = v4[1].split('.').map(Number);
    if (o.length !== 4 || o.some((n) => n > 255)) return null;
    s = `${s.slice(0, s.length - v4[1].length)}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves[1] ? halves[1].split(':') : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 && missing !== 0) return null;
  if (halves.length === 2 && missing < 0) return null;
  const groups = [
    ...left,
    ...new Array<string>(halves.length === 2 ? missing : 0).fill('0'),
    ...right
  ];
  const nums = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return nums.some((n) => Number.isNaN(n)) ? null : nums;
}

/**
 * Normalizes IPv6 addresses to /64 prefix for rate limiting so attackers cannot
 * bypass per-IP rate limits by rotating interface IDs inside a /64 allocation.
 */
export function ipRateLimitKey(ip: string): string {
  const v = ip.trim();
  if (!v || v === UNKNOWN_IP || !v.includes(':')) return v;
  const groups = ipv6Groups(v);
  if (!groups) return v;
  return `${groups
    .slice(0, 4)
    .map((g) => g.toString(16))
    .join(':')}::/64`;
}
