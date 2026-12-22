import { z } from 'zod';
import {
  AVAILABILITY_STATUSES,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  PUBLICATION_STATUSES,
} from './constants.js';
import { slugify, validateAffiliateUrl, validateImageUrl } from './security.js';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuidSchema = z.string().uuid('Identificador inválido.');

function parseOptionalPrice(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return value;
  const normalized = String(value).trim().replace(/\s/g, '').replace(',', '.');
  if (!normalized) return null;
  return Number(normalized);
}

export const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').max(160),
  password: z.string().min(6, 'A senha deve ter ao menos 6 caracteres.').max(200),
});

export function createCategorySchema() {
  return z
    .object({
      name: z.string().trim().min(2, 'Informe ao menos 2 caracteres para o nome.').max(80),
      slug: z.string().trim().max(120).optional().default(''),
      description: z.string().trim().max(600).optional().default(''),
    })
    .transform((data, ctx) => {
      const resolvedSlug = slugify(data.slug || data.name);
      if (!resolvedSlug || !slugRegex.test(resolvedSlug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['slug'],
          message: 'Slug inválido. Use letras minúsculas, números e hífens.',
        });
        return z.NEVER;
      }
      return {
        name: data.name,
        slug: resolvedSlug,
        description: data.description,
      };
    });
}

export function createProductSchema(allowedAffiliateHosts) {
  return z
    .object({
      name: z.string().trim().min(2, 'O nome deve ter ao menos 2 caracteres.').max(160),
      slug: z.string().trim().max(120).optional().default(''),
      description: z.string().trim().max(6000).optional().default(''),
      image_url: z.string().trim().max(1000).optional().nullable().default(null),
      price: z.preprocess(
        parseOptionalPrice,
        z
          .number({ message: 'Informe um preço válido.' })
          .finite('Informe um preço válido.')
          .min(0, 'O preço não pode ser negativo.')
          .max(999999.99, 'Preço acima do limite permitido.')
      ),
      original_price: z.preprocess(
        parseOptionalPrice,
        z
          .number({ message: 'Preço anterior inválido.' })
          .finite('Preço anterior inválido.')
          .min(0, 'O preço anterior não pode ser negativo.')
          .max(999999.99, 'Preço anterior acima do limite permitido.')
          .nullable()
          .optional()
          .default(null)
      ),
      affiliate_url: z.string().trim().min(1, 'Informe o link de afiliado da Hotmart.').max(1000),
      publication_status: z.enum(PUBLICATION_STATUSES).default('draft'),
      availability_status: z.enum(AVAILABILITY_STATUSES).default('pending_verification'),
      featured: z.coerce.boolean().default(false),
      is_provisional: z.coerce.boolean().default(false),
      category_ids: z.array(uuidSchema).max(15).optional().default([]),
      mark_checked: z.coerce.boolean().optional().default(false),
    })
    .superRefine((data, ctx) => {
      const resolvedSlug = slugify(data.slug || data.name);
      if (!resolvedSlug || !slugRegex.test(resolvedSlug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['slug'],
          message: 'Slug inválido. Use letras minúsculas, números e hífens.',
        });
      }

      const affiliateCheck = validateAffiliateUrl(data.affiliate_url, allowedAffiliateHosts);
      if (!affiliateCheck.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['affiliate_url'],
          message: affiliateCheck.reason,
        });
      }

      const imageCheck = validateImageUrl(data.image_url);
      if (!imageCheck.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['image_url'],
          message: imageCheck.reason,
        });
      }

      if (data.original_price !== null && data.original_price <= data.price) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['original_price'],
          message:
            'O preço anterior deve ser maior que o preço atual ou ficar em branco.',
        });
      }
    })
    .transform((data) => {
      const imageCheck = validateImageUrl(data.image_url);
      return {
        name: data.name,
        slug: slugify(data.slug || data.name),
        description: data.description,
        image_url: imageCheck.url,
        price: Number(data.price.toFixed(2)),
        original_price:
          data.original_price !== null ? Number(data.original_price.toFixed(2)) : null,
        affiliate_url: data.affiliate_url.trim(),
        publication_status: data.publication_status,
        availability_status: data.availability_status,
        featured: data.featured,
        is_provisional: data.is_provisional,
        category_ids: [...new Set(data.category_ids)],
        last_checked_at: data.mark_checked ? new Date().toISOString() : undefined,
      };
    });
}

export const productPatchSchema = z
  .object({
    publication_status: z.enum(PUBLICATION_STATUSES).optional(),
    availability_status: z.enum(AVAILABILITY_STATUSES).optional(),
    featured: z.boolean().optional(),
    is_provisional: z.boolean().optional(),
    mark_checked: z.boolean().optional(),
  })
  .strict();

export function parseCatalogParams(searchParams) {
  const get = (key) => (searchParams?.get ? searchParams.get(key) : null);

  const q = String(get('q') ?? '').trim().slice(0, 120);
  const category = String(get('categoria') ?? '').trim().toLowerCase().slice(0, 120);
  const rawSort = String(get('ordenar') ?? 'relevancia').trim().toLowerCase();
  const sort = ['relevancia', 'recentes', 'preco_asc', 'preco_desc'].includes(rawSort)
    ? rawSort
    : 'relevancia';

  const rawMin = parseOptionalPrice(get('min'));
  const rawMax = parseOptionalPrice(get('max'));
  const minPrice = rawMin !== null && Number.isFinite(rawMin) && rawMin >= 0 ? rawMin : null;
  const maxPrice = rawMax !== null && Number.isFinite(rawMax) && rawMax >= 0 ? rawMax : null;

  const rawPage = Number.parseInt(String(get('pagina') ?? '1'), 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.min(rawPage, 1000) : 1;

  const rawLimit = Number.parseInt(String(get('limite') ?? DEFAULT_PAGE_SIZE), 10);
  const pageSize =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;

  return {
    q,
    category: category && slugRegex.test(category) ? category : '',
    minPrice,
    maxPrice,
    sort,
    page,
    pageSize,
  };
}

export function formatZodErrors(error) {
  const fieldErrors = {};
  for (const issue of error.issues || []) {
    const key = issue.path?.[0] ? String(issue.path[0]) : '_form';
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}
