import { getRuntimeEnv } from '@/db';
import { getPublicSiteConfig } from '@/services/settings';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailTemplateOutput {
  subject: string;
  html: string;
  text: string;
}

interface LayoutOptions {
  brandName: string;
  copyrightName: string;
  appUrl?: string;
  badge?: string;
  badgeTone?: 'neutral' | 'success' | 'warning' | 'danger';
  title: string;
  intro: string;
  details?: Array<{ label: string; value: string; mono?: boolean }>;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
  links?: { telegram?: string; forum?: string; homepage?: string };
}

function renderEmailLayout(opts: LayoutOptions): string {
  const toneStyles: Record<NonNullable<LayoutOptions['badgeTone']>, string> = {
    neutral: 'background:#f4f4f5;color:#18181b;border:1px solid #e4e4e7;',
    success: 'background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;',
    warning: 'background:#fffbeb;color:#92400e;border:1px solid #fde68a;',
    danger: 'background:#fef2f2;color:#991b1b;border:1px solid #fecaca;'
  };

  const badgeHtml = opts.badge
    ? `<div style="margin-bottom:16px;"><span style="display:inline-block;padding:4px 10px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.02em;${toneStyles[opts.badgeTone ?? 'neutral']}">${escapeHtml(opts.badge)}</span></div>`
    : '';

  const detailsHtml = opts.details?.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;border:1px solid #e4e4e7;border-radius:10px;border-collapse:separate;overflow:hidden;">
        ${opts.details
          .map(
            (row, idx) => `<tr>
              <td style="padding:10px 14px;font-size:13px;color:#71717a;background:#fafafa;width:36%;${idx > 0 ? 'border-top:1px solid #e4e4e7;' : ''}">${escapeHtml(row.label)}</td>
              <td style="padding:10px 14px;font-size:13px;color:#09090b;font-weight:500;${row.mono ? "font-family:'SFMono-Regular',Consolas,monospace;" : ''}${idx > 0 ? 'border-top:1px solid #e4e4e7;' : ''}">${escapeHtml(row.value)}</td>
            </tr>`
          )
          .join('')}
      </table>`
    : '';

  const ctaHtml =
    opts.ctaLabel && opts.ctaUrl
      ? `<div style="margin:24px 0 8px;">
          <a href="${escapeHtml(opts.ctaUrl)}" style="display:inline-block;padding:11px 20px;background:#18181b;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">${escapeHtml(opts.ctaLabel)}</a>
        </div>`
      : '';

  const footerLinks: string[] = [];
  if (opts.appUrl) {
    footerLinks.push(
      `<a href="${escapeHtml(opts.appUrl)}" style="color:#71717a;text-decoration:underline;">Portal</a>`
    );
  }
  if (opts.links?.homepage && opts.links.homepage.replace(/\/+$/, '') !== opts.appUrl) {
    footerLinks.push(
      `<a href="${escapeHtml(opts.links.homepage)}" style="color:#71717a;text-decoration:underline;">Website</a>`
    );
  }
  if (opts.links?.forum) {
    footerLinks.push(
      `<a href="${escapeHtml(opts.links.forum)}" style="color:#71717a;text-decoration:underline;">Help Forum</a>`
    );
  }
  if (opts.links?.telegram) {
    footerLinks.push(
      `<a href="${escapeHtml(opts.links.telegram)}" style="color:#71717a;text-decoration:underline;">Telegram</a>`
    );
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#18181b;">
  <div style="max-width:600px;margin:0 auto;">
    <div style="padding:0 4px 16px;font-size:15px;font-weight:700;letter-spacing:-0.01em;color:#09090b;">
      ${opts.appUrl ? `<a href="${escapeHtml(opts.appUrl)}" style="color:#09090b;text-decoration:none;">${escapeHtml(opts.brandName)}</a>` : escapeHtml(opts.brandName)}
    </div>
    <div style="background:#ffffff;border:1px solid #e4e4e7;border-radius:14px;padding:28px 24px;box-shadow:0 1px 2px rgba(0,0,0,0.03);">
      ${badgeHtml}
      <h1 style="margin:0 0 12px;font-size:20px;line-height:1.35;font-weight:700;color:#09090b;">${escapeHtml(opts.title)}</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#3f3f46;">${escapeHtml(opts.intro)}</p>
      ${detailsHtml}
      ${ctaHtml}
      ${opts.footerNote ? `<p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#71717a;">${escapeHtml(opts.footerNote)}</p>` : ''}
    </div>
    <div style="padding:18px 4px 0;font-size:12px;color:#71717a;text-align:center;">
      ${footerLinks.length ? `<div style="margin-bottom:8px;">${footerLinks.join(' &nbsp;·&nbsp; ')}</div>` : ''}
      <div>${escapeHtml(opts.copyrightName)}</div>
    </div>
  </div>
</body>
</html>`;
}

async function getBaseSiteMeta() {
  const site = await getPublicSiteConfig();
  const appUrl = (
    site.appPublicUrl ||
    getRuntimeEnv('NEXT_PUBLIC_APP_URL') ||
    site.homepageUrl ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  return {
    brandName: site.brandName,
    copyrightName: site.copyrightName,
    appUrl,
    links: {
      telegram: site.telegramUrl || undefined,
      forum: site.forumUrl || undefined,
      homepage: site.homepageUrl || appUrl || undefined
    }
  };
}

export async function buildWelcomeEmail(params: {
  name: string;
  quota: number;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = `Welcome to ${meta.brandName}`;
  const intro = `Hi ${params.name}, your account is ready. You can now search and register free domain names immediately.`;
  return {
    subject: `[${meta.brandName}] Welcome! Your free domain quota is ready`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Account Ready',
      badgeTone: 'success',
      title,
      intro,
      details: [{ label: 'Initial Domain Quota', value: `${params.quota} domains` }],
      ctaLabel: 'Search Free Domains',
      ctaUrl: meta.appUrl || undefined
    }),
    text: `${title}\n\n${intro}\nInitial Domain Quota: ${params.quota}\n${meta.appUrl}`
  };
}

export async function buildDomainRegisteredEmail(params: {
  name: string;
  fqdn: string;
  years: number;
  expiresAt: string;
  nameservers: string[];
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = `Domain Registered: ${params.fqdn}`;
  const intro = `Hi ${params.name}, your domain name has been registered and delegation is being synced.`;
  return {
    subject: `[${meta.brandName}] Domain registered: ${params.fqdn}`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Registered',
      badgeTone: 'success',
      title,
      intro,
      details: [
        { label: 'Domain', value: params.fqdn, mono: true },
        { label: 'Term', value: `${params.years} year(s)` },
        { label: 'Expires At', value: params.expiresAt },
        { label: 'Nameservers', value: params.nameservers.join(', '), mono: true }
      ],
      ctaLabel: 'Manage My Domains',
      ctaUrl: meta.appUrl ? `${meta.appUrl}/domains` : undefined,
      footerNote:
        'Please remember to verify your WHOIS holder email if you received a verification link from PFS.'
    }),
    text: `${title}\n\n${intro}\nDomain: ${params.fqdn}\nExpires: ${params.expiresAt}\nNS: ${params.nameservers.join(', ')}${meta.appUrl ? `\nManage: ${meta.appUrl}/domains` : ''}`
  };
}

export async function buildDomainRenewedEmail(params: {
  name: string;
  fqdn: string;
  months: number;
  newExpiresAt: string;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = `Domain Renewed: ${params.fqdn}`;
  const intro = `Hi ${params.name}, your domain has been extended by ${params.months} months.`;
  return {
    subject: `[${meta.brandName}] Domain renewed: ${params.fqdn}`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Renewed',
      badgeTone: 'success',
      title,
      intro,
      details: [
        { label: 'Domain', value: params.fqdn, mono: true },
        { label: 'Extension', value: `+${params.months} months` },
        { label: 'New Expiration', value: params.newExpiresAt }
      ],
      ctaLabel: 'View Domain',
      ctaUrl: meta.appUrl ? `${meta.appUrl}/domains` : undefined
    }),
    text: `${title}\n\n${intro}\nNew Expiration: ${params.newExpiresAt}${meta.appUrl ? `\nManage: ${meta.appUrl}/domains` : ''}`
  };
}

export async function buildDomainUpdatedEmail(params: {
  name: string;
  fqdn: string;
  changeType: 'nameservers' | 'whois';
  summary: string;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const label =
    params.changeType === 'nameservers' ? 'Nameservers Updated' : 'WHOIS Holder Updated';
  const title = `${label}: ${params.fqdn}`;
  const intro = `Hi ${params.name}, your domain configuration has been updated.`;
  return {
    subject: `[${meta.brandName}] ${label}: ${params.fqdn}`,
    html: renderEmailLayout({
      ...meta,
      badge: label,
      badgeTone: 'neutral',
      title,
      intro,
      details: [
        { label: 'Domain', value: params.fqdn, mono: true },
        { label: 'Details', value: params.summary, mono: params.changeType === 'nameservers' }
      ],
      ctaLabel: 'Open Control Panel',
      ctaUrl: meta.appUrl ? `${meta.appUrl}/domains` : undefined
    }),
    text: `${title}\n\n${intro}\n${params.summary}${meta.appUrl ? `\nControl Panel: ${meta.appUrl}/domains` : ''}`
  };
}

export async function buildEmailVerificationEmail(params: {
  name: string;
  code: string;
  providerName?: string | null;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const intro = `Hi ${params.name}, use the verification code below to complete your sign-in via ${
    params.providerName || 'OAuth'
  }. The code expires in 10 minutes.`;
  return {
    subject: `[${meta.brandName}] Your email verification code: ${params.code}`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Verify Email',
      badgeTone: 'warning',
      title: 'Complete your sign-in',
      intro,
      details: [{ label: 'Verification Code', value: params.code, mono: true }],
      footerNote: 'If you did not request this code, you can safely ignore this email.'
    }),
    text: `${intro}\nVerification Code: ${params.code}`
  };
}

export async function buildReferralRewardEmail(params: {
  name: string;
  rewardQuota: number;
  newTotalQuota: number;
  role: 'inviter' | 'invitee';
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = `You earned +${params.rewardQuota} domain quota!`;
  const intro =
    params.role === 'inviter'
      ? `Hi ${params.name}, someone just signed up using your invite link! Both of you have received bonus domain registration quota.`
      : `Hi ${params.name}, welcome via an invite link! You have received bonus domain registration quota.`;
  return {
    subject: `[${meta.brandName}] Invite reward: +${params.rewardQuota} domain quota`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Referral Reward',
      badgeTone: 'success',
      title,
      intro,
      details: [
        { label: 'Bonus Added', value: `+${params.rewardQuota} domain(s)` },
        { label: 'Total Quota', value: `${params.newTotalQuota} domain(s)` }
      ],
      ctaLabel: 'Register a Domain',
      ctaUrl: meta.appUrl || undefined
    }),
    text: `${title}\n\n${intro}\nTotal Quota: ${params.newTotalQuota}${meta.appUrl ? `\n${meta.appUrl}` : ''}`
  };
}

export async function buildDomainSuspendedEmail(params: {
  name: string;
  fqdn: string;
  reason?: string;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = `Domain Suspended: ${params.fqdn}`;
  const intro = `Hi ${params.name}, your domain has been suspended by an administrator.`;
  return {
    subject: `[${meta.brandName}] Domain suspended: ${params.fqdn}`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Suspended',
      badgeTone: 'danger',
      title,
      intro,
      details: [
        { label: 'Domain', value: params.fqdn, mono: true },
        { label: 'Reason', value: params.reason || 'Policy enforcement / administrative action' }
      ],
      footerNote:
        'If you believe this was in error, please contact support via our forum or Telegram group.'
    }),
    text: `${title}\n\n${intro}\nReason: ${params.reason || 'Administrative action'}`
  };
}

export async function buildAccountBannedEmail(params: {
  name: string;
  reason?: string;
  suspendedDomainsCount: number;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = 'Account Suspended';
  const intro = `Hi ${params.name}, your account on ${meta.brandName} has been suspended. Sign-in access has been revoked and associated active domains have been paused.`;
  return {
    subject: `[${meta.brandName}] Account suspended`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Account Banned',
      badgeTone: 'danger',
      title,
      intro,
      details: [
        { label: 'Reason', value: params.reason || 'Violation of terms of service' },
        { label: 'Affected Domains', value: `${params.suspendedDomainsCount} domain(s) suspended` }
      ]
    }),
    text: `${title}\n\n${intro}\nReason: ${params.reason || 'Violation of terms of service'}\nAffected Domains: ${params.suspendedDomainsCount}`
  };
}

export async function buildDomainActivatedEmail(params: {
  name: string;
  fqdn: string;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = `Domain Reactivated: ${params.fqdn}`;
  const intro = `Hi ${params.name}, your domain has been reactivated and DNS delegation is being restored.`;
  return {
    subject: `[${meta.brandName}] Domain reactivated: ${params.fqdn}`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Active',
      badgeTone: 'success',
      title,
      intro,
      details: [{ label: 'Domain', value: params.fqdn, mono: true }],
      ctaLabel: 'Manage My Domains',
      ctaUrl: meta.appUrl ? `${meta.appUrl}/domains` : undefined
    }),
    text: `${title}\n\n${intro}${meta.appUrl ? `\nManage: ${meta.appUrl}/domains` : ''}`
  };
}

export async function buildDomainExpiredEmail(params: {
  name: string;
  fqdn: string;
  expiresAt?: string;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = `Domain Expired: ${params.fqdn}`;
  const intro = `Hi ${params.name}, your domain has expired and DNS delegation has been paused. Please renew it during the grace period to restore service.`;
  return {
    subject: `[${meta.brandName}] Action required: ${params.fqdn} has expired`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Expired',
      badgeTone: 'warning',
      title,
      intro,
      details: [
        { label: 'Domain', value: params.fqdn, mono: true },
        ...(params.expiresAt ? [{ label: 'Expired At', value: params.expiresAt }] : [])
      ],
      ctaLabel: 'Renew Now (+12 Months)',
      ctaUrl: meta.appUrl ? `${meta.appUrl}/domains` : undefined
    }),
    text: `${title}\n\n${intro}${meta.appUrl ? `\nRenew: ${meta.appUrl}/domains` : ''}`
  };
}

export async function buildDomainReleasedEmail(params: {
  name: string;
  fqdn: string;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = `Domain Released: ${params.fqdn}`;
  const intro = `Hi ${params.name}, this domain has been released from your account and your registration quota has been freed.`;
  return {
    subject: `[${meta.brandName}] Domain released: ${params.fqdn}`,
    html: renderEmailLayout({
      ...meta,
      badge: 'Released',
      badgeTone: 'neutral',
      title,
      intro,
      details: [{ label: 'Domain', value: params.fqdn, mono: true }],
      ctaLabel: 'Search New Domains',
      ctaUrl: meta.appUrl || undefined
    }),
    text: `${title}\n\n${intro}${meta.appUrl ? `\n${meta.appUrl}` : ''}`
  };
}

export async function buildDomainExpiringReminderEmail(params: {
  name: string;
  fqdn: string;
  daysRemaining: number;
  expiresAt: string;
}): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = `Domain Expiring Soon (${params.daysRemaining}d): ${params.fqdn}`;
  const intro = `Hi ${params.name}, your domain will expire in ${params.daysRemaining} day(s). You can renew it for free (+12 months) right now from your control panel.`;
  return {
    subject: `[${meta.brandName}] Renewal reminder: ${params.fqdn} expires in ${params.daysRemaining} day(s)`,
    html: renderEmailLayout({
      ...meta,
      badge: `Expires in ${params.daysRemaining}d`,
      badgeTone: 'warning',
      title,
      intro,
      details: [
        { label: 'Domain', value: params.fqdn, mono: true },
        { label: 'Expires At', value: params.expiresAt }
      ],
      ctaLabel: 'Renew +12 Months',
      ctaUrl: meta.appUrl ? `${meta.appUrl}/domains` : undefined
    }),
    text: `${title}\n\n${intro}\nExpires At: ${params.expiresAt}${meta.appUrl ? `\nRenew: ${meta.appUrl}/domains` : ''}`
  };
}

export async function buildTestEmail(): Promise<EmailTemplateOutput> {
  const meta = await getBaseSiteMeta();
  const title = 'SMTP Configuration Verified';
  const intro = `This is a test email sent from ${meta.brandName}. Your SMTP settings are working reliably.`;
  return {
    subject: `[${meta.brandName}] SMTP Test Email`,
    html: renderEmailLayout({
      ...meta,
      badge: 'SMTP Test',
      badgeTone: 'success',
      title,
      intro,
      details: [
        ...(meta.appUrl ? [{ label: 'System URL', value: meta.appUrl, mono: true }] : []),
        { label: 'Timestamp (UTC)', value: new Date().toISOString(), mono: true }
      ],
      ctaLabel: meta.appUrl ? 'Open Control Panel' : undefined,
      ctaUrl: meta.appUrl || undefined
    }),
    text: `${title}\n\n${intro}${meta.appUrl ? `\nSystem URL: ${meta.appUrl}` : ''}\nTimestamp: ${new Date().toISOString()}`
  };
}
