import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb, getRuntimeEnv } from '@/db';
import { adminLoginIpLocks, oauthAccounts, users } from '@/db/schema';

export const ADMIN_MAX_FAILED_ATTEMPTS = 3;
export const ADMIN_IP_LOCK_HOURS = 72;
export const ADMIN_IP_LOCK_MS = ADMIN_IP_LOCK_HOURS * 60 * 60 * 1000;
const CAPTCHA_TTL_SECONDS = 300; // 5 minutes

function captchaSigningKey(): Buffer {
  const secret =
    getRuntimeEnv('APP_SECRET') ||
    getRuntimeEnv('SESSION_SECRET') ||
    'dev-insecure-default-change-me-in-production-32bytes!';
  return crypto.createHash('sha256').update(`admin-captcha:${secret}`).digest();
}

/**
 * Returns true if at least one administrator account has linked an OAuth provider.
 * Once linked, email+password admin login is disabled at both UI and API layers.
 */
export async function hasAdminLinkedOAuth(): Promise<boolean> {
  try {
    const db = getDb();
    const row = await db
      .select({ id: oauthAccounts.id })
      .from(oauthAccounts)
      .innerJoin(users, eq(oauthAccounts.userId, users.id))
      .where(eq(users.role, 'admin'))
      .limit(1)
      .get();
    return Boolean(row);
  } catch {
    return false;
  }
}

function renderNumericCaptchaSvg(code: string): string {
  const width = 148;
  const height = 44;
  const digits = code.split('');

  const noiseLines: string[] = [];
  for (let i = 0; i < 4; i++) {
    const x1 = crypto.randomInt(0, 30);
    const y1 = crypto.randomInt(4, height - 4);
    const x2 = crypto.randomInt(width - 30, width);
    const y2 = crypto.randomInt(4, height - 4);
    noiseLines.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#94a3b8" stroke-opacity="0.45" stroke-width="1.2"/>`
    );
  }

  const digitEls = digits.map((d, idx) => {
    const x = 16 + idx * 21 + crypto.randomInt(-2, 3);
    const y = 29 + crypto.randomInt(-3, 4);
    const rot = crypto.randomInt(-14, 15);
    return `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="22" font-weight="700" fill="#0f172a">${d}</text>`;
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="100%" height="100%" rx="8" fill="#f1f5f9"/>
    ${noiseLines.join('')}
    ${digitEls.join('')}
  </svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

export function generateNumericCaptcha(
  ip: string,
  nowSec = Math.floor(Date.now() / 1000)
): {
  code: string;
  svgDataUrl: string;
  captchaToken: string;
  expiresAt: number;
} {
  const code = String(crypto.randomInt(100000, 1000000));
  const nonce = crypto.randomBytes(12).toString('hex');
  const exp = nowSec + CAPTCHA_TTL_SECONDS;
  const payload = `${nonce}.${exp}`;
  const sig = crypto
    .createHmac('sha256', captchaSigningKey())
    .update(`${payload}.${code}.${ip}`)
    .digest('hex');

  return {
    code,
    svgDataUrl: renderNumericCaptchaSvg(code),
    captchaToken: `${payload}.${sig}`,
    expiresAt: exp
  };
}

export function verifyNumericCaptcha(params: {
  code: string;
  token: string;
  ip: string;
  nowSec?: number;
}): boolean {
  const cleanedCode = params.code.trim();
  if (!/^\d{6}$/.test(cleanedCode)) return false;
  const parts = params.token.trim().split('.');
  if (parts.length !== 3) return false;
  const [nonce, expStr, sig] = parts;
  const exp = Number(expStr);
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  if (!nonce || !Number.isFinite(exp) || exp < nowSec) return false;
  if (!/^[0-9a-f]{64}$/i.test(sig)) return false;

  const expected = crypto
    .createHmac('sha256', captchaSigningKey())
    .update(`${nonce}.${expStr}.${cleanedCode}.${params.ip}`)
    .digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(sig, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function checkAdminIpLock(
  ip: string,
  now = new Date()
): Promise<{
  locked: boolean;
  lockedUntil: Date | null;
  retryAfterSec: number;
  failedCount: number;
}> {
  const db = getDb();
  const row = await db.select().from(adminLoginIpLocks).where(eq(adminLoginIpLocks.ip, ip)).get();

  if (!row) {
    return { locked: false, lockedUntil: null, retryAfterSec: 0, failedCount: 0 };
  }

  if (row.lockedUntil && row.lockedUntil.getTime() > now.getTime()) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 1000)
    );
    return {
      locked: true,
      lockedUntil: row.lockedUntil,
      retryAfterSec,
      failedCount: row.failedCount
    };
  }

  return {
    locked: false,
    lockedUntil: null,
    retryAfterSec: 0,
    failedCount: row.lockedUntil ? 0 : row.failedCount
  };
}

export async function recordAdminLoginFailure(
  ip: string,
  now = new Date()
): Promise<{
  failedCount: number;
  locked: boolean;
  lockedUntil: Date | null;
  remainingAttempts: number;
}> {
  const db = getDb();
  const existing = await db
    .select()
    .from(adminLoginIpLocks)
    .where(eq(adminLoginIpLocks.ip, ip))
    .get();

  // If a prior 72h lock has already expired, start fresh at 1
  const prevCount =
    existing && (!existing.lockedUntil || existing.lockedUntil.getTime() > now.getTime())
      ? existing.failedCount
      : 0;
  const nextCount = prevCount + 1;
  const shouldLock = nextCount >= ADMIN_MAX_FAILED_ATTEMPTS;
  const lockedUntil = shouldLock ? new Date(now.getTime() + ADMIN_IP_LOCK_MS) : null;

  await db
    .insert(adminLoginIpLocks)
    .values({
      ip,
      failedCount: nextCount,
      lockedUntil,
      lastAttemptAt: now
    })
    .onConflictDoUpdate({
      target: adminLoginIpLocks.ip,
      set: {
        failedCount: nextCount,
        lockedUntil,
        lastAttemptAt: now
      }
    })
    .run();

  return {
    failedCount: nextCount,
    locked: shouldLock,
    lockedUntil,
    remainingAttempts: Math.max(0, ADMIN_MAX_FAILED_ATTEMPTS - nextCount)
  };
}

export async function clearAdminIpLock(ip: string): Promise<void> {
  const db = getDb();
  await db.delete(adminLoginIpLocks).where(eq(adminLoginIpLocks.ip, ip)).run();
}
