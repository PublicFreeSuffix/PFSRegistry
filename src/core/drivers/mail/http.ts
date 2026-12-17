import { getResolvedContactEmail, getSetting } from '@/services/settings';
import type { MailDriver, MailMessage, MailSendResult } from './types';

export interface HttpMailConfig {
  /** 'resend' | 'brevo' | custom HTTPS webhook URL */
  providerOrUrl: string;
  apiKey: string;
  fromEmail: string;
  fromName: string;
  replyTo?: string;
}

/**
 * Cloudflare Workers-native HTTP email delivery (zero raw TCP sockets / nodemailer).
 * Supports:
 *  - Resend: providerOrUrl = "resend" (free tier: 3,000 emails/month)
 *  - Brevo:  providerOrUrl = "brevo"  (free tier: 300 emails/day)
 *  - Custom: providerOrUrl = "https://your-mail-relay.example/send"
 */
export async function sendViaHttpMail(
  cfg: HttpMailConfig,
  message: Pick<MailMessage, 'to' | 'subject' | 'html' | 'text'>
): Promise<MailSendResult> {
  const provider = cfg.providerOrUrl.trim();
  const apiKey = cfg.apiKey.trim();
  const fromEmail = cfg.fromEmail.trim();
  const fromName = cfg.fromName.trim() || 'PFS Registry';

  if (!provider || !fromEmail) {
    return { status: 'skipped', error: 'Mail provider or fromEmail is not configured' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  try {
    const lower = provider.toLowerCase();

    // 1. Resend API (https://resend.com/docs/api-reference/emails/send-email)
    if (lower === 'resend' || lower === 'https://api.resend.com/emails') {
      if (!apiKey) return { status: 'failed', error: 'Resend API key is required' };
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
          to: [message.to],
          ...(cfg.replyTo ? { reply_to: cfg.replyTo } : {}),
          subject: message.subject,
          html: message.html,
          text: message.text
        }),
        signal: controller.signal
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) {
        return { status: 'failed', error: data.message || `Resend HTTP ${res.status}` };
      }
      return { status: 'sent', messageId: data.id };
    }

    // 2. Brevo Transactional Email API (https://developers.brevo.com/reference/sendtransacemail)
    if (lower === 'brevo' || lower === 'https://api.brevo.com/v3/smtp/email') {
      if (!apiKey) return { status: 'failed', error: 'Brevo API key is required' };
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: message.to }],
          ...(cfg.replyTo ? { replyTo: { email: cfg.replyTo } } : {}),
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text
        }),
        signal: controller.signal
      });
      const data = (await res.json().catch(() => ({}))) as { messageId?: string; message?: string };
      if (!res.ok) {
        return { status: 'failed', error: data.message || `Brevo HTTP ${res.status}` };
      }
      return { status: 'sent', messageId: data.messageId };
    }

    // 3. Generic HTTPS Mail Webhook
    if (!lower.startsWith('https://')) {
      return {
        status: 'failed',
        error:
          'Cloudflare Workers requires an HTTP mail provider: enter "resend", "brevo", or an https:// mail webhook URL.'
      };
    }

    const res = await fetch(provider, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
      },
      body: JSON.stringify({
        from: fromEmail,
        fromName,
        ...(cfg.replyTo ? { replyTo: cfg.replyTo } : {}),
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        status: 'failed',
        error: errText.slice(0, 200) || `Mail webhook HTTP ${res.status}`
      };
    }
    return { status: 'sent' };
  } catch (err) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : 'HTTP mail delivery failed'
    };
  } finally {
    clearTimeout(timer);
  }
}

export class HttpMailDriver implements MailDriver {
  readonly name = 'http';

  async send(message: MailMessage): Promise<MailSendResult> {
    const [providerOrUrl, apiKey, fromEmail, fromName, replyTo] = await Promise.all([
      getSetting('smtp.host'),
      getSetting('smtp.pass'),
      getSetting('smtp.fromEmail'),
      getSetting('smtp.fromName'),
      getResolvedContactEmail()
    ]);

    return sendViaHttpMail(
      {
        providerOrUrl,
        apiKey,
        fromEmail,
        fromName: fromName || (await getSetting('brand.name')) || 'PFS Registry',
        replyTo: replyTo || undefined
      },
      message
    );
  }
}
