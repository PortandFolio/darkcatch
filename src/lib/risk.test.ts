import { describe, expect, it } from 'vitest';
import { riskScore } from './risk';
import type { AlertType } from './types';

const NOW = new Date('2026-12-01T00:00:00Z');
const ev = (type: AlertType, start_at = '2026-06-01T00:00:00Z', end_at: string | null = null) => ({ type, start_at, end_at });
const many = (type: AlertType, count: number) => Array.from({ length: count }, () => ev(type));

describe('riskScore', () => {
  it('is low without facts', () => {
    expect(riskScore([], NOW)).toEqual({ level: 'low', points: 0, officialList: false, countedFacts: 0 });
  });

  it('ignores port visits (context, not alerts)', () => {
    expect(riskScore(many('port_visit', 10), NOW).level).toBe('low');
  });

  it('reaches "to watch" at 3 points', () => {
    const r = riskScore(many('ais_gap', 3), NOW);
    expect(r).toMatchObject({ level: 'watch', points: 3, countedFacts: 3 });
  });

  it('reaches "high" at 8 points', () => {
    const r = riskScore([...many('ais_gap', 6), ev('encounter')], NOW);
    expect(r).toMatchObject({ level: 'high', points: 8 });
  });

  it('caps the points of a single type', () => {
    const r = riskScore(many('ais_gap', 20), NOW);
    expect(r).toMatchObject({ level: 'watch', points: 6 });
  });

  it('is high while the vessel is on an official list, even an old listing', () => {
    const r = riskScore([ev('iuu_listing', '2019-01-01T00:00:00Z')], NOW);
    expect(r).toMatchObject({ level: 'high', officialList: true });
  });

  it('counts an ended listing as an ordinary fact', () => {
    const r = riskScore([ev('sanction', '2026-01-01T00:00:00Z', '2026-05-01T00:00:00Z')], NOW);
    expect(r).toMatchObject({ level: 'watch', officialList: false, points: 6 });
  });

  it('ignores facts older than the window and facts in the future', () => {
    const r = riskScore([...Array.from({ length: 5 }, () => ev('encounter', '2024-01-01T00:00:00Z')), ev('encounter', '2027-01-01T00:00:00Z')], NOW);
    expect(r).toMatchObject({ level: 'low', points: 0 });
  });

  it('ignores invalid dates', () => {
    expect(riskScore([ev('encounter', 'not a date')], NOW).points).toBe(0);
  });
});
