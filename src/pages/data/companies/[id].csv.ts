// Evidence file for one company: every fact of its documented fleet, with the role and the company source.
import type { APIRoute, GetStaticPaths } from 'astro';
import { companyFactsCsv } from '../../../lib/csv';
import { loadData } from '../../../lib/data';

export const getStaticPaths: GetStaticPaths = async () => {
  const ds = await loadData();
  return ds.companies.map((c) => ({ params: { id: c.id } }));
};

export const GET: APIRoute = async ({ params, site }) => {
  const ds = await loadData();
  const company = ds.companyById.get(params.id as string);
  if (!company) return new Response('Not found', { status: 404 });
  return new Response(companyFactsCsv(ds, company, site ?? new URL('https://darkcatch.org')), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
  });
};
