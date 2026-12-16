import { describe, expect, it } from 'vitest';
import {
  detectLocaleFromAcceptLanguage,
  getDictionary,
  resolveLocale,
  SUPPORTED_LOCALES
} from '@/core/i18n';
import {
  domainLabelSchema,
  isDomainRenewable,
  nameserversSchema,
  whoisContactFieldsSchema
} from '@/core/validation/domain';

describe('Multi-language detection (zh-CN, ko, ja, en, ru)', () => {
  it('detects all 5 supported languages from Accept-Language headers', () => {
    expect(detectLocaleFromAcceptLanguage('zh-CN,zh;q=0.9,en;q=0.8')).toBe('zh-CN');
    expect(detectLocaleFromAcceptLanguage('ko-KR,ko;q=0.9')).toBe('ko');
    expect(detectLocaleFromAcceptLanguage('ja-JP,ja;q=0.9')).toBe('ja');
    expect(detectLocaleFromAcceptLanguage('ru-RU,ru;q=0.9,en;q=0.5')).toBe('ru');
    expect(detectLocaleFromAcceptLanguage('fr-FR,de;q=0.8,en-US;q=0.7')).toBe('en');
  });

  it('prioritizes explicit cookie locale over Accept-Language', () => {
    expect(
      resolveLocale({ cookieLocale: 'ja', acceptLanguage: 'zh-CN,zh;q=0.9' })
    ).toBe('ja');
    expect(
      resolveLocale({ cookieLocale: 'invalid', acceptLanguage: 'ko-KR' })
    ).toBe('ko');
  });

  it('provides complete heroTitle for every supported locale', () => {
    for (const loc of SUPPORTED_LOCALES) {
      expect(getDictionary(loc).home.heroTitle).toBe('Free Domain Name For Everyone');
    }
  });
});

describe('Domain, NS, WHOIS & Renewal validation', () => {
  it('validates domain labels strictly', () => {
    expect(domainLabelSchema.safeParse('my-site-01').success).toBe(true);
    expect(domainLabelSchema.safeParse('-bad').success).toBe(false);
    expect(domainLabelSchema.safeParse('bad-').success).toBe(false);
    expect(domainLabelSchema.safeParse('bad.dot').success).toBe(false);
  });

  it('enforces 2 to 4 unique valid nameserver hostnames', () => {
    expect(nameserversSchema.safeParse(['a.ns.fs5.net', 'b.ns.fs5.net']).success).toBe(true);
    expect(nameserversSchema.safeParse(['a.ns.fs5.net']).success).toBe(false);
    expect(nameserversSchema.safeParse(['a.ns.fs5.net', 'a.ns.fs5.net']).success).toBe(false);
    expect(
      nameserversSchema.safeParse([
        'ns1.he.net',
        'ns2.he.net',
        'ns3.he.net',
        'ns4.he.net',
        'ns5.he.net'
      ]).success
    ).toBe(false);
  });

  it('validates WHOIS contact ISO country and E.164 phone format', () => {
    const valid = whoisContactFieldsSchema.safeParse({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      country: 'gb',
      province: 'London',
      city: 'London',
      phone: '+442071234567'
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.country).toBe('GB');
    }

    const badPhone = whoisContactFieldsSchema.safeParse({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      country: 'GB',
      province: 'London',
      city: 'London',
      phone: '12345'
    });
    expect(badPhone.success).toBe(false);
  });

  it('allows renewal ONLY when remaining validity is strictly < 12 months', () => {
    const now = new Date('2026-06-01T00:00:00.000Z');
    const in11Months = new Date('2027-05-01T00:00:00.000Z');
    const in13Months = new Date('2027-07-01T00:00:00.000Z');
    expect(isDomainRenewable(in11Months, now)).toBe(true);
    expect(isDomainRenewable(in13Months, now)).toBe(false);
  });
});
