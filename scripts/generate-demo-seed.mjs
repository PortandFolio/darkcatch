// Generates supabase/seed.sql: fictional demo data, clearly marked (is_demo = true).
// Deterministic (fixed seed), so the output only changes when this script changes.
//
// Safety rules for demo data:
// - flags use ISO 3166 user-assigned codes (XAA-XAD) so no real country is attached to fake facts
// - every vessel and company name starts with "DEMO" / "Demo", IMO and MMSI are obviously invalid
// - every source reads "DarkCatch demo (fictional)"
//
// Usage: npm run seed:demo

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../supabase/seed.sql', import.meta.url));
const SOURCE = 'DarkCatch demo (fictional)';
const PERIOD_START = Date.UTC(2025, 0, 5);
const PERIOD_END = Date.UTC(2026, 10, 28);
const LAST12_START = Date.UTC(2025, 11, 1);

// ---- deterministic randomness ------------------------------------------------
let state = 20261207;
function rand() {
  state |= 0;
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + rand() * (b - a);
const int = (a, b) => Math.floor(between(a, b + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
function uuid() {
  const h = Array.from({ length: 32 }, () => Math.floor(rand() * 16).toString(16));
  h[12] = '4';
  h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  const s = h.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
// Most demo facts fall in the last 12 months so the default views are populated.
function eventTime() {
  const recent = rand() < 0.65;
  const t = recent ? between(LAST12_START, PERIOD_END) : between(PERIOD_START, LAST12_START);
  return new Date(Math.floor(t / 60000) * 60000);
}

// ---- SQL helpers -------------------------------------------------------------
const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const n = (v) => (v === null || v === undefined ? 'null' : String(v));
const ts = (d) => (d ? q(d.toISOString()) : 'null');
const day = (d) => (d ? q(d.toISOString().slice(0, 10)) : 'null');
const json = (o) => (o ? `${q(JSON.stringify(o))}::jsonb` : 'null');
const round = (x, digits = 1) => Math.round(x * 10 ** digits) / 10 ** digits;

// ---- reference data ------------------------------------------------------------
const flags = [
  { code: 'XAA', name: 'Demo State Alpha' },
  { code: 'XAB', name: 'Demo State Bravo' },
  { code: 'XAC', name: 'Demo State Charlie' },
  { code: 'XAD', name: 'Demo State Delta' },
];

const regions = [
  { zone: 'high_seas', zone_name: 'South-West Atlantic high seas', lat: [-47, -42], lon: [-60, -56] },
  { zone: 'eez', zone_name: 'EEZ of Demo State Echo', lat: [8, 14], lon: [-19, -16.5] },
  { zone: 'high_seas', zone_name: 'Western Indian Ocean high seas', lat: [-12, -5], lon: [55, 66] },
  { zone: 'high_seas', zone_name: 'North Pacific high seas', lat: [38, 44], lon: [150, 166] },
  { zone: 'mpa', zone_name: 'Demo Marine Reserve', lat: [-3.5, -1.5], lon: [-95, -92] },
];
const ports = [
  { name: 'Demo Port South', lat: -38.05, lon: -57.54 },
  { name: 'Demo Port West', lat: 14.68, lon: -17.43 },
  { name: 'Demo Port East', lat: -20.15, lon: 57.49 },
  { name: 'Demo Port North', lat: 42.9, lon: 144.4 },
];

const names = [
  'ALBATROSS', 'BOREAS', 'CORMORANT', 'DORADO', 'EIDER', 'FULMAR', 'GANNET', 'HALCYON',
  'IBIS', 'JACANA', 'KESTREL', 'LAPWING', 'MERGANSER', 'NODDY', 'OSPREY', 'PETREL',
  'QUETZAL', 'RAZORBILL', 'SHEARWATER', 'TERN', 'UMBRA', 'VIREO', 'WHIMBREL', 'XENOPS',
];
const flagOf = (i) => (i < 8 ? 'XAA' : i < 15 ? 'XAB' : i < 21 ? 'XAC' : 'XAD');
const CARRIERS = new Set([7, 19]);
const profileOf = (i) => {
  if (CARRIERS.has(i)) return 'carrier';
  if ([1, 4, 10, 16, 22].includes(i)) return 'heavy';
  if ([0, 3, 6, 9, 12, 13, 17, 20].includes(i)) return 'medium';
  return 'quiet';
};
const fishingTypes = ['trawler', 'longliner', 'purse_seiner', 'squid_jigger'];

// ---- vessels ---------------------------------------------------------------------
const vessels = names.map((nm, i) => {
  const carrier = CARRIERS.has(i);
  const type = carrier ? 'carrier' : fishingTypes[i % fishingTypes.length];
  return {
    id: uuid(),
    i,
    gfw_id: `demo-vessel-${String(i + 1).padStart(3, '0')}`,
    imo: String(i + 1).padStart(7, '0'),
    mmsi: String(i + 1).padStart(9, '0'),
    name: `DEMO ${nm}`,
    callsign: `DM${String(i + 1).padStart(3, '0')}`,
    flag_code: flagOf(i),
    vessel_type: type,
    length_m: carrier ? int(95, 140) : int(28, 85),
    first_seen: new Date(Date.UTC(2016 + (i % 7), i % 12, 1 + (i % 27))),
    last_seen: new Date(PERIOD_END - int(0, 20) * 86400000),
    profile: profileOf(i),
    region: regions[i % regions.length],
  };
});

// Identity history: one current record per vessel, a full history for the flag hopper.
const FLAG_HOPPER = 5;
const history = [];
for (const v of vessels) {
  if (v.i === FLAG_HOPPER) {
    const steps = [
      { name: 'DEMO SEA SPARROW', flag: 'XAD', from: '2021-03-02', to: '2022-07-14' },
      { name: 'DEMO SPARROW', flag: 'XAC', from: '2022-07-15', to: '2023-11-30' },
      { name: 'DEMO SPARROW II', flag: 'XAB', from: '2023-12-01', to: '2025-02-09' },
      { name: v.name, flag: v.flag_code, from: '2025-02-10', to: null },
    ];
    for (const s of steps) history.push({ vessel_id: v.id, ...s });
  } else {
    history.push({ vessel_id: v.id, name: v.name, flag: v.flag_code, from: v.first_seen.toISOString().slice(0, 10), to: null });
  }
}

// ---- companies ---------------------------------------------------------------------
const companies = [
  { key: 'C1', name: 'Demo Seafood Holdings Ltd', jurisdiction: 'Demo State Alpha', registry_id: 'DEMO-100001', address: '1 Example Quay, Demo City A' },
  { key: 'C2', name: 'Demo Ocean Ventures SA', jurisdiction: 'Demo State Bravo', registry_id: 'DEMO-200417', address: '40 Sample Avenue, Demo City B' },
  { key: 'C3', name: 'Demo Offshore Nominees Ltd', jurisdiction: 'Demo Island Territory', registry_id: 'DEMO-OF-7731', address: '12 Harbour Lane, Demo Island Territory' },
  { key: 'C4', name: 'Demo Marine Services Inc', jurisdiction: 'Demo State Alpha', registry_id: 'DEMO-100322', address: '7 Placeholder Street, Demo City A' },
  { key: 'C5', name: 'Demo Fleet Management Ltd', jurisdiction: 'Demo Island Territory', registry_id: 'DEMO-OF-7790', address: '12 Harbour Lane, Demo Island Territory' },
  { key: 'C6', name: 'Demo Pacific Trading Ltd', jurisdiction: 'Demo State Charlie', registry_id: 'DEMO-300058', address: '3 Mock Road, Demo City C' },
  { key: 'C7', name: 'Demo Atlantic Fisheries SA', jurisdiction: 'Demo State Bravo', registry_id: 'DEMO-200981', address: '88 Fictional Pier, Demo City B' },
].map((c) => ({ ...c, id: uuid() }));
const C = Object.fromEntries(companies.map((c) => [c.key, c]));

const vesselLinks = [];
for (const v of vessels) {
  const owner = v.i <= 8 ? C.C1 : v.i <= 15 ? C.C2 : C.C3;
  vesselLinks.push({ vessel_id: v.id, company_id: owner.id, role: 'owner' });
  const operator = v.i <= 5 || (v.i >= 16 && v.i <= 19) ? C.C4 : v.i <= 11 ? C.C6 : C.C7;
  vesselLinks.push({ vessel_id: v.id, company_id: operator.id, role: 'operator' });
  if (v.i >= 16) vesselLinks.push({ vessel_id: v.id, company_id: C.C5.id, role: 'manager' });
}
const companyLinks = [
  { a: C.C3, b: C.C5, type: 'same_address', evidence: 'Both registry records list the same address: 12 Harbour Lane, Demo Island Territory.' },
  { a: C.C1, b: C.C4, type: 'same_officer', evidence: 'The same director appears in both registry records.' },
  { a: C.C3, b: C.C6, type: 'leak_record', evidence: 'Both companies appear in the same record of a leaked offshore database.' },
  { a: C.C2, b: C.C7, type: 'parent', evidence: 'The registry lists Demo Ocean Ventures SA as sole shareholder.' },
];

// ---- events --------------------------------------------------------------------------
const events = [];
let evSeq = 0;
function addEvent(v, e) {
  evSeq += 1;
  const end = e.duration_h ? new Date(e.start.getTime() + e.duration_h * 3600000) : null;
  const row = {
    gfw_event_id: `demo-ev-${String(evSeq).padStart(4, '0')}`,
    vessel_id: v.id,
    flag_code: v.flag_code,
    end,
    other_vessel_id: null,
    zone_name: null,
    confidence: 'high',
    details: null,
    ...e,
  };
  events.push(row);
  return row;
}
function position(region) {
  return { lat: round(between(...region.lat), 4), lon: round(between(...region.lon), 4), zone: region.zone, zone_name: region.zone_name };
}
const carriers = vessels.filter((v) => CARRIERS.has(v.i));
const minStart = (v) => (v.i === FLAG_HOPPER ? Date.UTC(2025, 1, 10) : PERIOD_START);
function startFor(v) {
  let d = eventTime();
  while (d.getTime() < minStart(v)) d = eventTime();
  return d;
}

const counts = {
  quiet: { gaps: [0, 1], gapH: [12, 22], enc: [0, 0], loit: [0, 1], sar: [0, 0] },
  medium: { gaps: [2, 4], gapH: [14, 80], enc: [0, 1], loit: [1, 1], sar: [0, 1] },
  heavy: { gaps: [4, 7], gapH: [24, 210], enc: [1, 3], loit: [1, 2], sar: [1, 2] },
  carrier: { gaps: [1, 2], gapH: [12, 40], enc: [0, 0], loit: [1, 2], sar: [0, 0] },
};

for (const v of vessels) {
  const c = counts[v.profile];
  for (let k = int(2, 4); k > 0; k--) {
    const p = pick(ports);
    addEvent(v, {
      type: 'port_visit', start: startFor(v), duration_h: round(between(20, 96)),
      lat: p.lat, lon: p.lon, zone: 'port', zone_name: p.name, details: { port_name: p.name },
    });
  }
  for (let k = int(...c.gaps); k > 0; k--) {
    const h = round(between(...c.gapH));
    addEvent(v, {
      type: 'ais_gap', start: startFor(v), duration_h: h, ...position(v.region),
      confidence: h > 48 ? 'high' : 'medium',
      details: { distance_km: Math.round(h * between(6, 14)), implied_speed_knots: round(between(3, 9)) },
    });
  }
  for (let k = int(...c.loit); k > 0; k--) {
    addEvent(v, {
      type: 'loitering', start: startFor(v), duration_h: round(between(8, 60)), ...position(v.region),
      details: { average_speed_knots: round(between(0.4, 1.8)) },
    });
  }
  for (let k = int(...c.enc); k > 0; k--) {
    const carrier = pick(carriers);
    const pos = position(v.region);
    const start = startFor(v);
    const h = round(between(2, 9));
    const details = { median_distance_km: round(between(0.05, 0.4), 2), median_speed_knots: round(between(0.5, 2)) };
    const a = addEvent(v, { type: 'encounter', start, duration_h: h, ...pos, details });
    a.other_vessel_id = carrier.id;
    const mirror = addEvent(carrier, { type: 'encounter', start, duration_h: h, ...pos, details });
    mirror.other_vessel_id = v.id;
  }
  for (let k = int(...c.sar); k > 0; k--) {
    addEvent(v, {
      type: 'sar_no_ais', start: startFor(v), ...position(v.region), confidence: pick(['medium', 'low']),
      details: { detection: 'Sentinel-1 radar', match_score: round(between(0.4, 0.8), 2) },
    });
  }
}

const byIndex = (i) => vessels[i];
// Specific situations (all fictional)
addEvent(byIndex(1), {
  type: 'iuu_listing', start: new Date(Date.UTC(2026, 2, 15)), confidence: 'high',
  details: { organization: 'Demo Regional Fisheries Organisation', list: 'IUU vessel list' },
});
addEvent(byIndex(4), {
  type: 'mpa_activity', start: startFor(byIndex(4)), duration_h: 31.5, ...position(regions[4]),
  details: { mpa_category: 'No-take zone (fictional)' },
});
addEvent(byIndex(10), {
  type: 'night_lights', start: startFor(byIndex(10)), ...position(byIndex(10).region), confidence: 'low',
  details: { detection: 'VIIRS night lights', radiance: round(between(20, 90)) },
});
addEvent(byIndex(FLAG_HOPPER), {
  type: 'flag_hopping', start: new Date(Date.UTC(2025, 1, 10)), confidence: 'high',
  details: { changes: 3, years: 5 },
});
addEvent(byIndex(9), {
  type: 'ais_spoofing', start: startFor(byIndex(9)), ...position(byIndex(9).region), confidence: 'medium',
  details: { reason: 'shared_mmsi' },
});
addEvent(byIndex(12), {
  type: 'port_detention', start: new Date(Date.UTC(2026, 6, 8)), duration_h: 216,
  lat: ports[1].lat, lon: ports[1].lon, zone: 'port', zone_name: ports[1].name,
  details: { organization: 'Demo Port State MoU', port_name: ports[1].name },
});
addEvent(byIndex(16), {
  type: 'foreign_eez', start: startFor(byIndex(16)), duration_h: 52, ...position(regions[1]),
  details: { eez_of: 'Demo State Echo' },
});

events.sort((a, b) => a.start - b.start);

// ---- SQL ----------------------------------------------------------------------------------
const lines = [];
const push = (s) => lines.push(s);
const values = (rows) => rows.join(',\n') + ';';

push('-- GENERATED by scripts/generate-demo-seed.mjs: fictional demo data. Do not edit by hand.');
push('-- Every row is marked is_demo (directly or through its vessel / company) and can be removed with:');
push('--   delete from vessels where is_demo; delete from companies where is_demo; delete from flags where is_demo;');
push('begin;');
push('delete from public.vessels where is_demo;');
push('delete from public.companies where is_demo;');
push('delete from public.flags where is_demo;');
push('');
push('insert into public.flags (code, name_en, is_demo) values');
push(values(flags.map((f) => `(${q(f.code)}, ${q(f.name)}, true)`)));
push('');
push('insert into public.vessels (id, gfw_id, imo, mmsi, name, callsign, flag_code, vessel_type, length_m, first_seen, last_seen, is_demo) values');
push(values(vessels.map((v) =>
  `(${q(v.id)}, ${q(v.gfw_id)}, ${q(v.imo)}, ${q(v.mmsi)}, ${q(v.name)}, ${q(v.callsign)}, ${q(v.flag_code)}, ${q(v.vessel_type)}, ${n(v.length_m)}, ${day(v.first_seen)}, ${day(v.last_seen)}, true)`)));
push('');
push('insert into public.vessel_identity_history (vessel_id, name, flag_code, valid_from, valid_to, source) values');
push(values(history.map((h) => `(${q(h.vessel_id)}, ${q(h.name)}, ${q(h.flag)}, ${q(h.from)}, ${q(h.to)}, ${q(SOURCE)})`)));
push('');
push('insert into public.companies (id, name, jurisdiction, registry_id, address, source, is_demo) values');
push(values(companies.map((c) => `(${q(c.id)}, ${q(c.name)}, ${q(c.jurisdiction)}, ${q(c.registry_id)}, ${q(c.address)}, ${q(SOURCE)}, true)`)));
push('');
push('insert into public.vessel_company_links (vessel_id, company_id, role, valid_from, source) values');
push(values(vesselLinks.map((l) => `(${q(l.vessel_id)}, ${q(l.company_id)}, ${q(l.role)}, '2020-01-01', ${q(SOURCE)})`)));
push('');
push('insert into public.company_links (company_a, company_b, link_type, evidence, source) values');
push(values(companyLinks.map((l) => `(${q(l.a.id)}, ${q(l.b.id)}, ${q(l.type)}, ${q(l.evidence)}, ${q(SOURCE)})`)));
push('');
push('insert into public.events (gfw_event_id, vessel_id, type, start_at, end_at, duration_h, lat, lon, zone, zone_name, flag_code, other_vessel_id, confidence, details, source) values');
push(values(events.map((e) =>
  `(${q(e.gfw_event_id)}, ${q(e.vessel_id)}, ${q(e.type)}, ${ts(e.start)}, ${ts(e.end)}, ${n(e.duration_h)}, ${n(e.lat)}, ${n(e.lon)}, ${q(e.zone)}, ${q(e.zone_name)}, ${q(e.flag_code)}, ${q(e.other_vessel_id)}, ${q(e.confidence)}, ${json(e.details)}, ${q(SOURCE)})`)));
push('');
push('commit;');
push('refresh materialized view public.ranking_stats;');

writeFileSync(OUT, lines.join('\n') + '\n', 'utf8');
console.log(`seed.sql: ${flags.length} flags, ${vessels.length} vessels, ${companies.length} companies, ${events.length} events`);
