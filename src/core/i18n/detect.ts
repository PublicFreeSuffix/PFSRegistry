import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from './types';

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  if (!value) return false;
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/**
 * Resolves a raw language tag (e.g. "zh-Hans-CN", "ko-KR", "ja", "ru-RU") to a supported Locale.
 */
export function matchLocaleTag(tag: string): Locale | null {
  const lower = tag.trim().toLowerCase();
  if (!lower) return null;
  if (lower.startsWith('zh')) return 'zh-CN';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('ko')) return 'ko';
  if (lower.startsWith('ru')) return 'ru';
  if (lower.startsWith('en')) return 'en';
  return null;
}

/**
 * Parses an HTTP Accept-Language header and picks the highest-priority supported locale.
 */
export function detectLocaleFromAcceptLanguage(
  acceptLanguage: string | null | undefined
): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;

  const candidates = acceptLanguage
    .split(',')
    .map((part) => {
      const [lang, ...params] = part.trim().split(';');
      let q = 1;
      for (const p of params) {
        const m = p.trim().match(/^q=([0-9.]+)$/);
        if (m) {
          const parsed = Number(m[1]);
          if (Number.isFinite(parsed)) q = parsed;
        }
      }
      return { lang: lang?.trim() ?? '', q };
    })
    .filter((item) => item.lang.length > 0 && item.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const item of candidates) {
    const matched = matchLocaleTag(item.lang);
    if (matched) return matched;
  }

  return DEFAULT_LOCALE;
}

export function resolveLocale(options: {
  cookieLocale?: string | null;
  acceptLanguage?: string | null;
}): Locale {
  if (isSupportedLocale(options.cookieLocale)) {
    return options.cookieLocale;
  }
  return detectLocaleFromAcceptLanguage(options.acceptLanguage);
}
