import { describe, expect, it } from 'vitest';
import { translator } from '../i18n';
import { factSentence } from './alerts';
import { licenceFor, toCsv } from './csv';
import { durationMeaning, durationWithMeaning, formatCoords, formatDate, formatUtc } from './format';
import type { VesselEvent } from './types';

const en = translator('en');
const fr = translator('fr');

describe('durationMeaning', () => {
  it.each([
    [10, "moins d’une demi-journée", 'less than half a day'],
    [20, "moins d’une journée", 'less than a day'],
    [24, 'une journée', 'one day'],
    [30, "plus d’une journée", 'more than a day'],
    [36, 'une journée et demie', 'a day and a half'],
    [38, "plus d’une journée et demie", 'more than a day and a half'],
    [48, '2 jours', '2 days'],
    [50, 'plus de 2 jours', 'more than 2 days'],
    [60, '2 jours et demi', '2 and a half days'],
    [400, 'plus de 2 semaines', 'more than 2 weeks'],
    [24 * 21, '3 semaines', '3 weeks'],
    [24 * 95, 'plus de 3 mois', 'more than 3 months'],
  ])('%s h', (hours, expectedFr, expectedEn) => {
    expect(durationMeaning(hours, fr)).toBe(expectedFr);
    expect(durationMeaning(hours, en)).toBe(expectedEn);
  });

  it('combines the number and its meaning', () => {
    expect(durationWithMeaning(38, fr, 'fr')).toBe("38 h (soit plus d’une journée et demie)");
    expect(durationWithMeaning(6.5, en, 'en')).toBe('6.5 h (less than half a day)');
  });
});

describe('dates and coordinates', () => {
  it('formats dates in UTC for each language', () => {
    expect(formatDate('2026-03-12T23:30:00Z', 'fr')).toBe('12 mars 2026');
    expect(formatDate('2026-03-12', 'en')).toBe('12 March 2026');
    expect(formatDate(null, 'en')).toBe('');
  });

  it('formats UTC timestamps for expert mode', () => {
    expect(formatUtc('2026-03-12T14:05:59Z')).toBe('2026-03-12 14:05 UTC');
  });

  it('formats coordinates with hemispheres', () => {
    expect(formatCoords(-12.34567, -45.6)).toBe('12.3457° S, 45.6000° W');
    expect(formatCoords(null, 3)).toBe('');
  });
});

describe('factSentence', () => {
  const base: VesselEvent = {
    id: 1,
    gfw_event_id: null,
    vessel_id: 'v',
    type: 'ais_gap',
    start_at: '2026-03-12T00:00:00Z',
    end_at: null,
    duration_h: 38,
    lat: null,
    lon: null,
    zone: 'mpa',
    zone_name: null,
    flag_code: null,
    other_vessel_id: null,
    confidence: null,
    details: null,
    source: 'test',
    source_url: null,
    retrieved_at: '2026-03-13T00:00:00Z',
  };

  it('describes an AIS gap in plain words', () => {
    expect(factSentence(base, { t: fr, lang: 'fr' })).toBe(
      "Balise coupée pendant 38 h (soit plus d’une journée et demie) dans une aire marine protégée.",
    );
    expect(factSentence(base, { t: en, lang: 'en' })).toBe(
      'Beacon off for 38 h (more than a day and a half) in a marine protected area.',
    );
  });

  it('names the other vessel of an encounter, or says "another vessel"', () => {
    const e: VesselEvent = { ...base, type: 'encounter', duration_h: 4, zone: 'high_seas' };
    expect(factSentence(e, { t: en, lang: 'en', otherVesselName: 'DEMO TERN' })).toBe(
      'Encounter at sea with DEMO TERN for 4 h (less than half a day) on the high seas.',
    );
    expect(factSentence(e, { t: en, lang: 'en' })).toContain('with another vessel');
  });

  it('never leaves a space before a period when the area is unknown', () => {
    const e: VesselEvent = { ...base, type: 'sar_no_ais', duration_h: null, zone: null };
    expect(factSentence(e, { t: en, lang: 'en' })).toBe('Seen by satellite radar with no matching beacon.');
  });

  it('explains an inconsistent identity and keeps the French space before the colon', () => {
    const e: VesselEvent = { ...base, type: 'ais_spoofing', details: { reason: 'shared_mmsi' } };
    expect(factSentence(e, { t: fr, lang: 'fr' })).toBe(
      'Identité AIS incohérente : le même numéro MMSI est utilisé par un autre navire.',
    );
  });
});

describe('toCsv', () => {
  it('escapes quotes, commas and line breaks', () => {
    expect(toCsv([['a', 'b,c', 'say "hi"', null, 2, 'x\ny']])).toBe('﻿a,"b,c","say ""hi""",,2,"x\ny"\r\n');
  });
});

describe('licenceFor', () => {
  it('attributes Global Fishing Watch and OpenCorporates data', () => {
    expect(licenceFor('Global Fishing Watch API v3')).toBe('CC BY-NC 4.0, Global Fishing Watch');
    expect(licenceFor('OpenCorporates')).toBe('Open Database License (ODbL), from OpenCorporates');
    expect(licenceFor('Paris MoU')).toBe('');
    expect(licenceFor(null)).toBe('');
  });
});
