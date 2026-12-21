# Guia de Implantação — Cloudflare Workers (Subdomínio Gratuito)

> **Importante:** este projeto está preparado para implantação futura no plano gratuito da Cloudflare (subdomínio `*.workers.dev`), **sem compra de domínio** e **sem serviços pagos**. Nenhuma publicação em produção foi realizada automaticamente.

## Arquitetura de deploy

- **Adaptador:** `@astrojs/cloudflare` v15
- **Configuração:** `cloudflare.config.ts` (formato unificado Workers com Static Assets, entrypoint `@astrojs/cloudflare/entrypoints/server`)
- **Build:** `npm run build` → gera `./dist`

## Passo a passo quando autorizado a publicar

1. **Garanta que o banco Supabase está pronto:**
   - Migrations `0001`, `0002` e `0003` aplicadas.
   - Primeiro usuário administrador criado e inserido em `public.admin_users`.
   - Signup público desabilitado em **Authentication → Sign In / Providers**.

2. **Configure o build e variáveis públicas:**
   Em CI/CD ou no ambiente local antes de publicar:
   - `PUBLIC_SUPABASE_URL`
   - `PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `PUBLIC_SITE_URL` (URL `https://seu-projeto.<subdominio>.workers.dev` após a primeira publicação)
   - `ALLOWED_AFFILIATE_HOSTS` (`pay.hotmart.com,go.hotmart.com,hotmart.com,hotm.art`)

3. **Configure o segredo `SUPABASE_SECRET_KEY` na Cloudflare:**
   Nunca coloque `SUPABASE_SECRET_KEY` em arquivos do repositório. Configure como **Secret** no painel da Cloudflare Workers (ou CLI `cf`).

4. **Execute build e deploy (somente após autorização do proprietário):**
   ```bash
   npm run build
   npx cf deploy
   ```

5. **Validação pós-deploy:**
   - Teste `/`, `/catalogo`, `/produto/[slug]`, `/sitemap.xml` e `/robots.txt`.
   - Teste login/logout em `/admin/login`.
   - Cadastre um produto de teste, publique, valide `/go/[slug]` (302 + registro em `click_events`), e depois remova/arquive o item de teste.
   - Atualize `PUBLIC_SITE_URL` para a URL final `https://...workers.dev` para garantir tags canonical e Open Graph corretas.
