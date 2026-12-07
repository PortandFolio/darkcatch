import { LANG_META, type Lang, type T } from '../i18n';

function toDate(iso: string): Date {
  return new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
}

/** "12 March 2026" / "12 mars 2026" (UTC, so a fact has the same date everywhere). */
export function formatDate(iso: string | null | undefined, lang: Lang, month: 'long' | 'short' = 'long'): string {
  if (!iso) return '';
  const d = toDate(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(LANG_META[lang].intl, { day: 'numeric', month, year: 'numeric', timeZone: 'UTC' }).format(d);
}

/** "2026-03-12 14:05 UTC", language neutral, for expert mode and exports. */
export function formatUtc(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = toDate(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function formatNumber(n: number, lang: Lang, maxFractionDigits = 0, minFractionDigits = 0): string {
  return new Intl.NumberFormat(LANG_META[lang].intl, {
    maximumFractionDigits: maxFractionDigits,
    minimumFractionDigits: minFractionDigits,
  }).format(n);
}

/** "38 h" (one decimal under 10 h). */
export function formatHours(hours: number, t: T, lang: Lang): string {
  return t('duration.hours', { n: formatNumber(hours, lang, hours < 10 ? 1 : 0) });
}

/** What a number of hours means in everyday words: "more than a day and a half". */
export function durationMeaning(hours: number, t: T): string {
  const h = Math.max(0, hours);
  if (h < 12) return t('duration.lessThanHalfDay');
  if (h < 24) return t('duration.lessThanOneDay');

  const days = h / 24;
  if (days < 14) {
    const halves = Math.floor(days * 2) / 2;
    const exact = Math.abs(days - halves) < 1e-9;
    const whole = Math.floor(halves);
    const half = halves - whole === 0.5;
    if (whole === 1) {
      if (half) return t(exact ? 'duration.oneAndHalfDays' : 'duration.moreThanOneAndHalfDays');
      return t(exact ? 'duration.oneDay' : 'duration.moreThanOneDay');
    }
    const key = half ? (exact ? 'nAndHalfDays' : 'moreThanNAndHalfDays') : exact ? 'nDays' : 'moreThanNDays';
    return t(`duration.${key}`, { n: whole });
  }
  if (days < 60) {
    const weeks = Math.floor(days / 7);
    const exact = Math.abs(days - weeks * 7) < 1e-9;
    return t(exact ? 'duration.nWeeks' : 'duration.moreThanNWeeks', { n: weeks });
  }
  return t('duration.moreThanNMonths', { n: Math.floor(days / 30) });
}

/** "38 h (more than a day and a half)" */
export function durationWithMeaning(hours: number, t: T, lang: Lang): string {
  return t('duration.withMeaning', { hours: formatHours(hours, t, lang), meaning: durationMeaning(hours, t) });
}

/** "12.3456° S, 45.6789° W" */
export function formatCoords(lat: number | null, lon: number | null): string {
  if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) return '';
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lon).toFixed(4)}° ${ew}`;
}
