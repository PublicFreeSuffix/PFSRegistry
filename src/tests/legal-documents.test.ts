import { describe, expect, it } from 'vitest';
import { getLegalDocument, getLegalNavLinks, type LegalDocSlug } from '@/core/legal/documents';
import type { PublicSiteConfig } from '@/services/settings';

const SAMPLE_SITE: PublicSiteConfig = {
  setupCompleted: true,
  appPublicUrl: '',
  brandName: 'Acme FreeNIC',
  copyrightName: '© 2026 Acme FreeNIC',
  contactEmail: 'legal@acme-nic.org',
  uiTheme: 'vercel',
  gaId: '',
  initialUserQuota: 2,
  inviteEnabled: true,
  inviteOnlyMode: false,
  inviteRewardQuota: 1,
  telegramUrl: '',
  forumUrl: '',
  homepageUrl: 'https://acme-nic.org/',
  oauthProviders: { github: true, google: true },
  requireGithubVerify: false,
  githubMinAgeMonths: 0
};

describe('Legal & Compliance documents auto-substitution (all 8 BigLaw docs)', () => {
  const slugs: LegalDocSlug[] = [
    'terms',
    'privacy',
    'domain-registration',
    'aup',
    'cookies',
    'whois-policy',
    'dispute-policy',
    'disclaimer'
  ];

  it('substitutes brandName, siteUrl, and contactEmail with zero leftover placeholders across all 8 docs in zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(getLegalNavLinks(locale)).toHaveLength(8);
      for (const slug of slugs) {
        const doc = getLegalDocument(slug, locale, SAMPLE_SITE);
        expect(doc.docCode).toMatch(/^DOC-[A-Z]{3}-0[1-8]$/);
        expect(doc.version).toBeTruthy();

        const fullText = [
          doc.title,
          doc.subtitle,
          ...doc.sections.flatMap((s) => [
            s.heading,
            ...s.paragraphs,
            ...(s.bullets ?? []),
            ...(s.table ? [...s.table.headers, ...s.table.rows.flat()] : [])
          ])
        ].join('\n');

        expect(fullText).toContain('Acme FreeNIC');
        expect(fullText).toContain('https://acme-nic.org');
        expect(fullText).toContain('legal@acme-nic.org');
        expect(fullText).not.toMatch(/\{\{[^}]+\}\}/);
      }
    }
  });

  it('includes structured GDPR cookie inventory table in Cookie Policy', () => {
    const zhCookies = getLegalDocument('cookies', 'zh-CN', SAMPLE_SITE);
    const inv = zhCookies.sections.find((s) => s.id === 'inventory');
    expect(inv?.table?.rows.length).toBeGreaterThanOrEqual(8);
    expect(inv?.table?.rows.some((r) => r[0] === 'pfs_session')).toBe(true);
    expect(inv?.table?.rows.some((r) => r[0] === 'pfs_cookie_consent')).toBe(true);
  });

  it('derives a sensible fallback contactEmail from siteUrl when contactEmail is empty', () => {
    const doc = getLegalDocument('privacy', 'en', {
      ...SAMPLE_SITE,
      contactEmail: ''
    });
    expect(doc.variables.contactEmail).toBe('legal@acme-nic.org');
  });
});
