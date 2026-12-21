-- =============================================================================
-- Radar de Oportunidades — Migration 0001: Schema inicial
-- =============================================================================
-- Compatível com Supabase PostgreSQL 15+
-- Execute em ordem numérica: 0001 -> 0002 -> 0003
-- =============================================================================

-- Extensão para buscas textuais tolerantes (opcional, já disponível no Supabase)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- -----------------------------------------------------------------------------
-- Função utilitária: atualização automática de updated_at
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- Tabela: platforms (plataformas de afiliados; Hotmart inicial)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platforms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  website text NOT NULL CHECK (website ~ '^https://'),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Plataforma inicial obrigatória: Hotmart
INSERT INTO public.platforms (name, slug, website)
VALUES ('Hotmart', 'hotmart', 'https://www.hotmart.com')
ON CONFLICT (slug) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Tabela: categories (categorias editoriais do catálogo)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 600),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_categories_slug ON public.categories (slug);
CREATE INDEX IF NOT EXISTS idx_categories_name ON public.categories (name);

-- -----------------------------------------------------------------------------
-- Tabela: products (catálogo de produtos digitais divulgados como afiliado)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_id uuid REFERENCES public.platforms(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 160),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 6000),
  image_url text CHECK (image_url IS NULL OR image_url = '' OR image_url ~ '^https://'),
  price numeric(12, 2) NOT NULL CHECK (price >= 0 AND price <= 999999.99),
  original_price numeric(12, 2) CHECK (original_price IS NULL OR (original_price >= 0 AND original_price <= 999999.99)),
  affiliate_url text NOT NULL CHECK (affiliate_url ~ '^https://'),
  publication_status text NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'published', 'archived')),
  availability_status text NOT NULL DEFAULT 'pending_verification'
    CHECK (availability_status IN ('available', 'unavailable', 'pending_verification')),
  featured boolean NOT NULL DEFAULT false,
  last_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Associa Hotmart como plataforma padrão se platform_id não for informado
CREATE OR REPLACE FUNCTION public.assign_default_platform()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.platform_id IS NULL THEN
    SELECT id INTO NEW.platform_id
    FROM public.platforms
    WHERE slug = 'hotmart'
    LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_default_platform ON public.products;
CREATE TRIGGER trg_products_default_platform
  BEFORE INSERT ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_default_platform();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_products_slug ON public.products (slug);
CREATE INDEX IF NOT EXISTS idx_products_pub_avail ON public.products (publication_status, availability_status);
CREATE INDEX IF NOT EXISTS idx_products_featured_created ON public.products (featured, created_at DESC)
  WHERE publication_status = 'published';
CREATE INDEX IF NOT EXISTS idx_products_price_published ON public.products (price)
  WHERE publication_status = 'published';
CREATE INDEX IF NOT EXISTS idx_products_platform ON public.products (platform_id);
CREATE INDEX IF NOT EXISTS idx_products_name_trgm ON public.products USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_desc_trgm ON public.products USING gin (description gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- Tabela: product_categories (relacionamento N:N entre produtos e categorias)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_categories (
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_product_categories_category ON public.product_categories (category_id);

-- -----------------------------------------------------------------------------
-- Tabela: click_events (rastreamento anônimo de cliques em /go/[slug])
-- -----------------------------------------------------------------------------
-- Não armazena IP, User-Agent completo, cookies ou dados pessoais dos visitantes.
CREATE TABLE IF NOT EXISTS public.click_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  source text CHECK (source IS NULL OR char_length(source) <= 100),
  campaign text CHECK (campaign IS NULL OR char_length(campaign) <= 120),
  medium text CHECK (medium IS NULL OR char_length(medium) <= 100),
  clicked_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_click_events_product_date ON public.click_events (product_id, clicked_at DESC);
CREATE INDEX IF NOT EXISTS idx_click_events_date ON public.click_events (clicked_at DESC);

-- -----------------------------------------------------------------------------
-- Tabela: admin_users (lista explícita de administradores autorizados)
-- -----------------------------------------------------------------------------
-- Nenhum cadastro público pode inserir aqui. Apenas o proprietário do projeto
-- adiciona usuários autorizados diretamente no SQL Editor do Supabase.
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'owner')),
  created_at timestamptz NOT NULL DEFAULT now()
);
