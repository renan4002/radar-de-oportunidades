# Arquitetura — Radar de Oportunidades

## Visão geral

O projeto adota **Astro 7** em modo `output: 'server'` com o adaptador **`@astrojs/cloudflare` v15**, executando sobre **Cloudflare Workers com Static Assets** (`cloudflare.config.ts`).

Essa escolha evita misturar configurações legadas de Cloudflare Pages com Workers e permite que `astro dev` / `astro preview` rodem no runtime real `workerd`.

## Decisões técnicas principais

- **JavaScript** no código-fonte (`src/` e `tests/`) com `jsconfig.json` para aliases (`@/*`).
- **`session: false` no Astro** — a sessão administrativa utiliza cookies `HttpOnly` gerenciados diretamente pelo `@supabase/ssr`, eliminando a necessidade de provisionar Cloudflare KV adicional.
- **Separação de clientes Supabase (`src/lib/supabase.js`)**:
  - `createPublicSupabaseClient(env)` — chave `sb_publishable_...`, respeita RLS estritamente, usado em páginas públicas e `sitemap.xml`.
  - `createSessionSupabaseClient(request, cookies, env)` — chave `sb_publishable_...` + cookies `HttpOnly` do administrador autenticado; valida sessão via `auth.getUser()`.
  - `createServiceSupabaseClient(env)` — usa `SUPABASE_SECRET_KEY` **exclusivamente no servidor**, nunca importada em componentes/scripts de navegador.
- **Configuração de ambiente unificada (`src/lib/env.js`)**: lê bindings de `cloudflare:workers` com fallback para `process.env` e `import.meta.env`.

## Estrutura de diretórios

```text
radar-de-oportunidades/
├── astro.config.mjs          # Configuração Astro 7 + @astrojs/cloudflare 15
├── cloudflare.config.ts      # Configuração unificada Cloudflare Workers (cf/config)
├── public/
│   ├── _headers              # Cabeçalhos de segurança para assets estáticos
│   ├── favicon.svg
│   └── robots.txt
├── supabase/
│   ├── config.toml
│   ├── seed_demo.sql         # Categorias demonstrativas opcionais
│   └── migrations/
│       ├── 0001_initial_schema.sql
│       ├── 0002_rls_and_functions.sql
│       └── 0003_storage_setup.sql
├── src/
│   ├── components/           # Cards, badges, paginação, formulário admin, avisos
│   ├── layouts/              # BaseLayout (público) e AdminLayout (privado)
│   ├── lib/                  # env, constants, format, security, validation, supabase, auth, catalog, admin, redirect
│   ├── middleware.js         # Security headers, CSP e proteção CSRF
│   ├── pages/
│   │   ├── index.astro
│   │   ├── catalogo.astro
│   │   ├── categoria/[slug].astro
│   │   ├── produto/[slug].astro
│   │   ├── sobre.astro
│   │   ├── privacidade.astro
│   │   ├── afiliados.astro
│   │   ├── 404.astro
│   │   ├── sitemap.xml.js
│   │   ├── go/[slug].js
│   │   ├── admin/            # login, dashboard, produtos (lista/novo/editar), categorias
│   │   └── api/              # auth (login/logout) e admin (products, categories, upload)
│   └── styles/global.css     # Sistema editorial minimalista
├── tests/                    # Suíte Vitest (31 testes)
└── docs/                     # Arquitetura, banco, segurança e deploy
```

## Fluxo de redirecionamento `/go/[slug]`

1. Valida sintaxe do `slug` (descarta tentativas de URL arbitrária).
2. Consulta produto no Supabase.
3. Confirma existência, `publication_status = 'published'` e `availability_status = 'available'`.
4. Valida `affiliate_url` contra allowlist Hotmart e protocolo HTTPS.
5. Sanitiza `utm_source`, `utm_medium` e `utm_campaign` (preservando parâmetros originais da Hotmart).
6. Registra clique anônimo (`click_events`) via chave secreta server-side ou RPC `record_product_click`.
7. Responde HTTP `302 Found` com `Cache-Control: no-store`.
