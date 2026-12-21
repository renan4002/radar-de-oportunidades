import { describe, it, expect } from 'vitest';
import {
  buildAffiliateRedirectUrl,
  detectImageMimeFromBytes,
  extractUtmParams,
  isSameOriginRequest,
  sanitizeNextPath,
  sanitizeSearchTerm,
  slugify,
  validateAffiliateUrl,
  validateImageUrl,
} from '../src/lib/security.js';

describe('Segurança: URLs, UTM, CSRF, slugs e uploads', () => {
  it('aceita apenas links HTTPS de domínios permitidos da Hotmart', () => {
    expect(validateAffiliateUrl('https://go.hotmart.com/ABC12345X').valid).toBe(true);
    expect(validateAffiliateUrl('https://pay.hotmart.com/X123456Y?checkoutMode=10').valid).toBe(true);
    expect(validateAffiliateUrl('https://hotm.art/oferta-teste').valid).toBe(true);

    expect(validateAffiliateUrl('http://go.hotmart.com/ABC12345X').valid).toBe(false);
    expect(validateAffiliateUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateAffiliateUrl('https://evil.example.com/phishing').valid).toBe(false);
    expect(validateAffiliateUrl('https://go.hotmart.com.evil.com/x').valid).toBe(false);
    expect(validateAffiliateUrl('https://user:pass@go.hotmart.com/x').valid).toBe(false);
  });

  it('valida URLs de imagem opcional (somente HTTPS sem credenciais)', () => {
    expect(validateImageUrl('').valid).toBe(true);
    expect(validateImageUrl(null).valid).toBe(true);
    expect(validateImageUrl('https://cdn.exemplo.com/capa.webp').valid).toBe(true);
    expect(validateImageUrl('http://cdn.exemplo.com/capa.webp').valid).toBe(false);
    expect(validateImageUrl('javascript:alert(1)').valid).toBe(false);
  });

  it('sanitiza e preserva parâmetros UTM sem sobrescrever parâmetros originais da Hotmart', () => {
    const incoming = new URLSearchParams(
      'utm_source=instagram<script>&utm_medium=bio&utm_campaign=lancamento 2026'
    );
    const utm = extractUtmParams(incoming);
    expect(utm.source).toBe('instagramscript');
    expect(utm.medium).toBe('bio');
    expect(utm.campaign).toBe('lancamento_2026');

    const dest = buildAffiliateRedirectUrl('https://pay.hotmart.com/ABC123?off=xyz&src=original', utm);
    const parsed = new URL(dest);
    expect(parsed.searchParams.get('off')).toBe('xyz');
    expect(parsed.searchParams.get('src')).toBe('original'); // não sobrescreve
    expect(parsed.searchParams.get('utm_source')).toBe('instagramscript');
    expect(parsed.searchParams.get('utm_medium')).toBe('bio');
    expect(parsed.searchParams.get('utm_campaign')).toBe('lancamento_2026');
  });

  it('gera slugs seguros e sanitiza termos de busca', () => {
    expect(slugify('Guia de Finanças & Produtividade!')).toBe('guia-de-financas-produtividade');
    expect(sanitizeSearchTerm('marketing%,(teste);')).toBe('marketing teste');
  });

  it('protege rotas mutáveis contra CSRF comparando Origin', () => {
    const sameOriginReq = new Request('https://radar.example/api/admin/products', {
      method: 'POST',
      headers: { origin: 'https://radar.example' },
    });
    expect(isSameOriginRequest(sameOriginReq, 'https://radar.example')).toBe(true);

    const crossOriginReq = new Request('https://radar.example/api/admin/products', {
      method: 'POST',
      headers: { origin: 'https://attacker.example' },
    });
    expect(isSameOriginRequest(crossOriginReq, 'https://radar.example')).toBe(false);

    const getReq = new Request('https://radar.example/api/admin/products', {
      method: 'GET',
      headers: { origin: 'https://other.example' },
    });
    expect(isSameOriginRequest(getReq, 'https://radar.example')).toBe(true);
  });

  it('impede open redirect no parâmetro next pós-login', () => {
    expect(sanitizeNextPath('/admin/produtos')).toBe('/admin/produtos');
    expect(sanitizeNextPath('https://evil.com')).toBe('/admin');
    expect(sanitizeNextPath('//evil.com/admin')).toBe('/admin');
    expect(sanitizeNextPath('/sobre')).toBe('/admin');
  });

  it('valida assinatura mágica de imagens JPEG/PNG e rejeita SVG/texto', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

    expect(detectImageMimeFromBytes(jpeg)).toBe('image/jpeg');
    expect(detectImageMimeFromBytes(png)).toBe('image/png');
    expect(detectImageMimeFromBytes(svg)).toBeNull();
  });
});
