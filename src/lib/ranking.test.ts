import { describe, expect, it } from 'vitest';
import { gapIndex, rankStats, selectStats } from './ranking';
import type { RankingStat } from './types';

function stat(entity_id: string, active_vessels: number, ais_gaps: number, gap_hours = 0, extra: Partial<RankingStat> = {}): RankingStat {
  return {
    dimension: 'flag',
    period: 'last12m',
    zone: 'all',
    entity_id,
    active_vessels,
    ais_gaps,
    gap_hours,
    vessels_with_gaps: Math.min(active_vessels, ais_gaps),
    ...extra,
  };
}

describe('gapIndex', () => {
  it('divides AIS gaps by active vessels', () => {
    expect(gapIndex(21, 50)).toBeCloseTo(0.42);
  });

  it('returns 0 when there is no active vessel or invalid input', () => {
    expect(gapIndex(3, 0)).toBe(0);
    expect(gapIndex(3, -1)).toBe(0);
    expect(gapIndex(Number.NaN, 5)).toBe(0);
  });
});

describe('rankStats', () => {
  it('ranks by gaps per vessel, not by raw number of gaps', () => {
    const big = stat('BIG', 1000, 100); // 0.1 per vessel, many gaps
    const small = stat('SML', 10, 5); // 0.5 per vessel, few gaps
    const { rows } = rankStats([big, small], { minFleet: 5 });
    expect(rows.map((r) => r.entity_id)).toEqual(['SML', 'BIG']);
    expect(rows[0].index).toBeCloseTo(0.5);
  });

  it('leaves out fleets below the minimum size and counts them', () => {
    const tiny = stat('TNY', 2, 6); // index 3, but only 2 active vessels
    const ok = stat('OKK', 5, 1);
    const result = rankStats([tiny, ok], { minFleet: 5 });
    expect(result.rows.map((r) => r.entity_id)).toEqual(['OKK']);
    expect(result.excluded).toBe(1);
  });

  it('treats a minimum below 1 as 1', () => {
    const result = rankStats([stat('AAA', 1, 1)], { minFleet: 0 });
    expect(result.rows).toHaveLength(1);
  });

  it('gives equal indexes the same rank and skips the next rank', () => {
    const rows = rankStats(
      [stat('AAA', 10, 5), stat('BBB', 20, 10), stat('CCC', 10, 1), stat('DDD', 10, 9)],
      { minFleet: 5 },
    ).rows;
    expect(rows.map((r) => [r.entity_id, r.rank])).toEqual([
      ['DDD', 1],
      ['BBB', 2],
      ['AAA', 2],
      ['CCC', 4],
    ]);
  });

  it('treats equal fractions as a tie (2/6 and 1/3)', () => {
    const rows = rankStats([stat('AAA', 6, 2), stat('BBB', 3, 1)], { minFleet: 1 }).rows;
    expect(rows[0].rank).toBe(1);
    expect(rows[1].rank).toBe(1);
  });

  it('orders ties by hours without AIS, then fleet size, then id', () => {
    const rows = rankStats([stat('AAA', 10, 5, 100), stat('BBB', 10, 5, 300), stat('CCC', 20, 10, 100)], {
      minFleet: 5,
    }).rows;
    expect(rows.map((r) => r.entity_id)).toEqual(['BBB', 'CCC', 'AAA']);
    expect(new Set(rows.map((r) => r.rank))).toEqual(new Set([1]));
  });

  it('keeps fleets with zero gaps, ranked last', () => {
    const rows = rankStats([stat('ZER', 8, 0), stat('ONE', 8, 1)], { minFleet: 5 }).rows;
    expect(rows.map((r) => [r.entity_id, r.index])).toEqual([
      ['ONE', 0.125],
      ['ZER', 0],
    ]);
  });

  it('applies the limit after ranking', () => {
    const rows = rankStats([stat('AAA', 10, 1), stat('BBB', 10, 3), stat('CCC', 10, 2)], { minFleet: 5, limit: 2 }).rows;
    expect(rows.map((r) => r.entity_id)).toEqual(['BBB', 'CCC']);
  });

  it('returns an empty ranking for no data', () => {
    expect(rankStats([], { minFleet: 5 })).toEqual({ rows: [], excluded: 0 });
  });
});

describe('selectStats', () => {
  it('filters by dimension, period and zone', () => {
    const rows = [
      stat('AAA', 5, 1),
      stat('AAA', 5, 1, 0, { period: '2025' }),
      stat('AAA', 5, 1, 0, { zone: 'high_seas' }),
      stat('c-1', 5, 1, 0, { dimension: 'owner' }),
    ];
    expect(selectStats(rows, { dimension: 'flag', period: 'last12m', zone: 'all' })).toHaveLength(1);
    expect(selectStats(rows, { dimension: 'owner', period: 'last12m', zone: 'all' })[0].entity_id).toBe('c-1');
  });
});
