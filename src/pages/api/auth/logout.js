import { getRuntimeEnv, isSupabaseConfigured } from '../../../lib/env.js';
import { createSessionSupabaseClient } from '../../../lib/supabase.js';

export async function POST({ request, cookies }) {
  const env = await getRuntimeEnv();

  if (isSupabaseConfigured(env)) {
    try {
      const supabase = createSessionSupabaseClient(request, cookies, env);
      await supabase?.auth.signOut();
    } catch {
      // Prossegue limpando sessão/navegador mesmo se o Supabase falhar
    }
  }

  const accept = request.headers.get('accept') || '';
  if (accept.includes('application/json')) {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Clear-Site-Data': '"cookies", "storage", "cache"',
      },
    });
  }

  return new Response(null, {
    status: 303,
    headers: {
      Location: '/admin/login?saiu=1',
      'Cache-Control': 'no-store',
      'Clear-Site-Data': '"cookies", "storage", "cache"',
    },
  });
}
