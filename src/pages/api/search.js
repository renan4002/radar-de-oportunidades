import { jsonResponse } from '../../lib/auth.js';
import { fetchPublicCatalog } from '../../lib/catalog.js';
import { getRuntimeEnv } from '../../lib/env.js';
import { parseCatalogParams } from '../../lib/validation.js';

const MIN_QUERY_LENGTH = 2;
const MAX_SUGGESTIONS = 5;

/**
 * Endpoint público de sugestões para a barra de pesquisa do cabeçalho.
 * Consulta `public.products` (somente publicados, via chave publishable + RLS)
 * com os mesmos critérios de relevância do catálogo.
 */
export async function GET(context) {
  const url = new URL(context.request.url);
  const params = parseCatalogParams(url.searchParams);
  const q = params.q.trim();

  if (q.length < MIN_QUERY_LENGTH) {
    return jsonResponse({ items: [], total: 0, q });
  }

  const env = await getRuntimeEnv();
  const result = await fetchPublicCatalog(env, {
    ...params,
    q,
    sort: 'relevancia',
    page: 1,
    pageSize: MAX_SUGGESTIONS,
  });

  if (result.status === 'error') {
    return jsonResponse({ items: [], total: 0, q, error: result.error }, 503);
  }

  const items = (result.items || []).slice(0, MAX_SUGGESTIONS).map((item) => ({
    slug: item.slug,
    name: item.name,
    price: item.price,
    image_url: item.image_url || null,
    is_provisional: Boolean(item.is_provisional),
    availability_status: item.availability_status,
    publication_status: item.publication_status,
    platform: item.platform?.name || 'Hotmart',
  }));

  return jsonResponse({ items, total: result.total || 0, q });
}
