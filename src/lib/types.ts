// Row shapes, as stored in Supabase (see supabase/migrations).

export const ALERT_TYPES = [
  'ais_gap',
  'encounter',
  'loitering',
  'sar_no_ais',
  'iuu_listing',
  'mpa_activity',
  'foreign_eez',
  'flag_hopping',
  'ais_spoofing',
  'night_lights',
  'port_detention',
  'sanction',
  'port_visit',
] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export const ZONES = ['high_seas', 'eez', 'mpa', 'port'] as const;
export type Zone = (typeof ZONES)[number];

export type Confidence = 'low' | 'medium' | 'high';
export type CompanyRole = 'owner' | 'operator' | 'manager' | 'other';

export interface Flag {
  code: string;
  name_en: string;
  is_demo: boolean;
}

export interface Vessel {
  id: string;
  gfw_id: string | null;
  imo: string | null;
  mmsi: string | null;
  name: string | null;
  callsign: string | null;
  flag_code: string | null;
  vessel_type: string | null;
  length_m: number | null;
  first_seen: string | null;
  last_seen: string | null;
  is_demo: boolean;
  updated_at: string;
}

export interface IdentityRecord {
  id: number;
  vessel_id: string;
  name: string | null;
  flag_code: string | null;
  valid_from: string | null;
  valid_to: string | null;
  source: string;
  source_url: string | null;
}

export interface Company {
  id: string;
  name: string;
  jurisdiction: string | null;
  registry_id: string | null;
  address: string | null;
  source: string;
  source_url: string | null;
  opencorporates_url: string | null;
  is_demo: boolean;
}

export interface VesselCompanyLink {
  id: number;
  vessel_id: string;
  company_id: string;
  role: CompanyRole;
  valid_from: string | null;
  valid_to: string | null;
  source: string;
  source_url: string | null;
}

export interface CompanyLink {
  id: number;
  company_a: string;
  company_b: string;
  link_type: string | null;
  evidence: string;
  source: string;
  source_url: string | null;
}

export interface VesselEvent {
  id: number;
  gfw_event_id: string | null;
  vessel_id: string;
  type: AlertType;
  start_at: string;
  end_at: string | null;
  duration_h: number | null;
  lat: number | null;
  lon: number | null;
  zone: Zone | null;
  zone_name: string | null;
  flag_code: string | null;
  other_vessel_id: string | null;
  confidence: Confidence | null;
  details: Record<string, unknown> | null;
  source: string;
  source_url: string | null;
  retrieved_at: string;
}

export interface FactCorrection {
  id: number;
  event_id: number | null;
  vessel_id: string | null;
  corrected_at: string;
  reason: string;
  previous: Record<string, unknown> | null;
  source: string;
}

export type RankingDimension = 'flag' | 'company' | 'owner';

export interface RankingStat {
  dimension: RankingDimension;
  period: string; // 'last12m' or a year, e.g. '2026'
  entity_id: string; // flag code or company id
  zone: string; // 'all' or a zone type
  active_vessels: number;
  ais_gaps: number;
  gap_hours: number;
  vessels_with_gaps: number;
}
