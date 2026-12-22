import { STORAGE_BUCKET_NAME } from './constants.js';
import { normalizeProductRow } from './catalog.js';
import { isSchemaMissingError } from './supabase.js';

const ADMIN_PRODUCT_SELECT = `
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
  last_checked_at,
  created_at,
  updated_at,
  platforms ( id, name, slug, website ),
  product_categories ( categories ( id, name, slug, description ) )
`;

/**
 * Busca estatísticas de cliques e contadores de catálogo para o dashboard.
 */
export async function fetchAdminDashboard(supabase) {
  const [productsRes, categoriesRes, statsRes] = await Promise.all([
    supabase.from('products').select('id, publication_status, availability_status, featured'),
    supabase.from('categories').select('id', { count: 'exact', head: true }),
    supabase.rpc('get_admin_click_stats'),
  ]);

  const firstError = productsRes.error || categoriesRes.error;
  if (firstError) {
    return {
      ok: false,
      schemaMissing: isSchemaMissingError(firstError),
      error: firstError.message || 'Erro ao carregar dados do painel.',
    };
  }

  const allProducts = productsRes.data || [];
  const counts = {
    total: allProducts.length,
    published: allProducts.filter((p) => p.publication_status === 'published').length,
    draft: allProducts.filter((p) => p.publication_status === 'draft').length,
    archived: allProducts.filter((p) => p.publication_status === 'archived').length,
    available: allProducts.filter((p) => p.availability_status === 'available').length,
    unavailable: allProducts.filter((p) => p.availability_status === 'unavailable').length,
    pending_verification: allProducts.filter(
      (p) => p.availability_status === 'pending_verification'
    ).length,
    featured: allProducts.filter((p) => p.featured).length,
    categories: categoriesRes.count ?? 0,
  };

  let clickStats = {
    total_clicks: 0,
    clicks_last_7d: 0,
    clicks_last_30d: 0,
    top_products: [],
    top_sources: [],
  };

  if (!statsRes.error && statsRes.data) {
    clickStats = statsRes.data;
  }

  return { ok: true, counts, clickStats, statsWarning: statsRes.error?.message || null };
}

/**
 * Lista todos os produtos (draft, published e archived) para administração.
 */
export async function fetchAdminProducts(supabase, filters = {}) {
  let query = supabase
    .from('products')
    .select(ADMIN_PRODUCT_SELECT)
    .order('updated_at', { ascending: false });

  if (filters.status && ['draft', 'published', 'archived'].includes(filters.status)) {
    query = query.eq('publication_status', filters.status);
  }
  if (
    filters.availability &&
    ['available', 'unavailable', 'pending_verification'].includes(filters.availability)
  ) {
    query = query.eq('availability_status', filters.availability);
  }

  const { data, error } = await query;
  if (error) {
    return {
      ok: false,
      schemaMissing: isSchemaMissingError(error),
      products: [],
      error: error.message,
    };
  }

  let products = (data || []).map(normalizeProductRow);
  const q = String(filters.q || '').trim().toLowerCase();
  if (q) {
    products = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }

  return { ok: true, products, error: null };
}

/**
 * Busca um produto completo (incluindo affiliate_url) por ID.
 */
export async function fetchAdminProductById(supabase, id) {
  const { data, error } = await supabase
    .from('products')
    .select(ADMIN_PRODUCT_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) return { ok: false, product: null, error: error.message };
  if (!data) return { ok: false, product: null, notFound: true, error: 'Produto não encontrado.' };
  return { ok: true, product: normalizeProductRow(data), error: null };
}

/**
 * Busca plataforma padrão (Hotmart).
 */
export async function fetchDefaultPlatformId(supabase) {
  const { data } = await supabase
    .from('platforms')
    .select('id')
    .eq('slug', 'hotmart')
    .maybeSingle();
  return data?.id || null;
}

/**
 * Cria produto e associa categorias selecionadas.
 */
export async function createAdminProduct(supabase, payload) {
  const platformId = await fetchDefaultPlatformId(supabase);
  const insertData = {
    platform_id: platformId,
    name: payload.name,
    slug: payload.slug,
    description: payload.description,
    image_url: payload.image_url,
    price: payload.price,
    original_price: payload.original_price,
    affiliate_url: payload.affiliate_url,
    publication_status: payload.publication_status,
    availability_status: payload.availability_status,
    featured: payload.featured,
    is_provisional: payload.is_provisional ?? false,
    last_checked_at: payload.last_checked_at ?? null,
  };

  const { data: created, error } = await supabase
    .from('products')
    .insert(insertData)
    .select('id')
    .single();

  if (error) {
    const duplicate = error.code === '23505';
    return {
      ok: false,
      status: duplicate ? 409 : 400,
      error: duplicate
        ? 'Já existe um produto cadastrado com este slug.'
        : 'Não foi possível criar o produto.',
    };
  }

  if (Array.isArray(payload.category_ids) && payload.category_ids.length > 0) {
    const links = payload.category_ids.map((categoryId) => ({
      product_id: created.id,
      category_id: categoryId,
    }));
    const { error: linkError } = await supabase.from('product_categories').insert(links);
    if (linkError) {
      return {
        ok: false,
        status: 500,
        error: 'Produto criado, mas houve erro ao vincular as categorias.',
        productId: created.id,
      };
    }
  }

  return fetchAdminProductById(supabase, created.id);
}

/**
 * Atualiza produto existente e sincroniza categorias N:N.
 */
export async function updateAdminProduct(supabase, id, payload, { syncCategories = true } = {}) {
  const updateData = {};
  const allowedFields = [
    'name',
    'slug',
    'description',
    'image_url',
    'price',
    'original_price',
    'affiliate_url',
    'publication_status',
    'availability_status',
    'featured',
    'is_provisional',
    'last_checked_at',
  ];

  for (const field of allowedFields) {
    if (payload[field] !== undefined) {
      updateData[field] = payload[field];
    }
  }

  if (Object.keys(updateData).length > 0) {
    const { error } = await supabase.from('products').update(updateData).eq('id', id);
    if (error) {
      const duplicate = error.code === '23505';
      return {
        ok: false,
        status: duplicate ? 409 : 400,
        error: duplicate
          ? 'Já existe outro produto cadastrado com este slug.'
          : 'Não foi possível atualizar o produto.',
      };
    }
  }

  if (syncCategories && Array.isArray(payload.category_ids)) {
    const { error: delError } = await supabase
      .from('product_categories')
      .delete()
      .eq('product_id', id);

    if (delError) {
      return {
        ok: false,
        status: 500,
        error: 'Falha ao atualizar vínculos de categorias.',
      };
    }

    if (payload.category_ids.length > 0) {
      const links = payload.category_ids.map((categoryId) => ({
        product_id: id,
        category_id: categoryId,
      }));
      const { error: insError } = await supabase.from('product_categories').insert(links);
      if (insError) {
        return {
          ok: false,
          status: 500,
          error: 'Falha ao salvar as novas categorias do produto.',
        };
      }
    }
  }

  return fetchAdminProductById(supabase, id);
}

/**
 * Exclui produto definitivamente (cascatas removem vínculos e cliques).
 */
export async function deleteAdminProduct(supabase, id) {
  const { error, count } = await supabase
    .from('products')
    .delete({ count: 'exact' })
    .eq('id', id);

  if (error) {
    return { ok: false, status: 400, error: 'Não foi possível excluir o produto.' };
  }
  if (count === 0) {
    return { ok: false, status: 404, error: 'Produto não encontrado.' };
  }
  return { ok: true };
}

/**
 * Lista categorias com contagem de produtos vinculados.
 */
export async function fetchAdminCategories(supabase) {
  const [catsRes, linksRes] = await Promise.all([
    supabase
      .from('categories')
      .select('id, name, slug, description, created_at')
      .order('name', { ascending: true }),
    supabase.from('product_categories').select('category_id'),
  ]);

  if (catsRes.error) {
    return {
      ok: false,
      schemaMissing: isSchemaMissingError(catsRes.error),
      categories: [],
      error: catsRes.error.message,
    };
  }

  const countMap = new Map();
  for (const row of linksRes.data || []) {
    countMap.set(row.category_id, (countMap.get(row.category_id) || 0) + 1);
  }

  const categories = (catsRes.data || []).map((cat) => ({
    ...cat,
    product_count: countMap.get(cat.id) || 0,
  }));

  return { ok: true, categories, error: null };
}

/**
 * Faz upload seguro de imagem para o bucket `product-images`.
 */
export async function uploadProductImage(supabase, { bytes, extension, contentType }) {
  const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const path = `catalog/${fileName}`;

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET_NAME)
    .upload(path, bytes, {
      contentType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (error) {
    return {
      ok: false,
      error: 'Não foi possível enviar a imagem para o Storage do Supabase.',
    };
  }

  const { data } = supabase.storage.from(STORAGE_BUCKET_NAME).getPublicUrl(path);
  return {
    ok: true,
    path,
    publicUrl: data?.publicUrl || null,
  };
}
