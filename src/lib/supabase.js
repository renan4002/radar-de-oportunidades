import { createClient } from '@supabase/supabase-js';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import { isSupabaseConfigured } from './env.js';

/**
 * Detecta erro do PostgREST/Postgres indicando que as migrations ainda não foram aplicadas.
 */
export function isSchemaMissingError(error) {
  if (!error) return false;
  const code = String(error.code ?? '');
  const message = String(error.message ?? '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    code === '42883' ||
    message.includes('schema cache') ||
    message.includes('does not exist')
  );
}

/**
 * Cliente público (chave publishable, respeita RLS estritamente).
 * Seguro para leitura de dados públicos no servidor.
 */
export function createPublicSupabaseClient(env) {
  if (!isSupabaseConfigured(env)) return null;

  return createClient(env.PUBLIC_SUPABASE_URL, env.PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Cliente SSR vinculado à sessão por cookies HttpOnly (chave publishable + JWT do usuário).
 */
export function createSessionSupabaseClient(request, cookies, env) {
  if (!isSupabaseConfigured(env)) return null;

  const isHttps = (() => {
    try {
      return new URL(request.url).protocol === 'https:';
    } catch {
      return false;
    }
  })();

  return createServerClient(env.PUBLIC_SUPABASE_URL, env.PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return parseCookieHeader(request.headers.get('cookie') ?? '');
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          cookies.set(name, value, {
            ...options,
            path: '/',
            httpOnly: true,
            sameSite: 'lax',
            secure: isHttps,
          });
        }
      },
    },
  });
}

/**
 * Cliente privilegiado EXCLUSIVAMENTE SERVIDOR (usa SUPABASE_SECRET_KEY).
 * NUNCA importe ou execute em scripts do navegador.
 */
export function createServiceSupabaseClient(env) {
  if (!env?.PUBLIC_SUPABASE_URL || !env?.SUPABASE_SECRET_KEY) return null;

  return createClient(env.PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
