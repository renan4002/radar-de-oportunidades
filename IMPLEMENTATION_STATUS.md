# Status da Implementação — Radar de Oportunidades

Última atualização: **2026-12-22**

## Classificação por entrega

| Área | Status | Detalhes |
| --- | --- | --- |
| Estrutura do projeto (`package.json`, `.gitignore`, `.env.example`, `astro.config.mjs`, `cloudflare.config.ts`) | **CONCLUÍDA E TESTADA** | Projeto criado com Astro 7.5.2 (JS) + `@astrojs/cloudflare` 15.0.0. Build de produção concluído sem erros (`npm run build`). |
| Identidade visual editorial minimalista | **CONCLUÍDA E TESTADA** | Paleta oficial aplicada (`#F5F2EA`, `#EAEDE5`, `#89988B`, `#343C38`, `#B99C72`, `#292D2A`, `#747A73`, `#FFFFFF`), layout responsivo mobile-first, contraste acessível. |
| Páginas públicas (`/`, `/catalogo`, `/categoria/[slug]`, `/produto/[slug]`, `/sobre`, `/privacidade`, `/afiliados`, `/404`) | **CONCLUÍDA E TESTADA** | Renderizadas em SSR no runtime real `workerd` (HTTP 200 validado). Comportamento completo de catálogo e produto validado por testes unitários; exibição com registros reais aguarda migrations no Supabase. |
| SEO técnico (`title`, `description`, Open Graph, canonical, `/sitemap.xml`, `/robots.txt`) | **CONCLUÍDA E TESTADA** | `/sitemap.xml` e `/robots.txt` validados com HTTP 200 em runtime local. Sem dados estruturados falsos de avaliações. |
| Redirecionamento controlado `/go/[slug]` | **CONCLUÍDA E TESTADA COM DADO REAL** | HTTP 302 validado em runtime local para `https://go.hotmart.com/D109105826B` (com UTMs sanitizados), lendo o produto diretamente de `public.products` no Supabase. |
| Migrations SQL (`0001` a `0004`) + `seed_demo.sql` | **CONCLUÍDA E APLICADA NO SUPABASE** | CLI `supabase` 3.7.0 instalada, projeto `krvabgzsmzeznsvhjnez` linkado e 4 migrations aplicadas via `supabase db push --remote`. Primeiro produto real gravado em `public.products` (`https://go.hotmart.com/D109105826B`, `is_provisional = true`); `config push` desativou signup público. |
| Painel administrativo (`/admin`, login/logout, dashboard, CRUD produtos/categorias, upload Storage) | **IMPLEMENTADA, MAS AGUARDANDO CREDENCIAIS** | Proteção de rotas verificada (`GET /admin` → 302 login; `GET /api/admin/products` → 401; CSRF cross-origin → 403). Fluxos CRUD e dashboard testados com mocks. Login real e Storage aguardam aplicação das migrations e criação do primeiro usuário em `admin_users`. |
| Segurança (RLS, CSRF, CSP, headers, allowlist Hotmart, magic-bytes upload, anti open-redirect) | **CONCLUÍDA E TESTADA** | Cabeçalhos HTTP validados em runtime real (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `CSP`) + testes unitários cobrindo URLs, UTM, CSRF e uploads. |
| Primeiro produto real de afiliado + bootstrap | **CONCLUÍDA E PERSISTIDA NO SUPABASE** | `supabase/migrations/0004_first_affiliate_product.sql` + `src/lib/firstAffiliateProduct.js`. Registro confirmado em `public.products` e exibido pelo app sem aviso de bootstrap. |
| Testes automatizados (Vitest) | **CONCLUÍDA E TESTADA** | 6 suítes, 38 testes passando (`npm test`). |
| Documentação (`README.md`, `docs/*.md`) | **CONCLUÍDA E TESTADA** | Arquitetura, banco de dados, segurança, deploy, guia de uso e seção "Como administrar o catálogo de afiliados". |
| Implantação em produção (Cloudflare Workers) | **PENDENTE** | Preparado para deploy futuro via `cloudflare.config.ts` e `npx cf deploy`. Não publicado por exigir autorização expressa. |

## Pendências do proprietário para operação real

1. (Opcional) Preencher `SUPABASE_SECRET_KEY` localmente em `.env` e `.dev.vars` (nunca enviar pelo chat nem versionar no GitHub).
2. (Opcional) Executar `supabase/seed_demo.sql` para criar categorias iniciais de teste.
3. Criar o primeiro usuário admin em **Authentication → Users** e inserir seu UUID em `public.admin_users`.
4. Conferir e finalizar os dados provisórios do primeiro cadastro conforme README.md → "Como administrar o catálogo de afiliados".
5. Autorizar futura publicação na Cloudflare quando desejar colocar em produção.
