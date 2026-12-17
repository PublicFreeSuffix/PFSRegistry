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

export async function sendMail(message: MailMessage): Promise<MailSendResult> {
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
