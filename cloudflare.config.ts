import { bindings, defineConfig } from 'cf/config';

const optionalText = (value: string | undefined) =>
  value ? bindings.text(value) : bindings.secret();

export default defineConfig({
  worker: {
    name: 'radar-de-oportunidades',
    compatibilityDate: '2026-09-01',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: '@astrojs/cloudflare/entrypoints/server',
    env: {
      ASSETS: bindings.assets(),
      PUBLIC_SITE_URL: bindings.text(process.env.PUBLIC_SITE_URL || 'http://localhost:4321'),
      ALLOWED_AFFILIATE_HOSTS: bindings.text(
        process.env.ALLOWED_AFFILIATE_HOSTS ||
          'pay.hotmart.com,go.hotmart.com,hotmart.com,hotm.art'
      ),
      PUBLIC_SUPABASE_URL: optionalText(process.env.PUBLIC_SUPABASE_URL),
      PUBLIC_SUPABASE_PUBLISHABLE_KEY: optionalText(process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY),
      // Segredo exclusivamente server-side; defina via `.dev.vars` (local) ou segredo Cloudflare (produção)
      SUPABASE_SECRET_KEY: bindings.secret(),
    },
  },
});
