import { describe, it, expect } from 'vitest';
import {
  buildSearchOrFilter,
  extractSearchTerms,
  filterSortPaginateProducts,
} from '../src/lib/catalog.js';

const catalog = [
  {
    id: 'a1000000-0000-4000-8000-000000000001',
    name: '20 ideias de renda extra para mães solteiras - Produto Hotmart',
    slug: 'hotmart-d109105826b',
    description: 'Material digital com ideias práticas para começar.',
    price: 19.9,
    publication_status: 'published',
    availability_status: 'available',
    featured: false,
    is_provisional: true,
    created_at: '2026-12-22T15:00:00Z',
    categories: [],
  },
  {
    id: 'b1000000-0000-4000-8000-000000000002',
    name: 'Marketing Digital na Prática',
    slug: 'marketing-digital-na-pratica',
    description: 'Guia de tráfego e vendas online.',
    price: 97,
    publication_status: 'published',
    availability_status: 'available',
    featured: false,
    created_at: '2026-12-20T15:00:00Z',
    categories: [],
  },
  {
    id: 'c1000000-0000-4000-8000-000000000003',
    name: 'Rascunho sobre renda extra',
    slug: 'rascunho-renda-extra',
    description: 'Não deve aparecer para visitantes.',
    price: 29,
    publication_status: 'draft',
    availability_status: 'available',
    featured: true,
    created_at: '2026-12-21T15:00:00Z',
    categories: [],
  },
];

describe('busca do catálogo e sugestões', () => {
  it('extrai termos normalizados sem acentos e sem caracteres perigosos', () => {
    expect(extractSearchTerms('  20  IDEIAS  de  RENDA extra! ')).toEqual([
      '20',
      'ideias',
      'de',
      'renda',
      'extra',
    ]);
    expect(extractSearchTerms('mães solteiras')).toEqual(['maes', 'solteiras']);
    expect(extractSearchTerms("%'() OR 1=1 --")).toEqual(['or', '1', '1', '--']);
    expect(extractSearchTerms('')).toEqual([]);
  });

  it('monta filtro PostgREST seguro apenas com termos ASCII', () => {
    expect(buildSearchOrFilter('20 ideias')).toBe(
      'name.ilike.%20%,description.ilike.%20%,name.ilike.%ideias%,description.ilike.%ideias%'
    );
    expect(buildSearchOrFilter('mães')).toBe('');
    expect(buildSearchOrFilter("%'()")).toBe('');
    expect(buildSearchOrFilter('')).toBe('');
  });

  it('encontra o produto real por "20 ideias" e por "renda extra"', () => {
    for (const q of ['20 ideias', 'renda extra', 'RENDA EXTRA', 'ideias 20']) {
      const result = filterSortPaginateProducts(catalog, { q, sort: 'relevancia' });
      expect(result.total).toBe(1);
      expect(result.items[0].slug).toBe('hotmart-d109105826b');
    }
  });

  it('aceita busca sem acento para termos acentuados', () => {
    const result = filterSortPaginateProducts(catalog, { q: 'maes solteiras' });
    expect(result.total).toBe(1);
    expect(result.items[0].slug).toBe('hotmart-d109105826b');
  });

  it('nunca recomenda produtos não publicados', () => {
    const result = filterSortPaginateProducts(catalog, { q: 'rascunho renda extra' });
    expect(result.total).toBe(0);
  });
});
