-- Ranking statistics, refreshed daily by the ingestion job.
--
-- One row per (dimension, period, entity, zone):
--   dimension  'flag' (flag at the time of the event), 'company' (operator / manager / other),
--              'owner' (registered owner, via vessel_company_links)
--   period     'last12m' (rolling 12 months) or a calendar year ('2026')
--   zone       'all', or a zone type ('high_seas', 'eez', 'mpa', 'port', 'unknown')
--
-- The index (AIS gaps per active vessel), the minimum fleet size and the sort order
-- are applied in src/lib/ranking.ts, where they are unit tested.
-- A vessel is "active" in a period when at least one event of any type is recorded for it.

create materialized view public.ranking_stats as
with periods as (
  select 'last12m'::text as period,
         date_trunc('day', now()) - interval '12 months' as p_start,
         date_trunc('day', now()) + interval '1 day' as p_end
  union all
  select y::text,
         make_timestamptz(y, 1, 1, 0, 0, 0, 'UTC'),
         make_timestamptz(y + 1, 1, 1, 0, 0, 0, 'UTC')
  from generate_series(2012, extract(year from now())::int) as y
),
ev as (
  select e.id as event_id, e.vessel_id, e.type, e.duration_h, e.start_at, e.zone,
         coalesce(e.flag_code, v.flag_code) as flag_code
  from public.events e
  join public.vessels v on v.id = e.vessel_id
),
attributed as (
  select 'flag'::text as dimension, ev.flag_code as entity_id,
         ev.event_id, ev.vessel_id, ev.type, ev.duration_h, ev.start_at, ev.zone
  from ev
  where ev.flag_code is not null
  union
  -- union (not union all): one event counts once per company, even with several roles
  select case when l.role = 'owner' then 'owner' else 'company' end,
         l.company_id::text,
         ev.event_id, ev.vessel_id, ev.type, ev.duration_h, ev.start_at, ev.zone
  from ev
  join public.vessel_company_links l
    on l.vessel_id = ev.vessel_id
   and (l.valid_from is null or ev.start_at >= l.valid_from)
   and (l.valid_to is null or ev.start_at < l.valid_to + 1)
)
select a.dimension,
       p.period,
       a.entity_id,
       case when grouping(a.zone) = 1 then 'all' else coalesce(a.zone, 'unknown') end as zone,
       count(distinct a.vessel_id)::int as active_vessels,
       count(*) filter (where a.type = 'ais_gap')::int as ais_gaps,
       coalesce(sum(a.duration_h) filter (where a.type = 'ais_gap'), 0)::numeric(12,1) as gap_hours,
       count(distinct a.vessel_id) filter (where a.type = 'ais_gap')::int as vessels_with_gaps
from attributed a
join periods p on a.start_at >= p.p_start and a.start_at < p.p_end
group by grouping sets ((a.dimension, p.period, a.entity_id, a.zone),
                        (a.dimension, p.period, a.entity_id));

create unique index ranking_stats_key on public.ranking_stats (dimension, period, entity_id, zone);

grant select on public.ranking_stats to anon, authenticated;

-- Called by the ingestion job (service_role) after each import.
create or replace function public.refresh_rankings()
returns void
language sql
security definer
set search_path = public
as $$
  refresh materialized view concurrently public.ranking_stats;
$$;

revoke all on function public.refresh_rankings() from public, anon, authenticated;
grant execute on function public.refresh_rankings() to service_role;
