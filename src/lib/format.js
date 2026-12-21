const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

const shortDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/**
 * Formata valor numérico em Real brasileiro (R$).
 */
export function formatPrice(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  if (numeric === 0) return 'Gratuito';
  return currencyFormatter.format(numeric);
}

/**
 * Retorna o preço anterior formatado somente quando é um número válido
 * e estritamente maior que o preço atual. Evita descontos fictícios ou inconsistentes.
 */
export function getValidOriginalPrice(price, originalPrice) {
  if (originalPrice === null || originalPrice === undefined || originalPrice === '') {
    return null;
  }
  const current = Number(price);
  const previous = Number(originalPrice);
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  if (previous <= 0 || previous <= current) return null;
  return previous;
}

/**
 * Formata data ISO para exibição editorial em pt-BR.
 */
export function formatDate(isoString) {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return dateFormatter.format(date);
}

/**
 * Formata data e hora curtas para o painel administrativo.
 */
export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return shortDateFormatter.format(date);
}

/**
 * Trunca texto sem cortar palavras no meio.
 */
export function truncateText(text, maxLength = 140) {
  const clean = String(text ?? '').trim().replace(/\s+/g, ' ');
  if (clean.length <= maxLength) return clean;
  const slice = clean.slice(0, maxLength);
  const lastSpace = slice.lastIndexOf(' ');
  const safeSlice = lastSpace > maxLength * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${safeSlice.trimEnd()}…`;
}

/**
 * Determina se o produto pode ser encaminhado para compra no checkout.
 */
export function isProductPurchasable(product) {
  return (
    Boolean(product) &&
    product.publication_status === 'published' &&
    product.availability_status === 'available'
  );
}
