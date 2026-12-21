# Status da Implementação — Radar de Oportunidades

Última atualização: **2026-12-21**

## Classificação por entrega

| Área | Status | Detalhes |
| --- | --- | --- |
| Estrutura do projeto (`package.json`, `.gitignore`, `.env.example`, `astro.config.mjs`, `cloudflare.config.ts`) | **CONCLUÍDA E TESTADA** | Projeto criado com Astro 7.5.2 (JS) + `@astrojs/cloudflare` 15.0.0. Build de produção concluído sem erros (`npm run build`). |
| Identidade visual editorial minimalista | **CONCLUÍDA E TESTADA** | Paleta oficial aplicada (`#F5F2EA`, `#EAEDE5`, `#89988B`, `#343C38`, `#B99C72`, `#292D2A`, `#747A73`, `#FFFFFF`), layout responsivo mobile-first, contraste acessível. |
| Páginas públicas (`/`, `/catalogo`, `/categoria/[slug]`, `/produto/[slug]`, `/sobre`, `/privacidade`, `/afiliados`, `/404`) | **CONCLUÍDA E TESTADA** | Renderizadas em SSR no runtime real `workerd` (HTTP 200 validado). Comportamento completo de catálogo e produto validado por testes unitários; exibição com registros reais aguarda migrations no Supabase. |
| SEO técnico (`title`, `description`, Open Graph, canonical, `/sitemap.xml`, `/robots.txt`) | **CONCLUÍDA E TESTADA** | `/sitemap.xml` e `/robots.txt` validados com HTTP 200 em runtime local. Sem dados estruturados falsos de avaliações. |
| Redirecionamento controlado `/go/[slug]` | **IMPLEMENTADA, MAS NÃO VALIDADA EM AMBIENTE REAL** | Fluxo completo testado via Vitest (302, UTMs, 404, 409 indisponível/pendente, 422 link inválido, 503 erro DB). Validação ponta a ponta com produto real depende de migrations e dados no Supabase. |
| Migrations SQL (`0001`, `0002`, `0003`) + `seed_demo.sql` | **IMPLEMENTADA, MAS AGUARDANDO CREDENCIAIS** | Migrations versionadas prontas em `supabase/migrations/`. Conectividade HTTPS com `krvabgzsmzeznsvhjnez.supabase.co` confirmada (`PGRST205`), porém execução DDL exige acesso ao SQL Editor / credencial administrativa do Supabase. |
| Painel administrativo (`/admin`, login/logout, dashboard, CRUD produtos/categorias, upload Storage) | **IMPLEMENTADA, MAS AGUARDANDO CREDENCIAIS** | Proteção de rotas verificada (`GET /admin` → 302 login; `GET /api/admin/products` → 401; CSRF cross-origin → 403). Fluxos CRUD e dashboard testados com mocks. Login real e Storage aguardam aplicação das migrations e criação do primeiro usuário em `admin_users`. |
| Segurança (RLS, CSRF, CSP, headers, allowlist Hotmart, magic-bytes upload, anti open-redirect) | **CONCLUÍDA E TESTADA** | Cabeçalhos HTTP validados em runtime real (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `CSP`) + testes unitários cobrindo URLs, UTM, CSRF e uploads. |
| Testes automatizados (Vitest) | **CONCLUÍDA E TESTADA** | 5 suítes, 31 testes passando (`npm test`). |
| Documentação (`README.md`, `docs/*.md`) | **CONCLUÍDA E TESTADA** | Arquitetura, banco de dados, segurança, deploy e guia de uso criados. |
| Implantação em produção (Cloudflare Workers) | **PENDENTE** | Preparado para deploy futuro via `cloudflare.config.ts` e `npx cf deploy`. Não publicado por exigir autorização expressa. |

## Pendências do proprietário para operação real

1. Preencher `SUPABASE_SECRET_KEY` localmente em `.env` e `.dev.vars` (nunca enviar pelo chat nem versionar no GitHub).
2. Executar no SQL Editor do Supabase, em ordem:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_and_functions.sql`
   - `supabase/migrations/0003_storage_setup.sql`
3. (Opcional) Executar `supabase/seed_demo.sql` para criar categorias iniciais de teste.
4. Desabilitar signup público em **Authentication → Sign In / Providers** no Supabase.
5. Criar o primeiro usuário admin em **Authentication → Users** e inserir seu UUID em `public.admin_users`.
6. Autorizar futura publicação na Cloudflare quando desejar colocar em produção.
