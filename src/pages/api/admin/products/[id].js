import { z } from 'zod';
import { jsonResponse, requireAdminApi } from '../../../../lib/auth.js';
import {
  deleteAdminProduct,
  fetchAdminProductById,
  updateAdminProduct,
} from '../../../../lib/admin.js';
import { parseAllowedAffiliateHosts } from '../../../../lib/security.js';
import {
  createProductSchema,
  formatZodErrors,
  productPatchSchema,
} from '../../../../lib/validation.js';

const uuidSchema = z.string().uuid();

export async function GET(context) {
  const guard = await requireAdminApi(context);
  if (guard.response) return guard.response;

  const idCheck = uuidSchema.safeParse(context.params.id);
  if (!idCheck.success) {
    return jsonResponse({ error: 'ID de produto inválido.' }, 400);
  }

  const result = await fetchAdminProductById(guard.ctx.supabase, idCheck.data);
  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.notFound ? 404 : 500);
  }
  return jsonResponse({ product: result.product });
}

export async function PATCH(context) {
  const guard = await requireAdminApi(context);
  if (guard.response) return guard.response;

  const idCheck = uuidSchema.safeParse(context.params.id);
  if (!idCheck.success) {
    return jsonResponse({ error: 'ID de produto inválido.' }, 400);
  }

  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: 'JSON inválido.' }, 400);
  }

  // Permite atualização rápida de status/destaque ou atualização completa do formulário
  const quickCheck = productPatchSchema.safeParse(body);
  if (quickCheck.success && Object.keys(quickCheck.data).length > 0) {
    const updatePayload = {
      ...quickCheck.data,
      last_checked_at: quickCheck.data.mark_checked ? new Date().toISOString() : undefined,
    };
    delete updatePayload.mark_checked;

    const result = await updateAdminProduct(guard.ctx.supabase, idCheck.data, updatePayload, {
      syncCategories: false,
    });
    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status || 400);
    }
    return jsonResponse({ product: result.product });
  }

  const allowedHosts = parseAllowedAffiliateHosts(guard.ctx.env.ALLOWED_AFFILIATE_HOSTS);
  const fullSchema = createProductSchema(allowedHosts);
  const parsed = fullSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      {
        error: 'Revise os campos do formulário.',
        fieldErrors: formatZodErrors(parsed.error),
      },
      400
    );
  }

  const result = await updateAdminProduct(guard.ctx.supabase, idCheck.data, parsed.data, {
    syncCategories: true,
  });
  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.status || 400);
  }

  return jsonResponse({ product: result.product });
}

export async function DELETE(context) {
  const guard = await requireAdminApi(context);
  if (guard.response) return guard.response;

  const idCheck = uuidSchema.safeParse(context.params.id);
  if (!idCheck.success) {
    return jsonResponse({ error: 'ID de produto inválido.' }, 400);
  }

  const result = await deleteAdminProduct(guard.ctx.supabase, idCheck.data);
  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.status || 400);
  }

  return jsonResponse({ ok: true });
}
