// Facts of the last MAP_WINDOW_MONTHS months that have a position, for the map.
// Properties are short to keep the file small: i fact id, v vessel id, n vessel name, t type, d start (UTC).
import type { APIRoute } from 'astro';
import { MAP_WINDOW_MONTHS } from '../../config';
import { loadData, monthsAgo } from '../../lib/data';

const round = (n: number) => Math.round(n * 1000) / 1000;

export const GET: APIRoute = async () => {
  const ds = await loadData();
  const since = monthsAgo(ds.builtAt, MAP_WINDOW_MONTHS).toISOString();
  const features = ds.events
    .filter((e) => e.start_at >= since && e.lat !== null && e.lon !== null)
    .map((e) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [round(e.lon as number), round(e.lat as number)] },
      properties: { i: e.id, v: e.vessel_id, n: ds.vesselById.get(e.vessel_id)?.name ?? '', t: e.type, d: e.start_at },
    }));
  return new Response(JSON.stringify({ type: 'FeatureCollection', features }), {
    headers: { 'Content-Type': 'application/geo+json; charset=utf-8' },
  });
};
