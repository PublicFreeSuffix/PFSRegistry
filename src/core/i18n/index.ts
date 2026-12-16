import { en, type Dictionary } from './dictionaries/en';
import { zhCN } from './dictionaries/zh-CN';
import { ja } from './dictionaries/ja';
import { ko } from './dictionaries/ko';
import { ru } from './dictionaries/ru';
import { DEFAULT_LOCALE, type Locale } from './types';

export * from './types';
export * from './detect';

const DICTIONARIES: Record<Locale, Dictionary> = {
  en,
  'zh-CN': zhCN,
  ja,
  ko,
  ru
};

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale] ?? DICTIONARIES[DEFAULT_LOCALE];
}

export function formatMessage(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] !== undefined ? String(params[key]) : `{${key}}`
  );
}
