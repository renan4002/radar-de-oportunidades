import { z } from 'zod';
import { jsonResponse, requireAdminApi } from '../../../../lib/auth.js';
import { createCategorySchema, formatZodErrors } from '../../../../lib/validation.js';

const uuidSchema = z.string().uuid();

export async function PATCH(context) {
  const guard = await requireAdminApi(context);
  if (guard.response) return guard.response;

  const idCheck = uuidSchema.safeParse(context.params.id);
  if (!idCheck.success) {
    return jsonResponse({ error: 'ID de categoria inválido.' }, 400);
  }

  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: 'JSON inválido.' }, 400);
  }

  const parsed = createCategorySchema().safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      {
        error: 'Revise os campos da categoria.',
        fieldErrors: formatZodErrors(parsed.error),
      },
      400
    );
  }

  const { data, error } = await guard.ctx.supabase
    .from('categories')
    .update(parsed.data)
    .eq('id', idCheck.data)
    .select('id, name, slug, description, created_at')
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return jsonResponse(
      {
        error: duplicate
          ? 'Já existe outra categoria com este slug.'
          : 'Não foi possível atualizar a categoria.',
      },
      duplicate ? 409 : 400
    );
  }

  if (!data) {
    return jsonResponse({ error: 'Categoria não encontrada.' }, 404);
  }

  return jsonResponse({ category: data });
}

export async function DELETE(context) {
  const guard = await requireAdminApi(context);
  if (guard.response) return guard.response;

  const idCheck = uuidSchema.safeParse(context.params.id);
  if (!idCheck.success) {
    return jsonResponse({ error: 'ID de categoria inválido.' }, 400);
  }

  const { error, count } = await guard.ctx.supabase
    .from('categories')
    .delete({ count: 'exact' })
    .eq('id', idCheck.data);

  if (error) {
    return jsonResponse({ error: 'Não foi possível excluir a categoria.' }, 400);
  }
  if (count === 0) {
    return jsonResponse({ error: 'Categoria não encontrada.' }, 404);
  }

  return jsonResponse({ ok: true });
}
