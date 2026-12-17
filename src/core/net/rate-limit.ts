import { clientIp, ipRateLimitKey } from './real-ip';

export interface RateLimitRule {
  limit: number;
  windowMs: number;
}

export const RATE_LIMIT_BUCKETS: Record<string, RateLimitRule> = {
  'domains.check': { limit: 60, windowMs: 60_000 },
  'domains.register': { limit: 10, windowMs: 300_000 },
  'domains.update': { limit: 30, windowMs: 300_000 },
  'domains.renew': { limit: 10, windowMs: 300_000 },
  'auth.login': { limit: 15, windowMs: 300_000 },
  'auth.oauth': { limit: 30, windowMs: 300_000 },
  'auth.emailSend': { limit: 5, windowMs: 600_000 },
  'auth.emailConfirm': { limit: 12, windowMs: 300_000 },
  'setup.submit': { limit: 10, windowMs: 300_000 },
  'admin.write': { limit: 60, windowMs: 60_000 }
};

interface BucketEntry {
  timestamps: number[];
}

const globalStore = globalThis as unknown as {
  __pfsRateLimitStore?: Map<string, BucketEntry>;
};

function getStore(): Map<string, BucketEntry> {
  if (!globalStore.__pfsRateLimitStore) {
    globalStore.__pfsRateLimitStore = new Map();
  }
  return globalStore.__pfsRateLimitStore;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function checkRateLimit(
  bucket: keyof typeof RATE_LIMIT_BUCKETS | string,
  identity: string,
  now = Date.now()
): RateLimitResult {
  const rule = RATE_LIMIT_BUCKETS[bucket] ?? { limit: 60, windowMs: 60_000 };
  const store = getStore();
  const key = `${bucket}:${identity}`;
  const cutoff = now - rule.windowMs;

  let entry = store.get(key);
  if (!entry) {
    entry = { timestamps: [] };
    store.set(key, entry);
  }

  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= rule.limit) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + rule.windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  entry.timestamps.push(now);

  // Prevent unbounded memory growth under spray attacks
  if (store.size > 10_000) {
    const firstKey = store.keys().next().value;
    if (firstKey) store.delete(firstKey);
  }

  return {
    allowed: true,
    remaining: Math.max(0, rule.limit - entry.timestamps.length),
    retryAfterSec: 0
  };
}

export function checkRequestRateLimit(
  req: Request,
  bucket: keyof typeof RATE_LIMIT_BUCKETS | string,
  userId?: string
): RateLimitResult {
  const identity = userId ? `u:${userId}` : `ip:${ipRateLimitKey(clientIp(req))}`;
  return checkRateLimit(bucket, identity);
}

export function clearRateLimitsForTests(): void {
  getStore().clear();
}
