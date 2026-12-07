// Land polygons for the map, from Natural Earth (public domain) via world-atlas, served by the site itself.
import type { APIRoute } from 'astro';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import land from 'world-atlas/land-110m.json';

type Position = number[];
type Ring = Position[];

/**
 * Polygons that cross the antimeridian (Russia, Fiji) jump from +180 to -180 between two points,
 * which a web map draws as a line across the whole world. Shift longitudes by 360 to keep each ring
 * continuous (MapLibre accepts longitudes beyond 180), then round to 2 decimals to keep the file small.
 */
function unwrapRing(ring: Ring): Ring {
  let prev: number | undefined;
  return ring.map(([lon, lat]) => {
    let x = lon;
    if (prev !== undefined) {
      while (x - prev > 180) x -= 360;
      while (prev - x > 180) x += 360;
    }
    prev = x;
    return [Math.round(x * 100) / 100, Math.round(lat * 100) / 100];
  });
}

export const GET: APIRoute = () => {
  const topology = land as unknown as Topology<{ land: GeometryCollection }>;
  const geojson = feature(topology, topology.objects.land);
  for (const f of geojson.features) {
    const g = f.geometry;
    if (g.type === 'Polygon') g.coordinates = g.coordinates.map(unwrapRing);
    else if (g.type === 'MultiPolygon') g.coordinates = g.coordinates.map((poly) => poly.map(unwrapRing));
  }
  return new Response(JSON.stringify(geojson), {
    headers: { 'Content-Type': 'application/geo+json; charset=utf-8' },
  });
};
