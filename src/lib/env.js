let cfEnvPromise = null;

async function readCloudflareEnv() {
  if (!cfEnvPromise) {
    cfEnvPromise = import('cloudflare:workers')
      .then((mod) => mod?.env || {})
      .catch(() => ({}));
  }
  return cfEnvPromise;
}

/**
 * Lê variáveis de ambiente de forma compatível com:
 * 1. Cloudflare Workers (`cloudflare:workers` env bindings / secrets)
 * 2. Astro dev / Node.js (`process.env` e `import.meta.env`)
 */
export async function getRuntimeEnv() {
  const cfEnv = await readCloudflareEnv();
  const nodeEnv = typeof process !== 'undefined' && process?.env ? process.env : {};
  const metaEnv = typeof import.meta !== 'undefined' && import.meta?.env ? import.meta.env : {};

  const pick = (key, fallback = '') => {
    const val = cfEnv[key] ?? nodeEnv[key] ?? metaEnv[key];
    return typeof val === 'string' ? val.trim() : fallback;
  };

  return {
    PUBLIC_SUPABASE_URL: pick('PUBLIC_SUPABASE_URL'),
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: pick('PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
    SUPABASE_SECRET_KEY: pick('SUPABASE_SECRET_KEY'),
    PUBLIC_SITE_URL: pick('PUBLIC_SITE_URL', 'http://localhost:4321'),
    ALLOWED_AFFILIATE_HOSTS: pick(
      'ALLOWED_AFFILIATE_HOSTS',
      'pay.hotmart.com,go.hotmart.com,hotmart.com,hotm.art'
    ),
  };
}

/**
 * Retorna true somente quando URL e chave pública do Supabase estão preenchidas.
 */
export function isSupabaseConfigured(env) {
  return Boolean(
    env?.PUBLIC_SUPABASE_URL &&
      env?.PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
      env.PUBLIC_SUPABASE_URL.startsWith('https://') &&
      !env.PUBLIC_SUPABASE_PUBLISHABLE_KEY.includes('substitua_aqui')
  );
}
