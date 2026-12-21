import { describe, it, expect, vi } from 'vitest';
import {
  createAdminProduct,
  deleteAdminProduct,
  fetchAdminCategories,
  updateAdminProduct,
} from '../src/lib/admin.js';
import { isSchemaMissingError } from '../src/lib/supabase.js';

function makeQueryMock(result) {
  const chain = {
    select: vi.fn(() => chain),
    insert: vi.fn(() => chain),
    update: vi.fn(() => chain),
    delete: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    order: vi.fn(() => Promise.resolve(result)),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    single: vi.fn(() => Promise.resolve(result)),
    then: (resolve) => Promise.resolve(result).then(resolve),
  };
  return chain;
}

describe('Admin CRUD e detecção de falhas de schema', () => {
  it('detecta erro PGRST205 de schema ainda não migrado', () => {
    expect(isSchemaMissingError({ code: 'PGRST205', message: 'Could not find the table' })).toBe(true);
    expect(isSchemaMissingError({ code: '23505', message: 'duplicate key value' })).toBe(false);
  });

  it('cria produto e vincula múltiplas categorias', async () => {
    const productRow = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'Produto Novo',
      slug: 'produto-novo',
      price: 59.9,
      original_price: null,
      affiliate_url: 'https://go.hotmart.com/X1',
      publication_status: 'draft',
      availability_status: 'pending_verification',
      featured: false,
      product_categories: [
        { categories: { id: 'c1', name: 'Produtividade', slug: 'produtividade' } },
      ],
    };

    const insertLinks = vi.fn(() => Promise.resolve({ error: null }));
    const supabase = {
      from: vi.fn((table) => {
        if (table === 'platforms') return makeQueryMock({ data: { id: 'p-hotmart' }, error: null });
        if (table === 'products') return makeQueryMock({ data: productRow, error: null });
        if (table === 'product_categories') return { insert: insertLinks };
        return makeQueryMock({ data: null, error: null });
      }),
    };

    const res = await createAdminProduct(supabase, {
      name: 'Produto Novo',
      slug: 'produto-novo',
      description: 'Desc',
      image_url: null,
      price: 59.9,
      original_price: null,
      affiliate_url: 'https://go.hotmart.com/X1',
      publication_status: 'draft',
      availability_status: 'pending_verification',
      featured: false,
      category_ids: ['c1', 'c2'],
    });

    expect(res.ok).toBe(true);
    expect(res.product.name).toBe('Produto Novo');
    expect(insertLinks).toHaveBeenCalledWith([
      { product_id: productRow.id, category_id: 'c1' },
      { product_id: productRow.id, category_id: 'c2' },
    ]);
  });

  it('trata slug duplicado (23505) ao criar produto', async () => {
    const supabase = {
      from: vi.fn((table) => {
        if (table === 'platforms') return makeQueryMock({ data: { id: 'p-hotmart' }, error: null });
        return makeQueryMock({ data: null, error: { code: '23505', message: 'duplicate' } });
      }),
    };

    const res = await createAdminProduct(supabase, {
      name: 'Duplicado',
      slug: 'duplicado',
      price: 10,
      category_ids: [],
    });

    expect(res.ok).toBe(false);
    expect(res.status).toBe(409);
  });

  it('atualiza status de publicação/disponibilidade e exclui produto', async () => {
    const supabase = {
      from: vi.fn(() =>
        makeQueryMock({
          data: {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            name: 'Editado',
            slug: 'editado',
            price: 49,
            publication_status: 'archived',
            availability_status: 'unavailable',
          },
          count: 1,
          error: null,
        })
      ),
    };

    const upd = await updateAdminProduct(
      supabase,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      { publication_status: 'archived', availability_status: 'unavailable' },
      { syncCategories: false }
    );
    expect(upd.ok).toBe(true);
    expect(upd.product.publication_status).toBe('archived');

    const del = await deleteAdminProduct(supabase, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    expect(del.ok).toBe(true);
  });

  it('conta produtos por categoria no painel administrativo', async () => {
    const supabase = {
      from: vi.fn((table) => {
        if (table === 'categories') {
          return makeQueryMock({
            data: [
              { id: 'c1', name: 'Produtividade', slug: 'produtividade' },
              { id: 'c2', name: 'Finanças', slug: 'financas' },
            ],
            error: null,
          });
        }
        return makeQueryMock({
          data: [{ category_id: 'c1' }, { category_id: 'c1' }],
          error: null,
        });
      }),
    };

    const res = await fetchAdminCategories(supabase);
    expect(res.ok).toBe(true);
    expect(res.categories.find((c) => c.id === 'c1').product_count).toBe(2);
    expect(res.categories.find((c) => c.id === 'c2').product_count).toBe(0);
  });
});
