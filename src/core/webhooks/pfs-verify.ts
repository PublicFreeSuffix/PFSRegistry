import crypto from 'node:crypto';

export const WEBHOOK_TOLERANCE_SECONDS = 300;

export const RECOMMENDED_PFS_WEBHOOK_EVENTS = [
  'domain:suspended',
  'domain:activated',
  'domain:expired',
  'domain:released',
  'domain:deleted',
  'domain:renewed',
  'domain:nsChanged',
  'domain:contactVerified',
  'domain:contactUpdated',
  'domain:contactChanged'
] as const;

export interface WebhookHeaderReadable {
  get(name: string): string | null;
}

/**
 * Verifies MyBlogs / SEUS outbound webhook signature:
 *   Header `X-Comit-Signature`: `t=<unix_seconds>,v1=<hex_hmac_sha256>`
 *   Fallback timestamp header `X-Comit-Timestamp`
 *   HMAC-SHA256(secret, `${timestamp}.${rawBody}`)
 */
export function verifyPfsWebhookSignature(
  secret: string,
  rawBody: string,
  headers: WebhookHeaderReadable,
  nowSeconds = Math.floor(Date.now() / 1000)
): boolean {
  if (!secret) return false;

  const sigHeader = headers.get('x-comit-signature') ?? '';
  let timestamp: string | null = null;
  let signature: string | null = null;

  for (const part of sigHeader.split(',')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key === 't' && timestamp === null) timestamp = value;
    if (key === 'v1' && signature === null) signature = value;
  }

  if ((!timestamp || !/^\d+$/.test(timestamp)) && headers.get('x-comit-timestamp')) {
    timestamp = (headers.get('x-comit-timestamp') ?? '').trim();
  }

  if (!signature || !timestamp || !/^\d+$/.test(timestamp)) return false;
  if (!/^[0-9a-f]{64}$/i.test(signature)) return false;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(nowSeconds - tsNum) > WEBHOOK_TOLERANCE_SECONDS) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(signature.toLowerCase(), 'hex');
  return (
    expectedBuf.length === receivedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, receivedBuf)
  );
}

/**
 * Helper used in tests to produce a valid `X-Comit-Signature` header.
 */
export function signPfsWebhookPayload(
  secret: string,
  rawBody: string,
  timestamp = Math.floor(Date.now() / 1000)
): { signatureHeader: string; timestampHeader: string } {
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
  return {
    signatureHeader: `t=${timestamp},v1=${sig}`,
    timestampHeader: String(timestamp)
  };
}
