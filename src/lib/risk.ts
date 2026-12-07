import type { AlertType, VesselEvent } from './types';

// Sorting score: low, to watch, high. It orders vessels; it is never a verdict.
// The formula below is published on the methodology page (Learn).

export type RiskLevel = 'low' | 'watch' | 'high';

/** Points per documented fact within the window. */
export const RISK_WEIGHTS: Record<AlertType, number> = {
  ais_gap: 1,
  encounter: 2,
  loitering: 1,
  port_visit: 0,
  sar_no_ais: 2,
  iuu_listing: 8,
  mpa_activity: 2,
  foreign_eez: 1,
  flag_hopping: 3,
  ais_spoofing: 2,
  night_lights: 1,
  port_detention: 2,
  sanction: 8,
};

/** A single type of fact can add at most this many points (no type dominates alone). */
export const RISK_CAP_PER_TYPE = 6;
export const RISK_THRESHOLDS = { watch: 3, high: 8 } as const;
export const RISK_WINDOW_MONTHS = 24;
/** Facts from official lists: while the listing is current, the level is "high". */
export const OFFICIAL_LIST_TYPES: readonly AlertType[] = ['iuu_listing', 'sanction'];

export interface RiskResult {
  level: RiskLevel;
  points: number;
  officialList: boolean;
  countedFacts: number;
}

type RiskInput = Pick<VesselEvent, 'type' | 'start_at' | 'end_at'>;

export function riskScore(events: RiskInput[], now: Date = new Date(), windowMonths = RISK_WINDOW_MONTHS): RiskResult {
  const windowStart = new Date(now);
  windowStart.setUTCMonth(windowStart.getUTCMonth() - windowMonths);

  const perType = new Map<AlertType, number>();
  let officialList = false;
  let countedFacts = 0;

  for (const e of events) {
    const start = new Date(e.start_at);
    if (Number.isNaN(start.getTime()) || start > now) continue;

    if (OFFICIAL_LIST_TYPES.includes(e.type)) {
      const ended = e.end_at !== null && new Date(e.end_at) <= now;
      if (!ended) {
        officialList = true;
        continue;
      }
    }

    if (start < windowStart) continue;
    const weight = RISK_WEIGHTS[e.type] ?? 0;
    if (weight === 0) continue;
    perType.set(e.type, (perType.get(e.type) ?? 0) + weight);
    countedFacts += 1;
  }

  let points = 0;
  for (const value of perType.values()) points += Math.min(value, RISK_CAP_PER_TYPE);

  const level: RiskLevel =
    officialList || points >= RISK_THRESHOLDS.high ? 'high' : points >= RISK_THRESHOLDS.watch ? 'watch' : 'low';

  return { level, points, officialList, countedFacts };
}

export const RISK_ORDER: Record<RiskLevel, number> = { high: 0, watch: 1, low: 2 };
