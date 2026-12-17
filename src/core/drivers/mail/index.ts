import crypto from 'node:crypto';
import { getDb } from '@/db';
import { emailLogs } from '@/db/schema';
import { HttpMailDriver } from './http';
import type { MailDriver, MailMessage, MailSendResult } from './types';

export * from './types';
export * from './templates';
export { sendViaHttpMail } from './http';

const globalForMail = globalThis as unknown as {
  __pfsTestMailDriver?: MailDriver | null;
};

export function setTestMailDriver(driver: MailDriver | null): void {
  globalForMail.__pfsTestMailDriver = driver;
}

export function getMailDriver(): MailDriver {
  if (globalForMail.__pfsTestMailDriver) {
    return globalForMail.__pfsTestMailDriver;
  }
  return new HttpMailDriver();
}

/**
 * Deterministic placeholder emails assigned to users registering through OAuth channels
 * that deliberately do not pass a real email address (e.g. LinuxSB), formatted as
 * `<subject-id>@<provider-slug>.oauth`. Mail to them is not deliverable, so it is skipped.
 */
export function isPlaceholderOAuthEmail(email: string): boolean {
  return email.toLowerCase().endsWith('.oauth');
}

export async function sendMail(message: MailMessage): Promise<MailSendResult> {
  if (isPlaceholderOAuthEmail(message.to)) {
    return { status: 'skipped', error: 'Placeholder OAuth email address is not deliverable' };
  }
  const driver = getMailDriver();
  const result = await driver.send(message);

  try {
    const db = getDb();
    await db
      .insert(emailLogs)
      .values({
        id: crypto.randomUUID(),
        recipient: message.to,
        template: message.template,
        subject: message.subject,
        status: result.status,
        error: result.error ?? null,
        createdAt: new Date()
      })
      .run();
  } catch (err) {
    console.error('[mail] Failed to record email log:', err);
  }

  return result;
}
