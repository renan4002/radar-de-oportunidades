import { describe, it, expect } from 'vitest';
import {
  createCategorySchema,
  createProductSchema,
  parseCatalogParams,
} from '../src/lib/validation.js';

describe('Validação Zod de produtos, categorias e filtros', () => {
  it('valida cadastro de produto válido com preço em vírgula e categorias UUID', () => {
    const schema = createProductSchema('pay.hotmart.com,go.hotmart.com,hotmart.com,hotm.art');
    const res = schema.safeParse({
      name: 'Curso Prático de Escrita',
      description: 'Conteúdo objetivo para escrita profissional.',
      price: '129,90',
      original_price: '199,90',
      affiliate_url: 'https://go.hotmart.com/A1234567B',
      publication_status: 'published',
      availability_status: 'available',
      featured: true,
      category_ids: ['11111111-1111-4111-8111-111111111111'],
      mark_checked: true,
    });

    expect(res.success).toBe(true);
    expect(res.data.slug).toBe('curso-pratico-de-escrita');
    expect(res.data.price).toBe(129.9);
    expect(res.data.original_price).toBe(199.9);
    expect(res.data.last_checked_at).toBeTruthy();
  });

  it('rejeita preço anterior menor ou igual ao preço atual', () => {
    const schema = createProductSchema();
    const res = schema.safeParse({
      name: 'Produto Teste',
      price: 100,
      original_price: 80,
      affiliate_url: 'https://go.hotmart.com/A1234567B',
    });

    expect(res.success).toBe(false);
    expect(res.error.issues.some((i) => i.path.includes('original_price'))).toBe(true);
  });

  it('rejeita URL de afiliado fora da Hotmart', () => {
    const schema = createProductSchema();
    const res = schema.safeParse({
      name: 'Produto Externo',
      price: 50,
      affiliate_url: 'https://site-qualquer.com/comprar',
    });

    expect(res.success).toBe(false);
    expect(res.error.issues.some((i) => i.path.includes('affiliate_url'))).toBe(true);
  });

  it('valida categoria e gera slug automaticamente', () => {
    const schema = createCategorySchema();
    const res = schema.safeParse({ name: 'Educação Financeira', description: 'Guias práticos.' });
    expect(res.success).toBe(true);
    expect(res.data.slug).toBe('educacao-financeira');
  });

  it('faz parse seguro de parâmetros do catálogo', () => {
    const parsed = parseCatalogParams(
      new URLSearchParams('q=curso&categoria=Produtividade&min=10&max=500&ordenar=invalido&pagina=-2')
    );
    expect(parsed.q).toBe('curso');
    expect(parsed.category).toBe('produtividade');
    expect(parsed.minPrice).toBe(10);
    expect(parsed.maxPrice).toBe(500);
    expect(parsed.sort).toBe('relevancia');
    expect(parsed.page).toBe(1);
  });
});
