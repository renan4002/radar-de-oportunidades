-- =============================================================================
-- Radar de Oportunidades — Migration 0004: Primeiro produto real de afiliado
-- =============================================================================
-- Link de afiliado preservado exatamente como fornecido:
--   https://go.hotmart.com/D109105826B
--
-- ATENÇÃO: name, description, image_url e price são PROVISÓRIOS e devem ser
-- confirmados pelo proprietário antes da divulgação pública. O marcador
-- is_provisional = true sinaliza esse estado na aplicação e no painel /admin.
--
-- Quando editar este cadastro, mantenha em sincronia o arquivo
-- src/lib/firstAffiliateProduct.js (usado como bootstrap antes das migrations).
-- =============================================================================

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_provisional boolean NOT NULL DEFAULT false;

INSERT INTO public.products (
  id,
  platform_id,
  name,
  slug,
  description,
  image_url,
  price,
  original_price,
  affiliate_url,
  publication_status,
  availability_status,
  featured,
  is_provisional,
  last_checked_at
)
VALUES (
  'a1000000-0000-4000-8000-000000000001',
  (SELECT id FROM public.platforms WHERE slug = 'hotmart' LIMIT 1),
  '[PROVISÓRIO] Produto Hotmart D109105826B — preencher nome',
  'hotmart-d109105826b',
  '[PROVISÓRIO — PREENCHER] Primeiro cadastro real de afiliado criado a partir do link https://go.hotmart.com/D109105826B.' || E'\n\n' ||
  'Nome, descrição editorial, imagem e preço ainda não foram confirmados pelo proprietário. ' ||
  'O valor de R$ 19,90 foi observado na página de destino e precisa de confirmação antes da divulgação. ' ||
  'Atualize estes campos no painel /admin/produtos ou no SQL Editor do Supabase e desmarque "Dados provisórios" quando tudo estiver conferido.',
  NULL,
  19.90,
  NULL,
  'https://go.hotmart.com/D109105826B',
  'published',
  'available',
  false,
  true,
  now()
)
ON CONFLICT (slug) DO NOTHING;
