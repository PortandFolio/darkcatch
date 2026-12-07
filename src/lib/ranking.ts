import type { RankingDimension, RankingStat } from './types';

export interface RankedRow extends RankingStat {
  /** AIS gaps per active vessel */
  index: number;
  /** Competition ranking: equal indexes share a rank (1, 2, 2, 4) */
  rank: number;
}

export interface RankingResult {
  rows: RankedRow[];
  /** Entities left out because their active fleet is below the minimum */
  excluded: number;
}

export interface RankOptions {
  /** Minimum number of active vessels to appear (avoids misleading ranks for tiny fleets) */
  minFleet: number;
  /** Keep only the first N rows (after ranking) */
  limit?: number;
}

/** AIS gaps per active vessel. 0 when there is no active vessel. */
export function gapIndex(aisGaps: number, activeVessels: number): number {
  if (!Number.isFinite(aisGaps) || !Number.isFinite(activeVessels) || activeVessels <= 0) return 0;
  return aisGaps / activeVessels;
}

/**
 * Orders two entities by index, highest first, comparing the fractions exactly
 * (a/b vs c/d as a*d vs c*b) so floating point noise never splits a tie.
 */
function byIndexDesc(a: RankingStat, b: RankingStat): number {
  return b.ais_gaps * a.active_vessels - a.ais_gaps * b.active_vessels;
}

export function rankStats(stats: RankingStat[], options: RankOptions): RankingResult {
  const minFleet = Math.max(1, options.minFleet);
  const eligible = stats.filter((s) => s.active_vessels >= minFleet);

  const sorted = [...eligible].sort(
    (a, b) =>
      byIndexDesc(a, b) ||
      b.gap_hours - a.gap_hours ||
      b.active_vessels - a.active_vessels ||
      a.entity_id.localeCompare(b.entity_id),
  );

  const rows: RankedRow[] = [];
  sorted.forEach((s, i) => {
    const prev = rows[i - 1];
    const rank = prev && byIndexDesc(prev, s) === 0 ? prev.rank : i + 1;
    rows.push({ ...s, index: gapIndex(s.ais_gaps, s.active_vessels), rank });
  });

  return {
    rows: options.limit ? rows.slice(0, options.limit) : rows,
    excluded: stats.length - eligible.length,
  };
}

export function selectStats(
  stats: RankingStat[],
  filter: { dimension: RankingDimension; period: string; zone: string },
): RankingStat[] {
  return stats.filter(
    (s) => s.dimension === filter.dimension && s.period === filter.period && s.zone === filter.zone,
  );
}
