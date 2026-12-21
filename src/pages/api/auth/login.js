import { getRuntimeEnv, isSupabaseConfigured } from '../../../lib/env.js';
import {
  createSessionSupabaseClient,
  createServiceSupabaseClient,
  isSchemaMissingError,
} from '../../../lib/supabase.js';
import { jsonResponse } from '../../../lib/auth.js';
import { formatZodErrors, loginSchema } from '../../../lib/validation.js';
import { sanitizeNextPath } from '../../../lib/security.js';

export async function POST({ request, cookies }) {
  const env = await getRuntimeEnv();
  if (!isSupabaseConfigured(env)) {
    return jsonResponse({ error: 'Supabase não está configurado neste ambiente.' }, 503);
  }

  let body;
  const contentType = request.headers.get('content-type') || '';
  try {
    if (contentType.includes('application/json')) {
      body = await request.json();
    } else {
      const formData = await request.formData();
      body = {
        email: String(formData.get('email') ?? ''),
        password: String(formData.get('password') ?? ''),
        next: String(formData.get('next') ?? '/admin'),
      };
    }
  } catch {
    return jsonResponse({ error: 'Corpo da requisição inválido.' }, 400);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      {
        error: 'Verifique os dados informados.',
        fieldErrors: formatZodErrors(parsed.error),
      },
      400
    );
  }

  const supabase = createSessionSupabaseClient(request, cookies, env);
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data?.user) {
    return jsonResponse({ error: 'E-mail ou senha inválidos.' }, 401);
  }

  // Confirma se o usuário autenticado está autorizado em public.admin_users
  const adminClient = createServiceSupabaseClient(env) || supabase;
  const { data: adminRow, error: adminError } = await adminClient
    .from('admin_users')
    .select('user_id, role')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (adminError) {
    await supabase.auth.signOut();
    return jsonResponse(
      {
        error: isSchemaMissingError(adminError)
          ? 'As migrations SQL do banco ainda não foram aplicadas.'
          : 'Não foi possível validar suas permissões administrativas.',
      },
      503
    );
  }

  if (!adminRow) {
    await supabase.auth.signOut();
    return jsonResponse(
      { error: 'Acesso negado: esta conta não está autorizada como administradora.' },
      403
    );
  }

  const nextPath = sanitizeNextPath(body?.next, '/admin');

  if (!contentType.includes('application/json')) {
    return new Response(null, {
      status: 303,
      headers: {
        Location: nextPath,
        'Cache-Control': 'no-store',
      },
    });
  }

  return jsonResponse({
    ok: true,
    redirectTo: nextPath,
    user: { id: data.user.id, email: data.user.email, role: adminRow.role },
  });
}
