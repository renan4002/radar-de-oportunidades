import { getRuntimeEnv } from '../lib/env.js';
import { fetchSitemapEntries } from '../lib/catalog.js';

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET({ site }) {
  const env = await getRuntimeEnv();
  const baseUrl = (env.PUBLIC_SITE_URL || site?.toString() || 'http://localhost:4321').replace(/\/$/, '');
  const { products, categories } = await fetchSitemapEntries(env);

  const staticPaths = ['/', '/catalogo', '/sobre', '/privacidade', '/afiliados'];

  const urls = [
    ...staticPaths.map((p) => ({
      loc: `${baseUrl}${p}`,
      lastmod: null,
    })),
    ...categories.map((cat) => ({
      loc: `${baseUrl}/categoria/${encodeURIComponent(cat.slug)}`,
      lastmod: cat.created_at ? new Date(cat.created_at).toISOString().split('T')[0] : null,
    })),
    ...products.map((prod) => ({
      loc: `${baseUrl}/produto/${encodeURIComponent(prod.slug)}`,
      lastmod: prod.updated_at ? new Date(prod.updated_at).toISOString().split('T')[0] : null,
    })),
  ];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (entry) =>
      `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${
        entry.lastmod ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : ''
      }\n  </url>`
  )
  .join('\n')}
</urlset>`;

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
