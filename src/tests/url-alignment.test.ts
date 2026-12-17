import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetDbForTests } from '@/db';
import { setupTestD1Db } from './helpers/d1-test-db';
import {
  deriveAlignedWebhookUrl,
  getAdminSettingsSnapshot,
  setSettings
} from '@/services/settings';
import { buildDomainRegisteredEmail, buildTestEmail } from '@/core/drivers/mail/templates';

describe('System Public URL alignment (webhooks, email templates, admin snapshot)', () => {
  beforeEach(() => {
    setupTestD1Db();
  });

  afterEach(() => {
    resetDbForTests();
  });

  it('derives aligned webhook URL without double slashes', () => {
    expect(deriveAlignedWebhookUrl('https://portal.ns.zone.cf/')).toBe(
      'https://portal.ns.zone.cf/api/webhooks/pfs'
    );
    expect(deriveAlignedWebhookUrl('https://portal.ns.zone.cf///')).toBe(
      'https://portal.ns.zone.cf/api/webhooks/pfs'
    );
    expect(deriveAlignedWebhookUrl('')).toBe('');
  });

  it('defaults admin snapshot pfsWebhookUrl to aligned System Public URL when blank', async () => {
    await setSettings({
      'app.publicUrl': 'https://portal.ns.zone.cf',
      'pfs.webhookUrl': ''
    });

    const snap = await getAdminSettingsSnapshot();
    expect(snap.appPublicUrl).toBe('https://portal.ns.zone.cf');
    expect(snap.pfsWebhookUrl).toBe('https://portal.ns.zone.cf/api/webhooks/pfs');
  });

  it('aligns email templates (HTML header/CTA/footer and plain text) to app.publicUrl', async () => {
    await setSettings({
      'app.publicUrl': 'https://portal.ns.zone.cf',
      'brand.name': 'ZoneCF Registry',
      'brand.copyright': '© ZoneCF Registry',
      'links.homepage': ''
    });

    const regEmail = await buildDomainRegisteredEmail({
      name: 'Alice',
      fqdn: 'alice.ns.zone.cf',
      years: 2,
      expiresAt: '2028-12-17',
      nameservers: ['ns1.cloudflare.com', 'ns2.cloudflare.com']
    });

    expect(regEmail.html).toContain('href="https://portal.ns.zone.cf"');
    expect(regEmail.html).toContain('href="https://portal.ns.zone.cf/domains"');
    expect(regEmail.text).toContain('https://portal.ns.zone.cf/domains');

    const testEmail = await buildTestEmail();
    expect(testEmail.html).toContain('https://portal.ns.zone.cf');
    expect(testEmail.html).toContain('Open Control Panel');
    expect(testEmail.text).toContain('System URL: https://portal.ns.zone.cf');
  });
});
