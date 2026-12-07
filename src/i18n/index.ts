import en from './en.json';
import fr from './fr.json';

// Interface languages. Data (vessel and company names) is never translated.
export const LANGS = ['en', 'fr'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = 'en';

export const LANG_META: Record<Lang, { htmlLang: string; dir: 'ltr' | 'rtl'; intl: string }> = {
  en: { htmlLang: 'en', dir: 'ltr', intl: 'en-GB' },
  fr: { htmlLang: 'fr', dir: 'ltr', intl: 'fr-FR' },
  // Arabic (phase 2 of the UN languages) will use dir: 'rtl'.
};

type Dict = Record<string, unknown>;
export const DICTS: Record<Lang, Dict> = { en, fr };

export type Params = Record<string, string | number>;
export type T = (key: string, params?: Params) => string;

function lookup(dict: Dict, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Dict)[part] : undefined), dict);
}

export function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Returns t(key, params). Falls back to English; a key missing everywhere fails the build. */
export function translator(lang: Lang): T {
  return (key, params) => {
    const value = lookup(DICTS[lang], key) ?? lookup(DICTS[DEFAULT_LANG], key);
    if (typeof value !== 'string') throw new Error(`Missing translation: ${key}`);
    return interpolate(value, params);
  };
}

export function translateList(lang: Lang, key: string): string[] {
  const value = lookup(DICTS[lang], key) ?? lookup(DICTS[DEFAULT_LANG], key);
  if (!Array.isArray(value)) throw new Error(`Missing translation list: ${key}`);
  return value as string[];
}

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

/** getStaticPaths helper for pages under src/pages/[lang]/ */
export function langPaths() {
  return LANGS.map((lang) => ({ params: { lang } }));
}

export function localUrl(lang: Lang, path = '/'): string {
  return `/${lang}${path.startsWith('/') ? path : `/${path}`}`;
}
