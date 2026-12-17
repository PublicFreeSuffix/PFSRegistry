import { describe, expect, it } from 'vitest';
import { getLegalDocument, getLegalNavLinks, type LegalDocSlug } from '@/core/legal/documents';
import type { PublicSiteConfig } from '@/services/settings';

const SAMPLE_SITE: PublicSiteConfig = {
  setupCompleted: true,
  brandName: 'Acme FreeNIC',
  copyrightName: '© 2026 Acme FreeNIC',
  contactEmail: 'legal@acme-nic.org',
  initialUserQuota: 2,
  inviteEnabled: true,
  inviteOnlyMode: false,
  inviteRewardQuota: 1,
  telegramUrl: '',
  forumUrl: '',
  homepageUrl: 'https://acme-nic.org/',
  oauthProviders: { github: true, google: true }
};

describe('Legal & Compliance documents auto-substitution', () => {
  const slugs: LegalDocSlug[] = ['terms', 'privacy', 'domain-registration', 'aup'];

  it('substitutes brandName, siteUrl, and contactEmail with zero leftover template placeholders across all 4 docs in zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(getLegalNavLinks(locale)).toHaveLength(4);
      for (const slug of slugs) {
        const doc = getLegalDocument(slug, locale, SAMPLE_SITE);
        const fullText = [
          doc.title,
          doc.subtitle,
          ...doc.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.bullets ?? [])])
        ].join('\n');

        expect(fullText).toContain('Acme FreeNIC');
        expect(fullText).toContain('https://acme-nic.org');
        expect(fullText).toContain('legal@acme-nic.org');
        expect(fullText).not.toMatch(/\{\{[^}]+\}\}/);
      }
    }
  });

  it('derives a sensible fallback contactEmail from siteUrl when contactEmail is empty', () => {
    const doc = getLegalDocument('privacy', 'en', {
      ...SAMPLE_SITE,
      contactEmail: ''
    });
    expect(doc.variables.contactEmail).toBe('legal@acme-nic.org');
  });
});
