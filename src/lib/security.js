import { DEFAULT_ALLOWED_AFFILIATE_HOSTS } from './constants.js';

/**
 * Normaliza e gera slug URL-amigável seguro.
 */
export function slugify(input) {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function isValidSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 120;
}

/**
 * Interpreta a lista de domínios permitidos para links de afiliados.
 */
export function parseAllowedAffiliateHosts(rawHosts) {
  if (!rawHosts || typeof rawHosts !== 'string') {
    return [...DEFAULT_ALLOWED_AFFILIATE_HOSTS];
  }
  const parsed = rawHosts
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/^\.+/, ''))
    .filter((h) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h));
  return parsed.length > 0 ? parsed : [...DEFAULT_ALLOWED_AFFILIATE_HOSTS];
}

function isAllowedHost(hostname, allowedHosts) {
  const normalized = hostname.toLowerCase();
  return allowedHosts.some(
    (allowed) => normalized === allowed || normalized.endsWith(`.${allowed}`)
  );
}

/**
 * Valida rigorosamente URLs de afiliados contra open-redirect, XSS e protocolos inseguros.
 * Aceita apenas HTTPS e hosts presentes na allowlist (padrão: Hotmart).
 */
export function validateAffiliateUrl(rawUrl, rawAllowedHosts) {
  if (typeof rawUrl !== 'string') {
    return { valid: false, reason: 'URL de afiliado ausente ou inválida.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) {
    return { valid: false, reason: 'URL de afiliado vazia ou longa demais.' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Formato de URL inválido.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Apenas URLs HTTPS são permitidas para links de afiliado.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URLs com credenciais embutidas não são permitidas.' };
  }

  const allowedHosts = Array.isArray(rawAllowedHosts)
    ? rawAllowedHosts
    : parseAllowedAffiliateHosts(rawAllowedHosts);

  if (!isAllowedHost(parsed.hostname, allowedHosts)) {
    return {
      valid: false,
      reason: `Domínio "${parsed.hostname}" não está na lista permitida (Hotmart).`,
    };
  }

  return { valid: true, url: parsed };
}

/**
 * Valida URL de imagem opcional (aceita somente HTTPS sem credenciais).
 */
export function validateImageUrl(rawUrl) {
  if (rawUrl === null || rawUrl === undefined || rawUrl === '') {
    return { valid: true, url: null };
  }
  if (typeof rawUrl !== 'string') {
    return { valid: false, reason: 'URL de imagem inválida.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) return { valid: true, url: null };
  if (trimmed.length > 1000) {
    return { valid: false, reason: 'URL de imagem longa demais.' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Formato de URL de imagem inválido.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'A imagem deve usar protocolo HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URL de imagem com credenciais não é permitida.' };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Sanitiza um parâmetro UTM para evitar caracteres de controle, XSS ou excesso de tamanho.
 */
export function sanitizeTrackingParam(value, maxLength = 100) {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .trim()
    .replace(/[\u0000-\u001F\u007F<>'"`\\]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, maxLength);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Extrai parâmetros UTM legítimos da URL de entrada em /go/[slug].
 */
export function extractUtmParams(searchParams) {
  if (!searchParams) {
    return { source: null, medium: null, campaign: null };
  }
  return {
    source: sanitizeTrackingParam(searchParams.get('utm_source'), 100),
    medium: sanitizeTrackingParam(searchParams.get('utm_medium'), 100),
    campaign: sanitizeTrackingParam(searchParams.get('utm_campaign'), 120),
  };
}

/**
 * Monta a URL final de redirecionamento preservando os parâmetros originais da Hotmart
 * e acrescentando apenas UTMs legítimos sanitizados (sem sobrescrever parâmetros existentes).
 */
export function buildAffiliateRedirectUrl(validatedUrl, utm) {
  const target = new URL(validatedUrl instanceof URL ? validatedUrl.toString() : String(validatedUrl));

  if (utm?.source && !target.searchParams.has('utm_source')) {
    target.searchParams.set('utm_source', utm.source);
  }
  if (utm?.medium && !target.searchParams.has('utm_medium')) {
    target.searchParams.set('utm_medium', utm.medium);
  }
  if (utm?.campaign && !target.searchParams.has('utm_campaign')) {
    target.searchParams.set('utm_campaign', utm.campaign);
  }

  // Hotmart também reconhece o parâmetro `src` para origem de campanha;
  // preenche somente quando não houver `src` definido no link oficial.
  if (utm?.source && !target.searchParams.has('src')) {
    target.searchParams.set('src', utm.source.slice(0, 60));
  }

  return target.toString();
}

/**
 * Remove caracteres curinga perigosos para filtros PostgREST/ILIKE.
 */
export function sanitizeSearchTerm(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .slice(0, 120)
    .replace(/[%_,()*"'\\;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Validação de mesma origem para proteger endpoints que alteram estado contra CSRF.
 */
export function isSameOriginRequest(request, expectedOrigin) {
  const method = request.method?.toUpperCase() || 'GET';
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return true;

  const originHeader = request.headers.get('origin');
  const refererHeader = request.headers.get('referer');

  let requestOrigin = null;
  try {
    requestOrigin = expectedOrigin || new URL(request.url).origin;
  } catch {
    return false;
  }

  if (originHeader) {
    try {
      return new URL(originHeader).origin === requestOrigin;
    } catch {
      return false;
    }
  }

  if (refererHeader) {
    try {
      return new URL(refererHeader).origin === requestOrigin;
    } catch {
      return false;
    }
  }

  // Requisições sem Origin nem Referer vindas de navegadores modernos com Sec-Fetch-Site
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  return true;
}

/**
 * Verifica assinatura mágica básica de imagens enviadas (JPEG, PNG, WebP, AVIF)
 * para evitar upload disfarçado de arquivos HTML/SVG/executáveis.
 */
export function detectImageMimeFromBytes(bytes) {
  if (!bytes || bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // AVIF: ....ftypavif ou ....ftypavis
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return 'image/avif';
    }
  }
  return null;
}

/**
 * Monta cabeçalho Content-Security-Policy seguro e compatível com Supabase.
 */
export function buildCspHeader(supabaseUrl) {
  let supabaseOrigin = '';
  try {
    if (supabaseUrl && supabaseUrl.startsWith('https://')) {
      supabaseOrigin = new URL(supabaseUrl).origin;
    }
  } catch {
    supabaseOrigin = '';
  }

  const connectSrc = ["'self'", supabaseOrigin].filter(Boolean).join(' ');
  const imgSrc = ["'self'", 'data:', 'blob:', 'https:'].join(' ');

  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc}`,
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join('; ');
}

/**
 * Evita valores perigosos em redirecionamentos internos pós-login (ex: //evil.com).
 */
export function sanitizeNextPath(rawPath, fallback = '/admin') {
  if (typeof rawPath !== 'string') return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/admin')) return fallback;
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return fallback;
  return trimmed;
}
