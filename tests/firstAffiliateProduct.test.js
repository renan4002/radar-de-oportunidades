import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { FIRST_AFFILIATE_PRODUCT, getFirstAffiliateProduct } from '../src/lib/firstAffiliateProduct.js';
import {
  fetchHomeData,
  fetchPublicCatalog,
  fetchPublicProductBySlug,
  fetchSitemapEntries,
} from '../src/lib/catalog.js';
import { resolveAffiliateRedirect } from '../src/lib/redirect.js';
import { createProductSchema } from '../src/lib/validation.js';

const EXACT_LINK = 'https://go.hotmart.com/D109105826B';

describe('Primeiro produto real de afiliado Hotmart', () => {
  it('preserva o link de afiliado exatamente como fornecido', () => {
    expect(FIRST_AFFILIATE_PRODUCT.affiliate_url).toBe(EXACT_LINK);
    expect(new URL(FIRST_AFFILIATE_PRODUCT.affiliate_url).toString()).toBe(EXACT_LINK);
    expect(FIRST_AFFILIATE_PRODUCT.affiliate_url).not.toContain('?');
    expect(FIRST_AFFILIATE_PRODUCT.affiliate_url).not.toContain(' ');
  });

  it('marca claramente os campos provisórios e mantém o produto publicado e disponível', () => {
    expect(FIRST_AFFILIATE_PRODUCT.is_provisional).toBe(true);
    expect(FIRST_AFFILIATE_PRODUCT.name).toContain('[PROVISÓRIO]');
    expect(FIRST_AFFILIATE_PRODUCT.description).toContain('[PROVISÓRIO — PREENCHER]');
    expect(FIRST_AFFILIATE_PRODUCT.image_url).toBeNull();
    expect(FIRST_AFFILIATE_PRODUCT.original_price).toBeNull();
    expect(FIRST_AFFILIATE_PRODUCT.publication_status).toBe('published');
    expect(FIRST_AFFILIATE_PRODUCT.availability_status).toBe('available');
    expect(FIRST_AFFILIATE_PRODUCT.price).toBe(19.9);
  });

  it('a migration SQL contém o link exato, slug, preço e coluna de provisoriedade', () => {
    const sql = readFileSync('supabase/migrations/0004_first_affiliate_product.sql', 'utf8');
    expect(sql).toContain(`'${EXACT_LINK}'`);
    expect(sql).toContain('is_provisional boolean NOT NULL DEFAULT false');
    expect(sql).toContain(FIRST_AFFILIATE_PRODUCT.id);
    expect(sql).toContain(FIRST_AFFILIATE_PRODUCT.slug);
    expect(sql).toContain(FIRST_AFFILIATE_PRODUCT.name);
    expect(sql).toContain('19.90');
  });

  it('aceita o link exato na validação do formulário administrativo', () => {
    const schema = createProductSchema('pay.hotmart.com,go.hotmart.com,hotmart.com,hotm.art');
    const res = schema.safeParse({
      name: FIRST_AFFILIATE_PRODUCT.name,
      slug: FIRST_AFFILIATE_PRODUCT.slug,
      description: FIRST_AFFILIATE_PRODUCT.description,
      price: '19,90',
      affiliate_url: EXACT_LINK,
      publication_status: 'published',
      availability_status: 'available',
      is_provisional: true,
    });
    expect(res.success).toBe(true);
    expect(res.data.affiliate_url).toBe(EXACT_LINK);
    expect(res.data.is_provisional).toBe(true);
  });

  it('exibe o primeiro cadastro via bootstrap quando o Supabase não está configurado', async () => {
    const env = { PUBLIC_SUPABASE_URL: '', PUBLIC_SUPABASE_PUBLISHABLE_KEY: '' };

    const home = await fetchHomeData(env);
    expect(home.status).toBe('bootstrap');
    expect(home.recent.map((p) => p.slug)).toEqual([FIRST_AFFILIATE_PRODUCT.slug]);
    expect(home.featured).toEqual([]);

    const catalog = await fetchPublicCatalog(env, { q: '', page: 1, pageSize: 12, sort: 'relevancia' });
    expect(catalog.status).toBe('bootstrap');
    expect(catalog.total).toBe(1);
    expect(catalog.items[0].affiliate_url).toBe(EXACT_LINK);

    const filteredOut = await fetchPublicCatalog(env, { q: 'termo-inexistente', page: 1, pageSize: 12 });
    expect(filteredOut.items).toHaveLength(0);

    const detail = await fetchPublicProductBySlug(env, FIRST_AFFILIATE_PRODUCT.slug);
    expect(detail.status).toBe('bootstrap');
    expect(detail.product.affiliate_url).toBe(EXACT_LINK);
    expect(detail.product.is_provisional).toBe(true);

    const missing = await fetchPublicProductBySlug(env, 'produto-inexistente');
    expect(missing.status).toBe('not_found');

    const sitemap = await fetchSitemapEntries(env);
    expect(sitemap.products.map((p) => p.slug)).toEqual([FIRST_AFFILIATE_PRODUCT.slug]);
  });

  it('redireciona /go/[slug] 302 exatamente para o link de afiliado fornecido', async () => {
    const recordClick = vi.fn().mockResolvedValue(true);
    const result = await resolveAffiliateRedirect({
      slug: FIRST_AFFILIATE_PRODUCT.slug,
      searchParams: new URLSearchParams(),
      allowedAffiliateHosts: ['pay.hotmart.com', 'go.hotmart.com', 'hotmart.com', 'hotm.art'],
      findProductBySlug: async () => ({ product: getFirstAffiliateProduct() }),
      recordClick,
    });

    expect(result.ok).toBe(true);
    expect(result.status).toBe(302);
    expect(result.location).toBe(EXACT_LINK);
    expect(recordClick).toHaveBeenCalledTimes(1);
  });

  it('preserva os parâmetros originais e acrescenta UTMs sanitizados ao link exato', async () => {
    const result = await resolveAffiliateRedirect({
      slug: FIRST_AFFILIATE_PRODUCT.slug,
      searchParams: new URLSearchParams('utm_source=newsletter&utm_campaign=outono'),
      allowedAffiliateHosts: ['pay.hotmart.com', 'go.hotmart.com', 'hotmart.com', 'hotm.art'],
      findProductBySlug: async () => ({ product: getFirstAffiliateProduct() }),
    });

    expect(result.ok).toBe(true);
    const location = new URL(result.location);
    expect(`${location.origin}${location.pathname}`).toBe(EXACT_LINK);
    expect(location.searchParams.get('utm_source')).toBe('newsletter');
    expect(location.searchParams.get('utm_campaign')).toBe('outono');
    expect(location.searchParams.get('src')).toBe('newsletter');
  });
});
