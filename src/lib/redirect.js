import {
  buildAffiliateRedirectUrl,
  extractUtmParams,
  isValidSlug,
  validateAffiliateUrl,
} from './security.js';

/**
 * Processa o fluxo completo de redirecionamento controlado `/go/[slug]`.
 *
 * Passos:
 * 1. Valida formato do slug (ignora qualquer tentativa de URL arbitrária).
 * 2. Consulta o produto no banco.
 * 3. Verifica se existe.
 * 4. Verifica se está publicado (`published`).
 * 5. Verifica se está disponível (`available`).
 * 6. Valida o link de afiliado armazenado (HTTPS + allowlist Hotmart).
 * 7. Registra o clique anonimamente (apenas UTMs sanitizados).
 * 8. Retorna redirecionamento HTTP 302 para o link oficial validado.
 */
export async function resolveAffiliateRedirect({
  slug,
  searchParams,
  allowedAffiliateHosts,
  findProductBySlug,
  recordClick,
}) {
  if (!isValidSlug(slug)) {
    return {
      ok: false,
      status: 404,
      code: 'invalid_slug',
      title: 'Link não encontrado',
      message: 'O identificador do produto informado não é válido.',
    };
  }

  let lookup;
  try {
    lookup = await findProductBySlug(slug);
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'connection_error',
      title: 'Serviço temporariamente indisponível',
      message: 'Não foi possível consultar o catálogo no momento. Tente novamente em instantes.',
    };
  }

  if (lookup?.error) {
    return {
      ok: false,
      status: 503,
      code: lookup.code || 'db_error',
      title: 'Catálogo temporariamente indisponível',
      message: lookup.error,
    };
  }

  const product = lookup?.product;
  if (!product) {
    return {
      ok: false,
      status: 404,
      code: 'not_found',
      title: 'Produto não encontrado',
      message: 'Este produto não existe ou não está mais publicado em nosso catálogo.',
    };
  }

  if (product.publication_status !== 'published') {
    return {
      ok: false,
      status: 404,
      code: 'not_published',
      title: 'Produto indisponível no catálogo',
      message: 'Este produto não está publicado no momento.',
    };
  }

  if (product.availability_status !== 'available') {
    return {
      ok: false,
      status: 409,
      code: 'unavailable',
      title:
        product.availability_status === 'unavailable'
          ? 'Produto indisponível no momento'
          : 'Disponibilidade em verificação',
      message:
        product.availability_status === 'unavailable'
          ? 'A oferta deste produto está marcada como indisponível pela curadoria.'
          : 'Estamos aguardando verificação manual da disponibilidade deste produto antes de liberar o acesso.',
      productSlug: product.slug,
      productName: product.name,
    };
  }

  const urlCheck = validateAffiliateUrl(product.affiliate_url, allowedAffiliateHosts);
  if (!urlCheck.valid) {
    return {
      ok: false,
      status: 422,
      code: 'invalid_affiliate_url',
      title: 'Link de oferta em revisão',
      message:
        'O link externo associado a este produto não passou pela validação de segurança e o redirecionamento foi bloqueado.',
      productSlug: product.slug,
      productName: product.name,
    };
  }

  const utm = extractUtmParams(searchParams);
  const destination = buildAffiliateRedirectUrl(urlCheck.url, utm);

  // Registro de clique é best-effort para não bloquear o usuário caso a métrica falhe,
  // mas erros são retornados em `clickRecorded: false` para auditoria/testes.
  let clickRecorded = false;
  if (typeof recordClick === 'function') {
    try {
      clickRecorded = Boolean(await recordClick({ productId: product.id, utm }));
    } catch {
      clickRecorded = false;
    }
  }

  return {
    ok: true,
    status: 302,
    location: destination,
    clickRecorded,
    utm,
    productId: product.id,
  };
}
