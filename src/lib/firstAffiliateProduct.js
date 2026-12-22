/**
 * Primeiro cadastro real de afiliado Hotmart.
 *
 * Este objeto é a contraparte em JavaScript de
 * `supabase/migrations/0004_first_affiliate_product.sql` e é usado SOMENTE como
 * bootstrap local enquanto as migrations do Supabase não tiverem sido aplicadas
 * (`unconfigured` ou `schema_missing`). Depois que a migration 0004 for
 * executada, o mesmo registro passa a ser lido diretamente da tabela
 * `public.products`, com o mesmo `id`, `slug` e `affiliate_url`.
 *
 * O link de afiliado é preservado exatamente como fornecido.
 * Os campos editoriais são provisórios e claramente sinalizados por
 * `is_provisional = true`. Não edite apenas este arquivo: mantenha os dois
 * lugares sincronizados (ou edite o registro no Supabase após a migração).
 */
export const FIRST_AFFILIATE_PRODUCT = Object.freeze({
  id: 'a1000000-0000-4000-8000-000000000001',
  platform_id: null,
  name: '[PROVISÓRIO] Produto Hotmart D109105826B — preencher nome',
  slug: 'hotmart-d109105826b',
  description:
    '[PROVISÓRIO — PREENCHER] Primeiro cadastro real de afiliado criado a partir do link https://go.hotmart.com/D109105826B.\n\n' +
    'Nome, descrição editorial, imagem e preço ainda não foram confirmados pelo proprietário. ' +
    'O valor de R$ 19,90 foi observado na página de destino e precisa de confirmação antes da divulgação. ' +
    'Atualize estes campos no painel /admin/produtos ou no SQL Editor do Supabase e desmarque "Dados provisórios" quando tudo estiver conferido.',
  image_url: null,
  price: 19.9,
  original_price: null,
  affiliate_url: 'https://go.hotmart.com/D109105826B',
  publication_status: 'published',
  availability_status: 'available',
  featured: false,
  is_provisional: true,
  last_checked_at: null,
  created_at: '2026-12-22T00:00:00.000Z',
  updated_at: '2026-12-22T00:00:00.000Z',
  platform: {
    id: null,
    name: 'Hotmart',
    slug: 'hotmart',
    website: 'https://www.hotmart.com',
  },
  categories: [],
});

/**
 * Retorna uma cópia independente do registro de bootstrap.
 */
export function getFirstAffiliateProduct() {
  return {
    ...FIRST_AFFILIATE_PRODUCT,
    platform: { ...FIRST_AFFILIATE_PRODUCT.platform },
    categories: [],
  };
}

/**
 * Situações em que o banco ainda não pode fornecer dados:
 * - Supabase sem configuração;
 * - migrations SQL ainda não aplicadas (PGRST205 / 42P01 / 42883).
 */
export function isBootstrapFallbackStatus(status) {
  return status === 'unconfigured' || status === 'schema_missing';
}
