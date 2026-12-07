// @ts-check
import { defineConfig } from 'astro/config';

// SITE_URL is set on Netlify once the final domain is chosen.
export default defineConfig({
  site: process.env.SITE_URL || 'https://darkcatch.org',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
