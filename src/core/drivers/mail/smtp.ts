import nodemailer from 'nodemailer';
import {
  getResolvedContactEmail,
  getSetting,
  getSettingBool,
  getSettingInt
} from '@/services/settings';
import type { MailDriver, MailMessage, MailSendResult } from './types';

export class SmtpMailDriver implements MailDriver {
  readonly name = 'smtp';

  async send(message: MailMessage): Promise<MailSendResult> {
    const host = getSetting('smtp.host');
    const port = getSettingInt('smtp.port', 587);
    const secure = getSettingBool('smtp.secure');
    const user = getSetting('smtp.user');
    const pass = getSetting('smtp.pass');
    const fromEmail = getSetting('smtp.fromEmail') || user;
    const fromName = getSetting('smtp.fromName') || getSetting('brand.name') || 'PFS Registry';

    if (!host || !fromEmail) {
      return {
        status: 'skipped',
        error: 'SMTP host or fromEmail is not configured'
      };
    }

    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        ...(user ? { auth: { user, pass } } : {}),
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000
      });

      const replyTo = getResolvedContactEmail();
      const info = await transporter.sendMail({
        from: fromName ? `"${fromName.replace(/"/g, '')}" <${fromEmail}>` : fromEmail,
        ...(replyTo ? { replyTo } : {}),
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text
      });

      return { status: 'sent', messageId: info.messageId };
    } catch (err) {
      return {
        status: 'failed',
        error: err instanceof Error ? err.message : 'SMTP delivery failed'
      };
    }
  }
}
