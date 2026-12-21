import { jsonResponse, requireAdminApi } from '../../../../lib/auth.js';
import { createAdminProduct, fetchAdminProducts } from '../../../../lib/admin.js';
import { parseAllowedAffiliateHosts } from '../../../../lib/security.js';
import { createProductSchema, formatZodErrors } from '../../../../lib/validation.js';

export async function GET(context) {
  const guard = await requireAdminApi(context);
  if (guard.response) return guard.response;

  const url = new URL(context.request.url);
  const result = await fetchAdminProducts(guard.ctx.supabase, {
    q: url.searchParams.get('q') || '',
    status: url.searchParams.get('status') || '',
    availability: url.searchParams.get('availability') || '',
  });

  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.schemaMissing ? 503 : 500);
  }
  return jsonResponse({ products: result.products });
}

export async function POST(context) {
  const guard = await requireAdminApi(context);
  if (guard.response) return guard.response;

  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: 'JSON inválido.' }, 400);
  }

  const allowedHosts = parseAllowedAffiliateHosts(guard.ctx.env.ALLOWED_AFFILIATE_HOSTS);
  const schema = createProductSchema(allowedHosts);
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return jsonResponse(
      {
        error: 'Revise os campos do formulário.',
        fieldErrors: formatZodErrors(parsed.error),
      },
      400
    );
  }

  const result = await createAdminProduct(guard.ctx.supabase, parsed.data);
  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.status || 400);
  }

  return jsonResponse({ product: result.product }, 201);
}
