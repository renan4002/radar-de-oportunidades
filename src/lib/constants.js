export const SITE_NAME = 'Radar de Oportunidades';
export const SITE_TAGLINE =
  'Curadoria editorial independente de cursos, livros e ferramentas digitais disponíveis na Hotmart.';

export const PUBLICATION_STATUSES = ['draft', 'published', 'archived'];
export const AVAILABILITY_STATUSES = ['available', 'unavailable', 'pending_verification'];

export const PUBLICATION_STATUS_LABELS = {
  draft: 'Rascunho',
  published: 'Publicado',
  archived: 'Arquivado',
};

export const AVAILABILITY_STATUS_LABELS = {
  available: 'Disponível',
  unavailable: 'Indisponível',
  pending_verification: 'Aguardando verificação',
};

export const CATALOG_SORT_OPTIONS = [
  { value: 'relevancia', label: 'Relevância' },
  { value: 'recentes', label: 'Mais recentes' },
  { value: 'preco_asc', label: 'Menor preço' },
  { value: 'preco_desc', label: 'Maior preço' },
];

export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 48;

export const DEFAULT_ALLOWED_AFFILIATE_HOSTS = [
  'pay.hotmart.com',
  'go.hotmart.com',
  'hotmart.com',
  'hotm.art',
];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
];

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const STORAGE_BUCKET_NAME = 'product-images';
