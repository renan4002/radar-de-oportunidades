import { jsonResponse, requireAdminApi } from '../../../../lib/auth.js';
import { fetchAdminCategories } from '../../../../lib/admin.js';
import { createCategorySchema, formatZodErrors } from '../../../../lib/validation.js';

export async function GET(context) {
  const guard = await requireAdminApi(context);
  if (guard.response) return guard.response;

  const result = await fetchAdminCategories(guard.ctx.supabase);
  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.schemaMissing ? 503 : 500);
  }
  return jsonResponse({ categories: result.categories });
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
    .insert(parsed.data)
    .select('id, name, slug, description, created_at')
    .single();

  if (error) {
    const duplicate = error.code === '23505';
    return jsonResponse(
      {
        error: duplicate
          ? 'Já existe uma categoria com este slug.'
          : 'Não foi possível criar a categoria.',
      },
      duplicate ? 409 : 400
    );
  }

  return jsonResponse({ category: data }, 201);
}
