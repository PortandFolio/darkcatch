// Every fact in one CSV file (open data export).
import type { APIRoute } from 'astro';
import { factsCsv } from '../../lib/csv';
import { loadData } from '../../lib/data';

export const GET: APIRoute = async ({ site }) => {
  const ds = await loadData();
  return new Response(factsCsv(ds, ds.events, site ?? new URL('https://darkcatch.org')), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
  });
};
