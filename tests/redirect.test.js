import { describe, it, expect, vi } from 'vitest';
import { resolveAffiliateRedirect } from '../src/lib/redirect.js';

const validProduct = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Curso Teste',
  slug: 'curso-teste',
  affiliate_url: 'https://go.hotmart.com/H12345678A?ap=9999',
  publication_status: 'published',
  availability_status: 'available',
};

describe('Redirecionamento controlado /go/[slug]', () => {
  it('redireciona com HTTP 302, preserva parâmetros e registra clique com UTMs', async () => {
    const recordClick = vi.fn().mockResolvedValue(true);

    const result = await resolveAffiliateRedirect({
      slug: 'curso-teste',
      searchParams: new URLSearchParams('utm_source=newsletter&utm_medium=email&utm_campaign=outono'),
      findProductBySlug: async () => ({ product: validProduct }),
      recordClick,
    });

    expect(result.ok).toBe(true);
    expect(result.status).toBe(302);
    expect(result.clickRecorded).toBe(true);

    const url = new URL(result.location);
    expect(url.hostname).toBe('go.hotmart.com');
    expect(url.searchParams.get('ap')).toBe('9999');
    expect(url.searchParams.get('utm_source')).toBe('newsletter');
    expect(url.searchParams.get('utm_medium')).toBe('email');
    expect(url.searchParams.get('utm_campaign')).toBe('outono');

    expect(recordClick).toHaveBeenCalledTimes(1);
    expect(recordClick).toHaveBeenCalledWith({
      productId: validProduct.id,
      utm: { source: 'newsletter', medium: 'email', campaign: 'outono' },
    });
  });

  it('rejeita slug inválido ou tentativa de URL arbitrária', async () => {
    const result = await resolveAffiliateRedirect({
      slug: 'https://evil.com',
      searchParams: new URLSearchParams(),
      findProductBySlug: async () => ({ product: validProduct }),
    });

    expect(result.ok).toBe(false);
    expect(result.status).toBe(404);
    expect(result.code).toBe('invalid_slug');
  });

  it('retorna 404 para produto inexistente', async () => {
    const result = await resolveAffiliateRedirect({
      slug: 'nao-existe',
      searchParams: new URLSearchParams(),
      findProductBySlug: async () => ({ product: null }),
    });

    expect(result.ok).toBe(false);
    expect(result.status).toBe(404);
    expect(result.code).toBe('not_found');
  });

  it('bloqueia redirecionamento para rascunho ou arquivado', async () => {
    const recordClick = vi.fn();
    const result = await resolveAffiliateRedirect({
      slug: 'curso-rascunho',
      searchParams: new URLSearchParams(),
      findProductBySlug: async () => ({
        product: { ...validProduct, publication_status: 'draft' },
      }),
      recordClick,
    });

    expect(result.ok).toBe(false);
    expect(result.status).toBe(404);
    expect(recordClick).not.toHaveBeenCalled();
  });

  it('bloqueia redirecionamento para produto indisponível ou pendente', async () => {
    const recordClick = vi.fn();
    const unavailable = await resolveAffiliateRedirect({
      slug: 'curso-teste',
      searchParams: new URLSearchParams(),
      findProductBySlug: async () => ({
        product: { ...validProduct, availability_status: 'unavailable' },
      }),
      recordClick,
    });

    expect(unavailable.ok).toBe(false);
    expect(unavailable.status).toBe(409);
    expect(recordClick).not.toHaveBeenCalled();

    const pending = await resolveAffiliateRedirect({
      slug: 'curso-teste',
      searchParams: new URLSearchParams(),
      findProductBySlug: async () => ({
        product: { ...validProduct, availability_status: 'pending_verification' },
      }),
      recordClick,
    });

    expect(pending.ok).toBe(false);
    expect(pending.status).toBe(409);
  });

  it('bloqueia link de afiliado inválido (open-redirect/não-Hotmart)', async () => {
    const recordClick = vi.fn();
    const result = await resolveAffiliateRedirect({
      slug: 'curso-teste',
      searchParams: new URLSearchParams(),
      findProductBySlug: async () => ({
        product: { ...validProduct, affiliate_url: 'https://malicious.example.com/checkout' },
      }),
      recordClick,
    });

    expect(result.ok).toBe(false);
    expect(result.status).toBe(422);
    expect(result.code).toBe('invalid_affiliate_url');
    expect(recordClick).not.toHaveBeenCalled();
  });

  it('retorna 503 quando há falha de conexão com o banco', async () => {
    const result = await resolveAffiliateRedirect({
      slug: 'curso-teste',
      searchParams: new URLSearchParams(),
      findProductBySlug: async () => {
        throw new Error('network timeout');
      },
    });

    expect(result.ok).toBe(false);
    expect(result.status).toBe(503);
    expect(result.code).toBe('connection_error');
  });
});
