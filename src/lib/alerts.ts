import type { Lang, T } from '../i18n';
import { durationWithMeaning } from './format';
import type { AlertType, VesselEvent } from './types';

/** Facts shown for context only: never counted as alerts. */
export const CONTEXT_TYPES: readonly AlertType[] = ['port_visit'];
export const isAlert = (type: AlertType): boolean => !CONTEXT_TYPES.includes(type);

const SPOOFING_REASONS = ['shared_mmsi', 'invalid_mmsi', 'impossible_track'];

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** "on the high seas", "in a marine protected area (Name)" ... */
export function zonePhrase(e: Pick<VesselEvent, 'zone' | 'zone_name'>, t: T): string {
  const name = e.zone_name ?? undefined;
  switch (e.zone) {
    case 'high_seas':
      return t('zones.phrase.high_seas');
    case 'eez':
      return name ? t('zones.phrase.eez_named', { name }) : t('zones.phrase.eez');
    case 'mpa':
      return name ? t('zones.phrase.mpa_named', { name }) : t('zones.phrase.mpa');
    case 'port':
      return name ? t('zones.phrase.port_named', { name }) : t('zones.phrase.port');
    default:
      return '';
  }
}

function tidy(s: string): string {
  // Only spaces before "." and "," are removed: French keeps its space before ":".
  return s.replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1').trim();
}

export interface SentenceContext {
  t: T;
  lang: Lang;
  otherVesselName?: string | null;
}

/** One plain sentence per fact, for the simple view. */
export function factSentence(e: VesselEvent, { t, lang, otherVesselName }: SentenceContext): string {
  const d = e.details ?? {};
  const reason = str(d.reason);
  const hours = e.duration_h === null ? null : Number(e.duration_h);
  return tidy(
    t(`alerts.${e.type}.sentence`, {
      duration: hours !== null && Number.isFinite(hours) ? durationWithMeaning(hours, t, lang) : '',
      where: zonePhrase(e, t),
      other: otherVesselName ?? t('facts.anotherVessel'),
      org: str(d.organization) ?? t('facts.anOrganisation'),
      port: str(d.port_name) ?? e.zone_name ?? '',
      changes: num(d.changes) ?? '',
      years: num(d.years) ?? '',
      reason: t(`alerts.ais_spoofing.reasons.${reason && SPOOFING_REASONS.includes(reason) ? reason : 'unknown'}`),
    }),
  );
}
