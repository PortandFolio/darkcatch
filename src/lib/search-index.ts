// Search index for the vessel list: built at build time (/data/vessels.json), filtered in the browser.
// Pure module with type-only imports of the dataset, so the browser bundle stays small.
import type { Dataset } from './data';
import type { RiskLevel } from './risk';
import type { AlertType } from './types';

/** One fact in the index: type, start (ISO, UTC), zone type. Newest first. */
export type IndexFact = [AlertType, string, string | null];

export interface IndexEntry {
  id: string;
  /** Name */
  n: string;
  imo: string | null;
  mmsi: string | null;
  /** Current flag code */
  f: string | null;
  /** Names of documented companies (owner, operator, manager) */
  c: string[];
  /** Sorting score level */
  r: RiskLevel;
  ev: IndexFact[];
  demo: boolean;
}

export interface Filters {
  q: string;
  flag: string;
  type: string;
  zone: string;
  /** '' (all periods), 'last12m' or a year such as '2026' */
  period: string;
}

export const EMPTY_FILTERS: Filters = { q: '', flag: '', type: '', zone: '', period: '' };
export const FILTER_KEYS = Object.keys(EMPTY_FILTERS) as (keyof Filters)[];

const CONTEXT_ONLY: readonly string[] = ['port_visit'];

/** Lower case, accents and extra spaces removed, so "Pêche" matches "peche". */
export function normalize(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Start (inclusive) and end (exclusive) of a period, as ISO strings, or null for all periods. */
export function periodRange(period: string, now: Date): [string, string] | null {
  if (period === 'last12m') {
    const start = new Date(now);
    start.setUTCMonth(start.getUTCMonth() - 12);
    return [start.toISOString(), '9999'];
  }
  if (/^\d{4}$/.test(period)) {
    const y = Number(period);
    return [`${y}-01-01`, `${y + 1}-01-01`];
  }
  return null;
}

/** The company name that matches the query, when the vessel itself does not. */
export function matchedCompany(entry: IndexEntry, q: string): string | undefined {
  const nq = normalize(q);
  if (!nq || normalize(entry.n).includes(nq)) return undefined;
  return entry.c.find((c) => normalize(c).includes(nq));
}

function matchesQuery(entry: IndexEntry, q: string): boolean {
  const nq = normalize(q);
  if (!nq) return true;
  const digits = nq.replace(/^(imo|mmsi)\s*/, '').replace(/\s/g, '');
  if (/^\d+$/.test(digits) && (entry.imo?.startsWith(digits) || entry.mmsi?.startsWith(digits))) return true;
  return normalize(entry.n).includes(nq) || entry.c.some((c) => normalize(c).includes(nq));
}

/** Type, zone and period must hold for the same fact. */
function matchesFacts(entry: IndexEntry, f: Filters, now: Date): boolean {
  if (!f.type && !f.zone && !f.period) return true;
  const range = periodRange(f.period, now);
  return entry.ev.some(
    ([type, start, zone]) =>
      (!f.type || type === f.type) &&
      (!f.zone || zone === f.zone) &&
      (!range || (start >= range[0] && start < range[1])),
  );
}

export function filterIndex(entries: IndexEntry[], f: Filters, now: Date): IndexEntry[] {
  return entries.filter((e) => (!f.flag || e.f === f.flag) && matchesQuery(e, f.q) && matchesFacts(e, f, now));
}

/** Most recent alert (port visits are context, not alerts). */
export function latestIndexAlert(entry: IndexEntry): IndexFact | undefined {
  return entry.ev.find(([type]) => !CONTEXT_ONLY.includes(type));
}

export function readFilters(params: URLSearchParams): Filters {
  const f = { ...EMPTY_FILTERS };
  for (const k of FILTER_KEYS) f[k] = (params.get(k) ?? '').trim();
  return f;
}

/** Builds the index in the order of the list (highest sorting score first). */
export function buildIndex(ds: Dataset, ordered: Dataset['vessels']): IndexEntry[] {
  return ordered.map((v) => {
    const companies = new Set<string>();
    for (const l of ds.linksByVessel.get(v.id) ?? []) {
      const c = ds.companyById.get(l.company_id);
      if (c) companies.add(c.name);
    }
    return {
      id: v.id,
      n: v.name ?? '',
      imo: v.imo,
      mmsi: v.mmsi,
      f: v.flag_code,
      c: [...companies],
      r: ds.risk.get(v.id)?.level ?? 'low',
      ev: (ds.eventsByVessel.get(v.id) ?? []).map((e) => [e.type, e.start_at, e.zone] as IndexFact),
      demo: v.is_demo,
    };
  });
}
