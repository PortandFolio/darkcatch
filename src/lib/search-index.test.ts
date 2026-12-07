import { describe, expect, it } from 'vitest';
import {
  EMPTY_FILTERS,
  filterIndex,
  latestIndexAlert,
  matchedCompany,
  normalize,
  periodRange,
  readFilters,
  type IndexEntry,
} from './search-index';

const NOW = new Date('2026-12-07T00:00:00Z');

const entries: IndexEntry[] = [
  {
    id: 'a',
    n: 'DEMO ALBATROSS',
    imo: '9000001',
    mmsi: '555000001',
    f: 'XAA',
    c: ['Demo Seafood Holdings Ltd'],
    r: 'high',
    ev: [
      ['port_visit', '2026-11-20T00:00:00Z', 'port'],
      ['ais_gap', '2026-06-01T00:00:00Z', 'high_seas'],
      ['encounter', '2024-03-01T00:00:00Z', 'eez'],
    ],
    demo: true,
  },
  {
    id: 'b',
    n: 'DEMO BORÉAS',
    imo: null,
    mmsi: '555000002',
    f: 'XAB',
    c: [],
    r: 'low',
    ev: [['port_visit', '2025-02-01T00:00:00Z', 'port']],
    demo: true,
  },
];

const ids = (f: Partial<typeof EMPTY_FILTERS>) => filterIndex(entries, { ...EMPTY_FILTERS, ...f }, NOW).map((e) => e.id);

describe('filterIndex', () => {
  it('keeps everything without filters', () => {
    expect(ids({})).toEqual(['a', 'b']);
  });

  it('matches names without accents and case', () => {
    expect(ids({ q: 'boreas' })).toEqual(['b']);
    expect(ids({ q: 'Albatross' })).toEqual(['a']);
  });

  it('matches IMO and MMSI prefixes, with or without the prefix word', () => {
    expect(ids({ q: '9000001' })).toEqual(['a']);
    expect(ids({ q: 'IMO 9000001' })).toEqual(['a']);
    expect(ids({ q: '555000002' })).toEqual(['b']);
  });

  it('matches documented company names', () => {
    expect(ids({ q: 'seafood' })).toEqual(['a']);
  });

  it('filters by current flag', () => {
    expect(ids({ flag: 'XAB' })).toEqual(['b']);
  });

  it('requires type, zone and period to hold for the same fact', () => {
    expect(ids({ type: 'ais_gap', zone: 'high_seas' })).toEqual(['a']);
    expect(ids({ type: 'ais_gap', zone: 'eez' })).toEqual([]);
    expect(ids({ type: 'encounter', period: 'last12m' })).toEqual([]);
    expect(ids({ type: 'encounter', period: '2024' })).toEqual(['a']);
    expect(ids({ period: '2025' })).toEqual(['b']);
  });
});

describe('helpers', () => {
  it('periodRange covers a calendar year or the last 12 months', () => {
    expect(periodRange('2026', NOW)).toEqual(['2026-01-01', '2027-01-01']);
    expect(periodRange('last12m', NOW)?.[0]).toBe('2025-12-07T00:00:00.000Z');
    expect(periodRange('', NOW)).toBeNull();
  });

  it('latest alert skips port visits, which are context only', () => {
    expect(latestIndexAlert(entries[0])?.[0]).toBe('ais_gap');
    expect(latestIndexAlert(entries[1])).toBeUndefined();
  });

  it('reports the company that matched, only when the name did not', () => {
    expect(matchedCompany(entries[0], 'seafood')).toBe('Demo Seafood Holdings Ltd');
    expect(matchedCompany(entries[0], 'albatross')).toBeUndefined();
  });

  it('normalize and readFilters', () => {
    expect(normalize('  Pêche   Côtière ')).toBe('peche cotiere');
    expect(readFilters(new URLSearchParams('q=x&flag=XAA&bogus=1'))).toEqual({ ...EMPTY_FILTERS, q: 'x', flag: 'XAA' });
  });
});
