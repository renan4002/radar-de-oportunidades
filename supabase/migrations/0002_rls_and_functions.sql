-- =============================================================================
-- Radar de Oportunidades — Migration 0002: RLS, Autorização Admin e RPCs
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helper seguro para verificar se o usuário autenticado é administrador
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- Ativar Row Level Security em TODAS as tabelas
-- -----------------------------------------------------------------------------
ALTER TABLE public.platforms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.click_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- Políticas: platforms
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "platforms_public_read" ON public.platforms;
CREATE POLICY "platforms_public_read"
  ON public.platforms
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "platforms_admin_insert" ON public.platforms;
CREATE POLICY "platforms_admin_insert"
  ON public.platforms
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "platforms_admin_update" ON public.platforms;
CREATE POLICY "platforms_admin_update"
  ON public.platforms
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "platforms_admin_delete" ON public.platforms;
CREATE POLICY "platforms_admin_delete"
  ON public.platforms
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- Políticas: categories
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "categories_public_read" ON public.categories;
CREATE POLICY "categories_public_read"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "categories_admin_insert" ON public.categories;
CREATE POLICY "categories_admin_insert"
  ON public.categories
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "categories_admin_update" ON public.categories;
CREATE POLICY "categories_admin_update"
  ON public.categories
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "categories_admin_delete" ON public.categories;
CREATE POLICY "categories_admin_delete"
  ON public.categories
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- Políticas: products
-- Visitantes anônimos e usuários não-admin veem SOMENTE produtos publicados.
-- Administradores autorizados podem ler, criar, editar e excluir tudo.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "products_public_read_published" ON public.products;
CREATE POLICY "products_public_read_published"
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (publication_status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "products_admin_insert" ON public.products;
CREATE POLICY "products_admin_insert"
  ON public.products
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "products_admin_update" ON public.products;
CREATE POLICY "products_admin_update"
  ON public.products
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "products_admin_delete" ON public.products;
CREATE POLICY "products_admin_delete"
  ON public.products
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- Políticas: product_categories
-- Visitantes veem apenas vínculos de produtos publicados.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "product_categories_public_read" ON public.product_categories;
CREATE POLICY "product_categories_public_read"
  ON public.product_categories
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = product_categories.product_id
        AND p.publication_status = 'published'
    )
  );

DROP POLICY IF EXISTS "product_categories_admin_insert" ON public.product_categories;
CREATE POLICY "product_categories_admin_insert"
  ON public.product_categories
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "product_categories_admin_delete" ON public.product_categories;
CREATE POLICY "product_categories_admin_delete"
  ON public.product_categories
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- Políticas: click_events
-- Nenhuma leitura pública. Inserção controlada pela RPC record_product_click
-- ou pela chave secreta exclusivamente no servidor.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "click_events_admin_read" ON public.click_events;
CREATE POLICY "click_events_admin_read"
  ON public.click_events
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "click_events_admin_delete" ON public.click_events;
CREATE POLICY "click_events_admin_delete"
  ON public.click_events
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- Políticas: admin_users
-- Cada usuário pode consultar apenas seu próprio registro de permissão.
-- Nenhuma escrita via API pública ou autenticada comum (apenas DB owner / SQL).
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "admin_users_read_self" ON public.admin_users;
CREATE POLICY "admin_users_read_self"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- RPC segura para registro anônimo de clique em /go/[slug]
-- Garante no banco que o produto existe, está publicado e disponível.
-- Não aceita URL arbitrária nem registra dados pessoais do visitante.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_product_click(
  p_product_id uuid,
  p_source text DEFAULT NULL,
  p_medium text DEFAULT NULL,
  p_campaign text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_valid boolean;
  v_source text;
  v_medium text;
  v_campaign text;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.products
    WHERE id = p_product_id
      AND publication_status = 'published'
      AND availability_status = 'available'
  ) INTO v_valid;

  IF NOT v_valid THEN
    RETURN false;
  END IF;

  v_source := NULLIF(left(btrim(COALESCE(p_source, '')), 100), '');
  v_medium := NULLIF(left(btrim(COALESCE(p_medium, '')), 100), '');
  v_campaign := NULLIF(left(btrim(COALESCE(p_campaign, '')), 120), '');

  INSERT INTO public.click_events (product_id, source, medium, campaign)
  VALUES (p_product_id, v_source, v_medium, v_campaign);

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.record_product_click(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_product_click(uuid, text, text, text) TO anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- RPC segura para estatísticas resumidas no painel administrativo
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_click_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso negado: privilégios administrativos necessários.'
      USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'total_clicks', (SELECT count(*) FROM public.click_events),
    'clicks_last_7d', (
      SELECT count(*) FROM public.click_events
      WHERE clicked_at >= now() - interval '7 days'
    ),
    'clicks_last_30d', (
      SELECT count(*) FROM public.click_events
      WHERE clicked_at >= now() - interval '30 days'
    ),
    'top_products', COALESCE((
      SELECT jsonb_agg(row_data)
      FROM (
        SELECT
          p.id,
          p.name,
          p.slug,
          p.publication_status,
          p.availability_status,
          count(c.id)::int AS click_count,
          max(c.clicked_at) AS last_click_at
        FROM public.products p
        LEFT JOIN public.click_events c ON c.product_id = p.id
        GROUP BY p.id
        ORDER BY click_count DESC, p.created_at DESC
        LIMIT 10
      ) AS row_data
    ), '[]'::jsonb),
    'top_sources', COALESCE((
      SELECT jsonb_agg(src_data)
      FROM (
        SELECT
          COALESCE(source, 'direto') AS source,
          count(*)::int AS click_count
        FROM public.click_events
        GROUP BY COALESCE(source, 'direto')
        ORDER BY click_count DESC
        LIMIT 6
      ) AS src_data
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_click_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_click_stats() TO authenticated, service_role;
