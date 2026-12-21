import { getRuntimeEnv, isSupabaseConfigured } from './env.js';
import {
  createSessionSupabaseClient,
  createServiceSupabaseClient,
  isSchemaMissingError,
} from './supabase.js';

/**
 * Valida sessão Supabase Auth via `getUser()` (verifica assinatura do JWT no servidor)
 * e confirma autorização explícita na tabela `public.admin_users`.
 */
export async function getAdminContext(request, cookies, providedEnv) {
  const env = providedEnv || (await getRuntimeEnv());

  if (!isSupabaseConfigured(env)) {
    return {
      env,
      configured: false,
      schemaReady: false,
      supabase: null,
      user: null,
      isAdmin: false,
      role: null,
      error: 'Supabase não configurado.',
    };
  }

  const supabase = createSessionSupabaseClient(request, cookies, env);
  if (!supabase) {
    return {
      env,
      configured: false,
      schemaReady: false,
      supabase: null,
      user: null,
      isAdmin: false,
      role: null,
      error: 'Não foi possível inicializar o cliente Supabase.',
    };
  }

  try {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        env,
        configured: true,
        schemaReady: true,
        supabase,
        user: null,
        isAdmin: false,
        role: null,
        error: null,
      };
    }

    // Verifica autorização administrativa explícita via tabela admin_users
    // (protegida por RLS: cada usuário lê somente a própria linha).
    const adminClient = createServiceSupabaseClient(env) || supabase;
    const { data: adminRow, error: adminError } = await adminClient
      .from('admin_users')
      .select('user_id, role')
      .eq('user_id', user.id)
      .maybeSingle();

    if (adminError) {
      return {
        env,
        configured: true,
        schemaReady: !isSchemaMissingError(adminError),
        supabase,
        user,
        isAdmin: false,
        role: null,
        error: isSchemaMissingError(adminError)
          ? 'As migrations do banco ainda não foram aplicadas.'
          : 'Não foi possível validar a permissão administrativa.',
      };
    }

    if (!adminRow) {
      return {
        env,
        configured: true,
        schemaReady: true,
        supabase,
        user,
        isAdmin: false,
        role: null,
        error: 'Esta conta não possui permissão de administrador.',
      };
    }

    return {
      env,
      configured: true,
      schemaReady: true,
      supabase,
      user,
      isAdmin: true,
      role: adminRow.role,
      error: null,
    };
  } catch {
    return {
      env,
      configured: true,
      schemaReady: false,
      supabase,
      user: null,
      isAdmin: false,
      role: null,
      error: 'Falha de comunicação com o servidor de autenticação.',
    };
  }
}

/**
 * Guardião para rotas de API `/api/admin/*`.
 * Retorna `response` (401/403/503) quando negado, ou `null` quando autorizado.
 */
export async function requireAdminApi(context) {
  const adminCtx = await getAdminContext(context.request, context.cookies);

  if (!adminCtx.configured) {
    return {
      ctx: adminCtx,
      response: jsonResponse(
        { error: 'Supabase não está configurado neste ambiente.' },
        503
      ),
    };
  }

  if (!adminCtx.user) {
    return {
      ctx: adminCtx,
      response: jsonResponse(
        { error: 'Autenticação necessária para acessar este recurso.' },
        401
      ),
    };
  }

  if (!adminCtx.schemaReady) {
    return {
      ctx: adminCtx,
      response: jsonResponse(
        { error: 'Banco de dados pendente de migrations.' },
        503
      ),
    };
  }

  if (!adminCtx.isAdmin) {
    return {
      ctx: adminCtx,
      response: jsonResponse(
        { error: 'Acesso negado. Privilégios administrativos necessários.' },
        403
      ),
    };
  }

  return { ctx: adminCtx, response: null };
}

/**
 * Resposta JSON padronizada com Cache-Control no-store para APIs administrativas.
 */
export function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}
