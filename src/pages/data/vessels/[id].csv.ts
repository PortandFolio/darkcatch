// Evidence file for one vessel: every fact with UTC times, coordinates and sources.
import type { APIRoute, GetStaticPaths } from 'astro';
import { factsCsv } from '../../../lib/csv';
import { loadData, vesselEvents } from '../../../lib/data';

export const getStaticPaths: GetStaticPaths = async () => {
  const ds = await loadData();
  return ds.vessels.map((v) => ({ params: { id: v.id } }));
};

export const GET: APIRoute = async ({ params, site }) => {
  const ds = await loadData();
  const id = params.id as string;
  return new Response(factsCsv(ds, vesselEvents(ds, id), site ?? new URL('https://darkcatch.org')), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
  });
};
