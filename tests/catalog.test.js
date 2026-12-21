import { describe, it, expect } from 'vitest';
import { filterSortPaginateProducts } from '../src/lib/catalog.js';
import { getValidOriginalPrice, isProductPurchasable, formatPrice } from '../src/lib/format.js';

const sampleProducts = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Organização Pessoal Essencial',
    slug: 'organizacao-pessoal-essencial',
    description: 'Método prático para planejar semanas e projetos com clareza.',
    price: 97,
    original_price: 147,
    publication_status: 'published',
    availability_status: 'available',
    featured: true,
    created_at: '2026-10-01T10:00:00Z',
    categories: [{ id: 'c1', name: 'Produtividade', slug: 'produtividade' }],
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Fundamentos de Finanças',
    slug: 'fundamentos-de-financas',
    description: 'Planejamento financeiro doméstico e orçamento mensal.',
    price: 197,
    original_price: 150, // inválido: menor que o preço atual
    publication_status: 'published',
    availability_status: 'unavailable',
    featured: false,
    created_at: '2026-11-01T10:00:00Z',
    categories: [
      { id: 'c2', name: 'Finanças', slug: 'financas' },
      { id: 'c1', name: 'Produtividade', slug: 'produtividade' },
    ],
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Introdução ao Marketing Digital',
    slug: 'introducao-ao-marketing-digital',
    description: 'Conteúdo sobre SEO, redes sociais e funil de vendas.',
    price: 49.9,
    original_price: null,
    publication_status: 'published',
    availability_status: 'pending_verification',
    featured: false,
    created_at: '2026-12-01T10:00:00Z',
    categories: [{ id: 'c3', name: 'Marketing', slug: 'marketing' }],
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    name: 'Rascunho Secreto de Produtividade',
    slug: 'rascunho-secreto',
    description: 'Não deve aparecer para visitantes públicos.',
    price: 29,
    original_price: null,
    publication_status: 'draft',
    availability_status: 'available',
    featured: true,
    created_at: '2026-12-10T10:00:00Z',
    categories: [{ id: 'c1', name: 'Produtividade', slug: 'produtividade' }],
  },
  {
    id: '55555555-5555-4555-8555-555555555555',
    name: 'Curso Arquivado',
    slug: 'curso-arquivado',
    description: 'Produto arquivado.',
    price: 10,
    original_price: null,
    publication_status: 'archived',
    availability_status: 'unavailable',
    featured: false,
    created_at: '2026-09-01T10:00:00Z',
    categories: [{ id: 'c1', name: 'Produtividade', slug: 'produtividade' }],
  },
];

describe('Catálogo: visibilidade, pesquisa, filtros, ordenação e paginação', () => {
  it('exibe somente produtos publicados por padrão', () => {
    const res = filterSortPaginateProducts(sampleProducts);
    expect(res.total).toBe(3);
    expect(res.items.every((p) => p.publication_status === 'published')).toBe(true);
    expect(res.items.find((p) => p.slug === 'rascunho-secreto')).toBeUndefined();
    expect(res.items.find((p) => p.slug === 'curso-arquivado')).toBeUndefined();
  });

  it('pesquisa por nome e descrição ignorando acentos e caixa', () => {
    const byName = filterSortPaginateProducts(sampleProducts, { q: 'organizacao' });
    expect(byName.items.map((p) => p.slug)).toEqual(['organizacao-pessoal-essencial']);

    const byDesc = filterSortPaginateProducts(sampleProducts, { q: 'ORCamento mensal' });
    expect(byDesc.items.map((p) => p.slug)).toEqual(['fundamentos-de-financas']);
  });

  it('aplica filtros combinados de categoria, preço mínimo/máximo e busca', () => {
    const res = filterSortPaginateProducts(sampleProducts, {
      category: 'produtividade',
      minPrice: 100,
      maxPrice: 250,
      q: 'financeiro',
    });
    expect(res.total).toBe(1);
    expect(res.items[0].slug).toBe('fundamentos-de-financas');
  });

  it('ordena por menor preço, maior preço, mais recentes e relevância', () => {
    const asc = filterSortPaginateProducts(sampleProducts, { sort: 'preco_asc' });
    expect(asc.items.map((p) => p.price)).toEqual([49.9, 97, 197]);

    const desc = filterSortPaginateProducts(sampleProducts, { sort: 'preco_desc' });
    expect(desc.items.map((p) => p.price)).toEqual([197, 97, 49.9]);

    const recent = filterSortPaginateProducts(sampleProducts, { sort: 'recentes' });
    expect(recent.items[0].slug).toBe('introducao-ao-marketing-digital');

    const relevance = filterSortPaginateProducts(sampleProducts, { sort: 'relevancia' });
    expect(relevance.items[0].featured).toBe(true);
  });

  it('pagina corretamente e limita página fora do intervalo', () => {
    const page1 = filterSortPaginateProducts(sampleProducts, { pageSize: 2, page: 1, sort: 'preco_asc' });
    expect(page1.items).toHaveLength(2);
    expect(page1.totalPages).toBe(2);
    expect(page1.hasPrev).toBe(false);
    expect(page1.hasNext).toBe(true);

    const page2 = filterSortPaginateProducts(sampleProducts, { pageSize: 2, page: 2, sort: 'preco_asc' });
    expect(page2.items).toHaveLength(1);
    expect(page2.hasPrev).toBe(true);
    expect(page2.hasNext).toBe(false);

    const clamped = filterSortPaginateProducts(sampleProducts, { pageSize: 2, page: 99 });
    expect(clamped.page).toBe(2);
  });

  it('mantém produto indisponível visível mas bloqueia compra', () => {
    const res = filterSortPaginateProducts(sampleProducts);
    const unavailable = res.items.find((p) => p.availability_status === 'unavailable');
    const pending = res.items.find((p) => p.availability_status === 'pending_verification');
    const available = res.items.find((p) => p.availability_status === 'available');

    expect(unavailable).toBeDefined();
    expect(isProductPurchasable(unavailable)).toBe(false);
    expect(isProductPurchasable(pending)).toBe(false);
    expect(isProductPurchasable(available)).toBe(true);
  });

  it('exibe preço anterior somente quando válido e estritamente maior que o atual', () => {
    expect(getValidOriginalPrice(97, 147)).toBe(147);
    expect(getValidOriginalPrice(197, 150)).toBeNull();
    expect(getValidOriginalPrice(97, 97)).toBeNull();
    expect(getValidOriginalPrice(97, null)).toBeNull();
    expect(formatPrice(0)).toBe('Gratuito');
  });
});
