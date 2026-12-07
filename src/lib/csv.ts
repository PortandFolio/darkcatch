import { flagName, type Dataset } from './data';
import type { Company, VesselEvent } from './types';

type Cell = string | number | null | undefined;

function escapeCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180 CSV with a UTF-8 BOM so spreadsheet software reads accents correctly. */
export function toCsv(rows: Cell[][]): string {
  return '﻿' + rows.map((row) => row.map(escapeCell).join(',')).join('\r\n') + '\r\n';
}

export const LICENCES = {
  gfw: { name: 'CC BY-NC 4.0', url: 'https://creativecommons.org/licenses/by-nc/4.0/' },
  odbl: { name: 'Open Database License (ODbL)', url: 'https://opendatacommons.org/licenses/odbl/1-0/' },
} as const;

/** Licence and attribution to repeat next to data from a given source (empty when none applies). */
export function licenceFor(source: string | null | undefined): string {
  if (!source) return '';
  if (/global fishing watch/i.test(source)) return `${LICENCES.gfw.name}, Global Fishing Watch`;
  if (/opencorporates/i.test(source)) return `${LICENCES.odbl.name}, from OpenCorporates`;
  return '';
}

export const FACT_COLUMNS = [
  'fact_id',
  'permalink',
  'vessel_name',
  'imo',
  'mmsi',
  'flag_at_event',
  'type',
  'start_utc',
  'end_utc',
  'duration_h',
  'lat',
  'lon',
  'zone',
  'zone_name',
  'other_vessel',
  'confidence',
  'details_json',
  'source',
  'source_url',
  'gfw_event_id',
  'retrieved_utc',
  'licence',
  'demo_data',
];

/** One fact as a CSV row, in FACT_COLUMNS order. */
export function factRow(ds: Dataset, e: VesselEvent, site: URL): Cell[] {
  const v = ds.vesselById.get(e.vessel_id);
  const other = e.other_vessel_id ? ds.vesselById.get(e.other_vessel_id) : undefined;
  return [
    e.id,
    new URL(`/en/vessels/${e.vessel_id}/#fact-${e.id}`, site).href,
    v?.name,
    v?.imo,
    v?.mmsi,
    flagName(ds, e.flag_code ?? v?.flag_code),
    e.type,
    e.start_at,
    e.end_at,
    e.duration_h,
    e.lat,
    e.lon,
    e.zone,
    e.zone_name,
    other?.name,
    e.confidence,
    e.details ? JSON.stringify(e.details) : '',
    e.source,
    e.source_url,
    e.gfw_event_id,
    e.retrieved_at,
    licenceFor(e.source),
    v?.is_demo ? 'yes' : 'no',
  ];
}

/** Every fact with UTC times, coordinates and sources (evidence file for authorities). */
export function factsCsv(ds: Dataset, events: VesselEvent[], site: URL): string {
  return toCsv([FACT_COLUMNS, ...events.map((e) => factRow(ds, e, site))]);
}

export const COMPANY_COLUMNS = ['company', 'company_jurisdiction', 'company_registry_id', 'company_source', 'company_licence', 'opencorporates_url', 'role'];

/** Evidence file for a company: every fact of its linked fleet, with the documented role and the company source. */
export function companyFactsCsv(ds: Dataset, company: Company, site: URL): string {
  const rows: Cell[][] = [[...COMPANY_COLUMNS, ...FACT_COLUMNS]];
  const companyCells: Cell[] = [
    company.name,
    company.jurisdiction,
    company.registry_id,
    company.source,
    company.opencorporates_url ? licenceFor('OpenCorporates') : licenceFor(company.source),
    company.opencorporates_url,
  ];
  for (const link of ds.linksByCompany.get(company.id) ?? []) {
    for (const e of ds.eventsByVessel.get(link.vessel_id) ?? []) {
      rows.push([...companyCells, link.role, ...factRow(ds, e, site)]);
    }
  }
  return toCsv(rows);
}
