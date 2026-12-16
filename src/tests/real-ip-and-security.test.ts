import { describe, expect, it, beforeEach } from 'vitest';
import {
  clientIpFromHeaders,
  ipRateLimitKey,
  isPlausibleIp,
  UNKNOWN_IP
} from '@/core/net/real-ip';
import { checkRateLimit, clearRateLimitsForTests } from '@/core/net/rate-limit';
import { decryptSecret, encryptSecret, maskSecret } from '@/core/crypto/secrets';

function makeHeaders(map: Record<string, string>) {
  const lower = new Map(Object.entries(map).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    get(name: string) {
      return lower.get(name.toLowerCase()) ?? null;
    }
  };
}

describe('Real client IP resolution (Cloudflare / Nginx / Direct / Auto)', () => {
  it('detects Cloudflare CF-Connecting-IP in cloudflare and auto modes', () => {
    const headers = makeHeaders({
      'cf-connecting-ip': '203.0.113.42',
      'cf-ray': '8a1b2c3d-SJC',
      'x-real-ip': '172.68.10.1',
      'x-forwarded-for': '203.0.113.42, 172.68.10.1'
    });
    expect(clientIpFromHeaders(headers, { mode: 'cloudflare' })).toBe('203.0.113.42');
    expect(clientIpFromHeaders(headers, { mode: 'auto' })).toBe('203.0.113.42');
  });

  it('ignores spoofed CF-Connecting-IP in auto mode when CF-Ray is absent and falls back to Nginx', () => {
    const headers = makeHeaders({
      'cf-connecting-ip': '1.2.3.4',
      'x-real-ip': '198.51.100.77'
    });
    expect(clientIpFromHeaders(headers, { mode: 'auto' })).toBe('198.51.100.77');
  });

  it('parses X-Forwarded-For skipping trusted proxy hops in nginx mode', () => {
    const headers = makeHeaders({
      'x-forwarded-for': '1.1.1.1, 198.51.100.25, 10.0.0.2'
    });
    expect(clientIpFromHeaders(headers, { mode: 'nginx', trustedProxyCount: 2 })).toBe(
      '198.51.100.25'
    );
    expect(clientIpFromHeaders(headers, { mode: 'nginx', trustedProxyCount: 1 })).toBe(
      '10.0.0.2'
    );
  });

  it('ignores all proxy headers in direct mode and uses socket remoteAddress or unknown', () => {
    const headers = makeHeaders({
      'cf-connecting-ip': '203.0.113.42',
      'x-real-ip': '198.51.100.77',
      'x-forwarded-for': '203.0.113.99'
    });
    expect(clientIpFromHeaders(headers, { mode: 'direct' })).toBe(UNKNOWN_IP);
    expect(
      clientIpFromHeaders(headers, { mode: 'direct', remoteAddress: '192.0.2.10' })
    ).toBe('192.0.2.10');
  });

  it('rejects garbage IP strings and normalizes IPv6 to /64 for rate limiting', () => {
    expect(isPlausibleIp('203.0.113.1')).toBe(true);
    expect(isPlausibleIp('999.0.0.1')).toBe(false);
    expect(isPlausibleIp('not-an-ip')).toBe(false);
    expect(ipRateLimitKey('2001:db8:abcd:0012::cafe:1234')).toBe('2001:db8:abcd:12::/64');
    expect(ipRateLimitKey('2001:db8:abcd:0012:ffff::1')).toBe('2001:db8:abcd:12::/64');
    expect(ipRateLimitKey('203.0.113.42')).toBe('203.0.113.42');
  });
});

describe('Rate limiter & AES-256-GCM secret encryption', () => {
  beforeEach(() => clearRateLimitsForTests());

  it('blocks requests exceeding bucket limit within window', () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 10; i++) {
      expect(checkRateLimit('domains.register', 'u:1', now + i * 10).allowed).toBe(true);
    }
    const blocked = checkRateLimit('domains.register', 'u:1', now + 500);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it('encrypts, decrypts, and masks secrets cleanly', () => {
    const plain = 'mbt_super_secret_token_987654321';
    const enc = encryptSecret(plain);
    expect(enc).not.toBe(plain);
    expect(decryptSecret(enc)).toBe(plain);
    expect(maskSecret(plain)).toBe('mbt_••••4321');
  });
});
