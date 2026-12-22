import { getRuntimeEnv } from '../../lib/env.js';
import {
  createPublicSupabaseClient,
  createServiceSupabaseClient,
  isSchemaMissingError,
} from '../../lib/supabase.js';
import { parseAllowedAffiliateHosts } from '../../lib/security.js';
import { resolveAffiliateRedirect } from '../../lib/redirect.js';
import { getFirstAffiliateProduct } from '../../lib/firstAffiliateProduct.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderErrorPage(result) {
  const backHref = result.productSlug
    ? `/produto/${encodeURIComponent(result.productSlug)}`
    : '/catalogo';
  const backLabel = result.productSlug
    ? 'Voltar à página do produto'
    : 'Explorar o catálogo';

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(result.title)} — Radar de Oportunidades</title>
  <style>
    body {
      margin: 0;
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 1.5rem;
      background: #F5F2EA;
      color: #292D2A;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      line-height: 1.6;
    }
    main {
      max-width: 32rem;
      width: 100%;
      background: #FFFFFF;
      border: 1px solid #D9DDD3;
      border-top: 3px solid #B99C72;
      border-radius: 8px;
      padding: 2rem;
    }
    h1 {
      font-family: Georgia, serif;
      color: #343C38;
      margin: 0 0 0.75rem;
      font-size: 1.5rem;
    }
    p { color: #555B54; margin: 0 0 1.25rem; }
    a {
      display: inline-block;
      background: #343C38;
      color: #FFFFFF;
      text-decoration: none;
      padding: 0.65rem 1.2rem;
      border-radius: 4px;
      font-weight: 600;
      font-size: 0.94rem;
    }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(result.title)}</h1>
    <p>${escapeHtml(result.message)}</p>
    <a href="${escapeHtml(backHref)}">${escapeHtml(backLabel)}</a>
  </main>
</body>
</html>`;

  return new Response(html, {
    status: result.status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET({ params, url }) {
  const env = await getRuntimeEnv();
  const bootstrap = getFirstAffiliateProduct();

  const readClient = createServiceSupabaseClient(env) || createPublicSupabaseClient(env);
  const serviceClient = createServiceSupabaseClient(env);
  const allowedHosts = parseAllowedAffiliateHosts(env.ALLOWED_AFFILIATE_HOSTS);

  const result = await resolveAffiliateRedirect({
    slug: params.slug,
    searchParams: url.searchParams,
    allowedAffiliateHosts: allowedHosts,
    findProductBySlug: async (slug) => {
      if (!readClient) {
        return {
          product: slug === bootstrap.slug ? bootstrap : null,
          bootstrap: true,
        };
      }

      const { data, error } = await readClient
        .from('products')
        .select('id, name, slug, affiliate_url, publication_status, availability_status')
        .eq('slug', slug)
        .maybeSingle();

      if (error) {
        if (isSchemaMissingError(error) && slug === bootstrap.slug) {
          return { product: bootstrap, bootstrap: true };
        }
        return {
          error: isSchemaMissingError(error)
            ? 'As migrations SQL do banco ainda não foram aplicadas.'
            : 'Não foi possível consultar este produto no banco de dados.',
          code: isSchemaMissingError(error) ? 'schema_missing' : 'db_error',
        };
      }
      return { product: data };
    },
    recordClick: async ({ productId, utm }) => {
      // Antes das migrations não há tabela click_events; o clique não é registrado,
      // mas o redirecionamento para o link oficial continua funcionando.
      if (!readClient) return false;

      // Prefere chave secreta server-only se configurada; caso contrário usa
      // a RPC segura `record_product_click` (SECURITY DEFINER com validação de status).
      if (serviceClient) {
        const { error } = await serviceClient.from('click_events').insert({
          product_id: productId,
          source: utm.source,
          medium: utm.medium,
          campaign: utm.campaign,
        });
        return !error;
      }

      const { data, error } = await readClient.rpc('record_product_click', {
        p_product_id: productId,
        p_source: utm.source,
        p_medium: utm.medium,
        p_campaign: utm.campaign,
      });
      return !error && Boolean(data);
    },
  });

  if (!result.ok) {
    return renderErrorPage(result);
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: result.location,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  });
}
