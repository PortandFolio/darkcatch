-- DarkCatch schema v1
-- Public, read-only data. Writes happen only through the service_role key
-- used by the ingestion job (GitHub Actions secret), never from the front end.

create table public.flags (
  code text primary key check (code ~ '^[A-Z]{3}$'),   -- ISO 3166-1 alpha-3 (XAA-XZZ reserved for demo data)
  name_en text not null,
  is_demo boolean not null default false
);

create table public.vessels (
  id uuid primary key default gen_random_uuid(),
  gfw_id text unique,
  imo text,
  mmsi text,
  name text,
  callsign text,
  flag_code text references public.flags(code),
  vessel_type text,
  length_m numeric,
  first_seen date,
  last_seen date,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);
create index vessels_imo_idx on public.vessels (imo);
create index vessels_mmsi_idx on public.vessels (mmsi);
create index vessels_flag_idx on public.vessels (flag_code);

create table public.vessel_identity_history (
  id bigserial primary key,
  vessel_id uuid not null references public.vessels(id) on delete cascade,
  name text,
  flag_code text,
  valid_from date,
  valid_to date,
  source text not null,
  source_url text
);
create index vessel_identity_history_vessel_idx on public.vessel_identity_history (vessel_id);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  jurisdiction text,
  registry_id text,
  address text,
  source text not null,
  source_url text,
  -- Page on opencorporates.com when data comes from OpenCorporates (ODbL: visible "from OpenCorporates" link)
  opencorporates_url text,
  is_demo boolean not null default false
);

create table public.vessel_company_links (
  id bigserial primary key,
  vessel_id uuid not null references public.vessels(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  role text not null check (role in ('owner','operator','manager','other')),
  valid_from date,
  valid_to date,
  source text not null,
  source_url text
);
create index vessel_company_links_vessel_idx on public.vessel_company_links (vessel_id);
create index vessel_company_links_company_idx on public.vessel_company_links (company_id);

create table public.company_links (
  id bigserial primary key,
  company_a uuid not null references public.companies(id) on delete cascade,
  company_b uuid not null references public.companies(id) on delete cascade,
  link_type text check (link_type in ('same_address','same_officer','parent','leak_record','other')),
  evidence text not null,
  source text not null,
  source_url text
);
create index company_links_a_idx on public.company_links (company_a);
create index company_links_b_idx on public.company_links (company_b);

create table public.events (
  id bigserial primary key,
  gfw_event_id text unique,
  vessel_id uuid not null references public.vessels(id) on delete cascade,
  type text not null check (type in (
    'ais_gap','encounter','loitering','port_visit','sar_no_ais','iuu_listing','mpa_activity',
    'foreign_eez','flag_hopping','ais_spoofing','night_lights','port_detention','sanction')),
  start_at timestamptz not null,
  end_at timestamptz,
  duration_h numeric,
  lat numeric,
  lon numeric,
  zone text check (zone in ('high_seas','eez','mpa','port')),   -- type of area, used by filters
  zone_name text,                                               -- display name of the area
  flag_code text references public.flags(code),                -- flag at the time of the event
  other_vessel_id uuid references public.vessels(id) on delete set null,
  confidence text check (confidence in ('low','medium','high')),
  details jsonb,
  source text not null,
  source_url text,
  retrieved_at timestamptz not null default now()
);
create index events_type_start_idx on public.events (type, start_at);
create index events_vessel_idx on public.events (vessel_id);
create index events_start_idx on public.events (start_at);

-- Every correction of a fact stays traceable (date, reason, previous value).
create table public.fact_corrections (
  id bigserial primary key,
  event_id bigint references public.events(id) on delete cascade,
  vessel_id uuid references public.vessels(id) on delete cascade,
  corrected_at timestamptz not null default now(),
  reason text not null,
  previous jsonb,
  source text not null
);
create index fact_corrections_vessel_idx on public.fact_corrections (vessel_id);

-- Row Level Security: everyone may read, nobody may write except service_role
-- (service_role bypasses RLS by design).
do $$
declare t text;
begin
  foreach t in array array[
    'flags','vessels','vessel_identity_history','companies','vessel_company_links',
    'company_links','events','fact_corrections']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "public read" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;
