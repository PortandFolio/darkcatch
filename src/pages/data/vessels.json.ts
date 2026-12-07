// Search index for the vessel list (filtered in the browser).
import type { APIRoute } from 'astro';
import { loadData, sortedVessels } from '../../lib/data';
import { buildIndex } from '../../lib/search-index';

export const GET: APIRoute = async () => {
  const ds = await loadData();
  return new Response(JSON.stringify(buildIndex(ds, sortedVessels(ds))), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
