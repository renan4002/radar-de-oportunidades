import { DEFAULT_PAGE_SIZE } from './constants.js';
import { createPublicSupabaseClient, isSchemaMissingError } from './supabase.js';
import { sanitizeSearchTerm } from './security.js';
import { getFirstAffiliateProduct } from './firstAffiliateProduct.js';

/**
 * Normaliza texto para comparação sem acentos e em minúsculas.
 */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Motor puro de filtro, ordenação e paginação do catálogo.
 * Usado diretamente no servidor e nos testes automatizados para garantir
 * comportamento idêntico e previsível.
 */
export function filterSortPaginateProducts(products, options = {}) {
  const {
    q = '',
    category = '',
    minPrice = null,
    maxPrice = null,
    sort = 'relevancia',
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE,
    includeUnpublished = false,
  } = options;

  const normalizedQuery = normalizeText(q).trim();
  const terms = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];
  const normalizedCategory = String(category ?? '').trim().toLowerCase();

  let list = Array.isArray(products) ? [...products] : [];

  // 1. Filtro de publicação (visitantes veem apenas published)
  if (!includeUnpublished) {
    list = list.filter((item) => item?.publication_status === 'published');
  }

  // 2. Filtro de categoria (aceita array de categorias vinculadas)
  if (normalizedCategory) {
    list = list.filter((item) =>
      Array.isArray(item.categories) &&
      item.categories.some((cat) => String(cat?.slug ?? '').toLowerCase() === normalizedCategory)
    );
  }

  // 3. Filtro de preço mínimo e máximo
  if (minPrice !== null && Number.isFinite(Number(minPrice))) {
    const min = Number(minPrice);
    list = list.filter((item) => Number(item.price) >= min);
  }
  if (maxPrice !== null && Number.isFinite(Number(maxPrice))) {
    const max = Number(maxPrice);
    list = list.filter((item) => Number(item.price) <= max);
  }

  // 4. Pesquisa por nome e descrição + pontuação de relevância
  const scored = [];
  for (const item of list) {
    if (terms.length === 0) {
      scored.push({ item, score: item.featured ? 10 : 0 });
      continue;
    }

    const nameText = normalizeText(item.name);
    const descText = normalizeText(item.description);
    const combined = `${nameText} ${descText}`;

    const matchesAll = terms.every((term) => combined.includes(term));
    if (!matchesAll) continue;

    let score = item.featured ? 5 : 0;
    for (const term of terms) {
      if (nameText === term) score += 20;
      else if (nameText.includes(term)) score += 10;
      if (descText.includes(term)) score += 3;
    }
    scored.push({ item, score });
  }

  // 5. Ordenação
  scored.sort((a, b) => {
    const priceA = Number(a.item.price);
    const priceB = Number(b.item.price);
    const dateA = new Date(a.item.created_at || 0).getTime();
    const dateB = new Date(b.item.created_at || 0).getTime();

    switch (sort) {
      case 'preco_asc':
        return priceA - priceB || dateB - dateA;
      case 'preco_desc':
        return priceB - priceA || dateB - dateA;
      case 'recentes':
        return dateB - dateA;
      case 'relevancia':
      default:
        return (
          b.score - a.score ||
          Number(Boolean(b.item.featured)) - Number(Boolean(a.item.featured)) ||
          dateB - dateA
        );
    }
  });

  const sortedItems = scored.map((entry) => entry.item);
  const total = sortedItems.length;
  const safePageSize = Math.max(1, Math.min(Number(pageSize) || DEFAULT_PAGE_SIZE, 48));
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const currentPage = Math.max(1, Math.min(Number(page) || 1, totalPages));
  const start = (currentPage - 1) * safePageSize;
  const items = sortedItems.slice(start, start + safePageSize);

  return {
    items,
    total,
    page: currentPage,
    pageSize: safePageSize,
    totalPages,
    hasPrev: currentPage > 1,
    hasNext: currentPage < totalPages,
  };
}

/**
 * Extrai termos de busca a partir da frase digitada pelo visitante, removendo
 * pontuação e caracteres especiais. Mantém no máximo 6 palavras.
 */
export function extractRawSearchTerms(raw, maxTerms = 6) {
  const sanitized = sanitizeSearchTerm(raw);
  if (!sanitized) return [];

  return sanitized
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, maxTerms)
    .map((term) => term.slice(0, 60))
    .filter(Boolean);
}

/**
 * Termos normalizados (sem acentos e em minúsculas) usados na pontuação final.
 */
export function extractSearchTerms(raw, maxTerms = 6) {
  return extractRawSearchTerms(raw, maxTerms).map(normalizeText);
}

/**
 * Monta o filtro `.or()` do PostgREST para pré-selecionar no banco os produtos
 * publicados que contenham pelo menos um dos termos ASCII informados.
 *
 * Termos digitados com acento ficam apenas para a pontuação final em
 * `filterSortPaginateProducts`, que compara sem acentos (ILIKE não remove acentos).
 * Assim "maes solteiras" e "mães solteiras" funcionam da mesma forma.
 */
export function buildSearchOrFilter(raw) {
  const clauses = [];

  for (const term of extractRawSearchTerms(raw)) {
    if (!/^[\x20-\x7e]+$/.test(term)) continue;
    const safe = normalizeText(term).replace(/[().,:;*"'\\%_]/g, '').trim();
    if (!safe) continue;
    clauses.push(`name.ilike.%${safe}%`, `description.ilike.%${safe}%`);
  }

  return clauses.join(',');
}

/**
 * Converte linha retornada pelo PostgREST com joins em objeto de domínio limpo.
 */
export function normalizeProductRow(row) {
  if (!row) return null;

  const categories = Array.isArray(row.product_categories)
    ? row.product_categories
        .map((rel) => rel?.categories)
        .filter(Boolean)
        .sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR'))
    : Array.isArray(row.categories)
      ? row.categories
      : [];

  return {
    id: row.id,
    platform_id: row.platform_id ?? null,
    platform: row.platforms ?? row.platform ?? { name: 'Hotmart', slug: 'hotmart', website: 'https://www.hotmart.com' },
    name: row.name,
    slug: row.slug,
    description: row.description ?? '',
    image_url: row.image_url || null,
    price: Number(row.price),
    original_price:
      row.original_price !== null && row.original_price !== undefined
        ? Number(row.original_price)
        : null,
    affiliate_url: row.affiliate_url ?? '',
    publication_status: row.publication_status,
    availability_status: row.availability_status,
    featured: Boolean(row.featured),
    is_provisional: Boolean(row.is_provisional),
    last_checked_at: row.last_checked_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    categories,
  };
}

const PUBLIC_PRODUCT_SELECT = `
  id,
  platform_id,
  name,
  slug,
  description,
  image_url,
  price,
  original_price,
  publication_status,
  availability_status,
  featured,
  is_provisional,
  last_checked_at,
  created_at,
  updated_at,
  platforms ( id, name, slug, website ),
  product_categories ( categories ( id, name, slug, description ) )
`;

const BOOTSTRAP_NOTICE =
  'Exibindo o primeiro cadastro real de afiliado em modo provisório (bootstrap local), ' +
  'porque o Supabase ainda não está configurado ou as migrations SQL não foram aplicadas. ' +
  'Execute as migrations 0001 a 0004 no SQL Editor do Supabase para ler e administrar ' +
  'este registro diretamente do banco de dados.';

function buildBootstrapCatalogResult(params) {
  const result = filterSortPaginateProducts([getFirstAffiliateProduct()], {
    ...params,
    includeUnpublished: false,
  });
  return {
    status: 'bootstrap',
    categories: [],
    ...result,
    error: BOOTSTRAP_NOTICE,
  };
}

/**
 * Busca categorias públicas com contagem opcional de produtos publicados.
 */
export async function fetchPublicCategories(env) {
  const supabase = createPublicSupabaseClient(env);
  if (!supabase) {
    return { status: 'unconfigured', categories: [], error: 'Supabase não configurado.' };
  }

  try {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, slug, description, created_at')
      .order('name', { ascending: true });

    if (error) {
      return {
        status: isSchemaMissingError(error) ? 'schema_missing' : 'error',
        categories: [],
        error: isSchemaMissingError(error)
          ? 'As tabelas do banco ainda não foram criadas.'
          : 'Não foi possível carregar as categorias.',
      };
    }

    return { status: 'ok', categories: data || [], error: null };
  } catch {
    return {
      status: 'error',
      categories: [],
      error: 'Falha de conexão com o banco de dados.',
    };
  }
}

/**
 * Busca dados para a página inicial (destaques, recentes e categorias).
 */
export async function fetchHomeData(env) {
  const supabase = createPublicSupabaseClient(env);
  if (!supabase) {
    return {
      status: 'bootstrap',
      featured: [],
      recent: [getFirstAffiliateProduct()],
      categories: [],
      error: BOOTSTRAP_NOTICE,
    };
  }

  try {
    const [featuredRes, recentRes, categoriesRes] = await Promise.all([
      supabase
        .from('products')
        .select(PUBLIC_PRODUCT_SELECT)
        .eq('publication_status', 'published')
        .eq('featured', true)
        .order('created_at', { ascending: false })
        .limit(6),
      supabase
        .from('products')
        .select(PUBLIC_PRODUCT_SELECT)
        .eq('publication_status', 'published')
        .order('created_at', { ascending: false })
        .limit(6),
      supabase
        .from('categories')
        .select('id, name, slug, description, created_at')
        .order('name', { ascending: true }),
    ]);

    const firstError = featuredRes.error || recentRes.error || categoriesRes.error;
    if (firstError) {
      if (isSchemaMissingError(firstError)) {
        return {
          status: 'bootstrap',
          featured: [],
          recent: [getFirstAffiliateProduct()],
          categories: [],
          error: BOOTSTRAP_NOTICE,
        };
      }
      return {
        status: 'error',
        featured: [],
        recent: [],
        categories: [],
        error: 'Não foi possível consultar o catálogo no momento.',
      };
    }

    return {
      status: 'ok',
      featured: (featuredRes.data || []).map(normalizeProductRow),
      recent: (recentRes.data || []).map(normalizeProductRow),
      categories: categoriesRes.data || [],
      error: null,
    };
  } catch {
    return {
      status: 'error',
      featured: [],
      recent: [],
      categories: [],
      error: 'Falha de conexão com o banco de dados.',
    };
  }
}

/**
 * Consulta catálogo público com pesquisa, filtros combinados, ordenação e paginação.
 * Nota: não retorna `affiliate_url` diretamente nas páginas públicas de listagem.
 */
export async function fetchPublicCatalog(env, params) {
  const supabase = createPublicSupabaseClient(env);
  if (!supabase) {
    return buildBootstrapCatalogResult(params);
  }

  try {
    let query = supabase
      .from('products')
      .select(PUBLIC_PRODUCT_SELECT)
      .eq('publication_status', 'published');

    const searchFilter = buildSearchOrFilter(params.q);
    if (searchFilter) {
      query = query.or(searchFilter);
    }
    if (params.minPrice !== null) {
      query = query.gte('price', params.minPrice);
    }
    if (params.maxPrice !== null) {
      query = query.lte('price', params.maxPrice);
    }

    const [productsRes, categoriesRes] = await Promise.all([
      query.limit(500),
      supabase
        .from('categories')
        .select('id, name, slug, description, created_at')
        .order('name', { ascending: true }),
    ]);

    const err = productsRes.error || categoriesRes.error;
    if (err) {
      if (isSchemaMissingError(err)) {
        return buildBootstrapCatalogResult(params);
      }
      return {
        status: 'error',
        items: [],
        categories: [],
        total: 0,
        page: 1,
        pageSize: params.pageSize || DEFAULT_PAGE_SIZE,
        totalPages: 1,
        hasPrev: false,
        hasNext: false,
        error: 'Não foi possível carregar os produtos do catálogo.',
      };
    }

    const normalized = (productsRes.data || []).map(normalizeProductRow);
    const result = filterSortPaginateProducts(normalized, {
      q: params.q,
      category: params.category,
      minPrice: params.minPrice,
      maxPrice: params.maxPrice,
      sort: params.sort,
      page: params.page,
      pageSize: params.pageSize,
      includeUnpublished: false,
    });

    return {
      status: 'ok',
      categories: categoriesRes.data || [],
      ...result,
      error: null,
    };
  } catch {
    return {
      status: 'error',
      items: [],
      categories: [],
      total: 0,
      page: 1,
      pageSize: params.pageSize || DEFAULT_PAGE_SIZE,
      totalPages: 1,
      hasPrev: false,
      hasNext: false,
      error: 'Falha de conexão com o banco de dados.',
    };
  }
}

/**
 * Busca um único produto publicado pelo slug.
 */
export async function fetchPublicProductBySlug(env, slug) {
  const supabase = createPublicSupabaseClient(env);
  if (!supabase) {
    return slug === getFirstAffiliateProduct().slug
      ? { status: 'bootstrap', product: getFirstAffiliateProduct(), error: BOOTSTRAP_NOTICE }
      : { status: 'not_found', product: null, error: null };
  }

  try {
    const { data, error } = await supabase
      .from('products')
      .select(PUBLIC_PRODUCT_SELECT)
      .eq('slug', slug)
      .eq('publication_status', 'published')
      .maybeSingle();

    if (error) {
      if (isSchemaMissingError(error)) {
        return slug === getFirstAffiliateProduct().slug
          ? { status: 'bootstrap', product: getFirstAffiliateProduct(), error: BOOTSTRAP_NOTICE }
          : { status: 'not_found', product: null, error: null };
      }
      return {
        status: 'error',
        product: null,
        error: 'Erro ao consultar este produto.',
      };
    }

    if (!data) {
      return { status: 'not_found', product: null, error: null };
    }

    return { status: 'ok', product: normalizeProductRow(data), error: null };
  } catch {
    return { status: 'error', product: null, error: 'Falha de conexão com o banco de dados.' };
  }
}

/**
 * Busca lista mínima para sitemap.xml.
 */
export async function fetchSitemapEntries(env) {
  const bootstrap = getFirstAffiliateProduct();
  const supabase = createPublicSupabaseClient(env);
  if (!supabase) {
    return {
      products: [{ slug: bootstrap.slug, updated_at: bootstrap.updated_at }],
      categories: [],
    };
  }

  try {
    const [productsRes, categoriesRes] = await Promise.all([
      supabase
        .from('products')
        .select('slug, updated_at')
        .eq('publication_status', 'published')
        .order('updated_at', { ascending: false })
        .limit(1000),
      supabase
        .from('categories')
        .select('slug, created_at')
        .order('name', { ascending: true })
        .limit(200),
    ]);

    const products = isSchemaMissingError(productsRes.error)
      ? [{ slug: bootstrap.slug, updated_at: bootstrap.updated_at }]
      : productsRes.error
        ? []
        : productsRes.data || [];

    return {
      products,
      categories: categoriesRes.error ? [] : categoriesRes.data || [],
    };
  } catch {
    return { products: [], categories: [] };
  }
}
