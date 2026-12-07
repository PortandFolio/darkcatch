// Build-time data access. The site is static: Supabase is read once per build with
// the public anon key (read-only through RLS). Nothing here is shipped to the browser.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isAlert } from './alerts';
import { riskScore, RISK_ORDER, type RiskResult } from './risk';
import type {
  Company,
  CompanyLink,
  FactCorrection,
  Flag,
  IdentityRecord,
  RankingStat,
  Vessel,
  VesselCompanyLink,
  VesselEvent,
} from './types';

export interface Rows {
  flags: Flag[];
  vessels: Vessel[];
  history: IdentityRecord[];
  companies: Company[];
  links: VesselCompanyLink[];
  companyLinks: CompanyLink[];
  events: VesselEvent[];
  corrections: FactCorrection[];
  rankingStats: RankingStat[];
}

export interface Dataset {
  builtAt: Date;
  /** True while the database only holds fictional demo data. */
  isDemo: boolean;
  /** Most recent retrieval date of a fact. */
  lastUpdate: string | null;
  flags: Map<string, Flag>;
  vessels: Vessel[];
  vesselById: Map<string, Vessel>;
  /** Newest first */
  events: VesselEvent[];
  eventsByVessel: Map<string, VesselEvent[]>;
  historyByVessel: Map<string, IdentityRecord[]>;
  companies: Company[];
  companyById: Map<string, Company>;
  linksByVessel: Map<string, VesselCompanyLink[]>;
  linksByCompany: Map<string, VesselCompanyLink[]>;
  companyLinksByCompany: Map<string, CompanyLink[]>;
  correctionsByVessel: Map<string, FactCorrection[]>;
  rankingStats: RankingStat[];
  risk: Map<string, RiskResult>;
}

let cached: Promise<Dataset> | undefined;

/** Loads every table once per build (memoised across pages). */
export function loadData(): Promise<Dataset> {
  cached ??= fetchRows().then((rows) => buildDataset(rows, new Date()));
  return cached;
}

function env(name: string): string | undefined {
  const fromVite = (import.meta.env as Record<string, string | undefined> | undefined)?.[name];
  return fromVite || process.env[name] || undefined;
}

async function fetchAll<R>(db: SupabaseClient, table: string, order: string[]): Promise<R[]> {
  const pageSize = 1000;
  const out: R[] = [];
  for (let from = 0; ; from += pageSize) {
    let query = db.from(table).select('*');
    for (const column of order) query = query.order(column, { ascending: true });
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) throw new Error(`Supabase: cannot read ${table}: ${error.message}`);
    out.push(...((data ?? []) as R[]));
    if (!data || data.length < pageSize) return out;
  }
}

async function fetchRows(): Promise<Rows> {
  const url = env('SUPABASE_URL');
  const key = env('SUPABASE_ANON_KEY');
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be set to build the site (see .env.example).');
  }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const [flags, vessels, history, companies, links, companyLinks, events, corrections, rankingStats] = await Promise.all([
    fetchAll<Flag>(db, 'flags', ['code']),
    fetchAll<Vessel>(db, 'vessels', ['id']),
    fetchAll<IdentityRecord>(db, 'vessel_identity_history', ['id']),
    fetchAll<Company>(db, 'companies', ['id']),
    fetchAll<VesselCompanyLink>(db, 'vessel_company_links', ['id']),
    fetchAll<CompanyLink>(db, 'company_links', ['id']),
    fetchAll<VesselEvent>(db, 'events', ['id']),
    fetchAll<FactCorrection>(db, 'fact_corrections', ['id']),
    fetchAll<RankingStat>(db, 'ranking_stats', ['dimension', 'period', 'entity_id', 'zone']),
  ]);
  return { flags, vessels, history, companies, links, companyLinks, events, corrections, rankingStats };
}

const toNum = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));

function group<K, V>(items: V[], key: (item: V) => K): Map<K, V[]> {
  const map = new Map<K, V[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

/** Pure: turns raw rows into indexed, normalised data. */
export function buildDataset(rows: Rows, builtAt: Date): Dataset {
  const vessels = rows.vessels.map((v) => ({ ...v, length_m: toNum(v.length_m) }));
  const events = rows.events
    .map((e) => ({ ...e, duration_h: toNum(e.duration_h), lat: toNum(e.lat), lon: toNum(e.lon) }))
    .sort((a, b) => b.start_at.localeCompare(a.start_at) || b.id - a.id);
  const rankingStats = rows.rankingStats.map((s) => ({
    ...s,
    active_vessels: Number(s.active_vessels),
    ais_gaps: Number(s.ais_gaps),
    gap_hours: Number(s.gap_hours),
    vessels_with_gaps: Number(s.vessels_with_gaps),
  }));
  const eventsByVessel = group(events, (e) => e.vessel_id);
  const companyLinksByCompany = new Map<string, CompanyLink[]>();
  for (const link of rows.companyLinks) {
    for (const id of [link.company_a, link.company_b]) {
      companyLinksByCompany.set(id, [...(companyLinksByCompany.get(id) ?? []), link]);
    }
  }
  const risk = new Map<string, RiskResult>();
  for (const v of vessels) risk.set(v.id, riskScore(eventsByVessel.get(v.id) ?? [], builtAt));

  return {
    builtAt,
    isDemo: vessels.length > 0 && vessels.every((v) => v.is_demo),
    lastUpdate: events.reduce<string | null>((max, e) => (!max || e.retrieved_at > max ? e.retrieved_at : max), null),
    flags: new Map(rows.flags.map((f) => [f.code, f])),
    vessels,
    vesselById: new Map(vessels.map((v) => [v.id, v])),
    events,
    eventsByVessel,
    historyByVessel: group(
      [...rows.history].sort((a, b) => (b.valid_from ?? '').localeCompare(a.valid_from ?? '')),
      (h) => h.vessel_id,
    ),
    companies: rows.companies,
    companyById: new Map(rows.companies.map((c) => [c.id, c])),
    linksByVessel: group(rows.links, (l) => l.vessel_id),
    linksByCompany: group(rows.links, (l) => l.company_id),
    companyLinksByCompany,
    correctionsByVessel: group(
      rows.corrections.filter((c) => c.vessel_id),
      (c) => c.vessel_id as string,
    ),
    rankingStats,
    risk,
  };
}

// ---- helpers used by pages ---------------------------------------------------

export function flagName(ds: Dataset, code: string | null | undefined): string {
  if (!code) return '';
  return ds.flags.get(code)?.name_en ?? code;
}

export function vesselEvents(ds: Dataset, vesselId: string): VesselEvent[] {
  return ds.eventsByVessel.get(vesselId) ?? [];
}

export function latestAlert(ds: Dataset, vesselId: string): VesselEvent | undefined {
  return vesselEvents(ds, vesselId).find((e) => isAlert(e.type));
}

export function vesselRisk(ds: Dataset, vesselId: string): RiskResult {
  return ds.risk.get(vesselId) ?? riskScore([], ds.builtAt);
}

/** Highest sorting score first, then most recent alert. */
export function sortedVessels(ds: Dataset): Vessel[] {
  return [...ds.vessels].sort((a, b) => {
    const ra = RISK_ORDER[vesselRisk(ds, a.id).level];
    const rb = RISK_ORDER[vesselRisk(ds, b.id).level];
    if (ra !== rb) return ra - rb;
    const la = latestAlert(ds, a.id)?.start_at ?? '';
    const lb = latestAlert(ds, b.id)?.start_at ?? '';
    return lb.localeCompare(la) || (a.name ?? '').localeCompare(b.name ?? '');
  });
}

export function monthsAgo(date: Date, months: number): Date {
  const d = new Date(date);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d;
}

/** Home page counters over the last 12 months. An encounter between two vessels counts once. */
export function counters(ds: Dataset): { gaps: number; encounters: number; sar: number } {
  const since = monthsAgo(ds.builtAt, 12).toISOString();
  const recent = ds.events.filter((e) => e.start_at >= since);
  const encounterKeys = new Set(
    recent
      .filter((e) => e.type === 'encounter')
      .map((e) => `${[e.vessel_id, e.other_vessel_id ?? ''].sort().join('|')}|${e.start_at}`),
  );
  return {
    gaps: recent.filter((e) => e.type === 'ais_gap').length,
    encounters: encounterKeys.size,
    sar: recent.filter((e) => e.type === 'sar_no_ais').length,
  };
}

/** A well documented vessel for the home page example: many kinds of facts and a documented owner. */
export function featuredVessel(ds: Dataset): Vessel | undefined {
  let best: { v: Vessel; score: number } | undefined;
  for (const v of ds.vessels) {
    const types = new Set(vesselEvents(ds, v.id).filter((e) => isAlert(e.type)).map((e) => e.type));
    const score = types.size * 10 + (ds.linksByVessel.get(v.id)?.length ?? 0) - RISK_ORDER[vesselRisk(ds, v.id).level];
    if (!best || score > best.score) best = { v, score };
  }
  return best?.v;
}

/** Distinct sources cited for a vessel, with their links when known. */
export function vesselSources(ds: Dataset, vesselId: string): { source: string; url: string | null }[] {
  const seen = new Map<string, string | null>();
  const add = (source: string, url: string | null) => {
    if (!seen.has(source) || (!seen.get(source) && url)) seen.set(source, url);
  };
  for (const e of vesselEvents(ds, vesselId)) add(e.source, e.source_url);
  for (const h of ds.historyByVessel.get(vesselId) ?? []) add(h.source, h.source_url);
  for (const l of ds.linksByVessel.get(vesselId) ?? []) add(l.source, l.source_url);
  return [...seen].map(([source, url]) => ({ source, url }));
}
