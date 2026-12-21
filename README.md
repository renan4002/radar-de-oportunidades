# Radar de Oportunidades

Plataforma editorial minimalista de curadoria e divulgação de produtos digitais como afiliado, iniciando exclusivamente pela **Hotmart**.

Construída com **Astro 7 (JavaScript)**, **@astrojs/cloudflare 15 (Cloudflare Workers com Static Assets)**, **Supabase (PostgreSQL, Auth e Storage)** e **Vitest**.

## Funcionalidades principais

### Área pública
- **`/`** — Página inicial com apresentação editorial, produtos em destaque, categorias e publicações recentes.
- **`/catalogo`** — Pesquisa por nome e descrição, filtro por categoria, faixa de preço mínimo/máximo, ordenação (`relevancia`, `recentes`, `preco_asc`, `preco_desc`), paginação e estados de carregamento/erro/vazio.
- **`/categoria/[slug]`** — Listagem filtrada por categoria com paginação.
- **`/produto/[slug]`** — Detalhes individuais, preço atual, preço anterior (apenas quando válido e maior que o atual), disponibilidade manual, data de última verificação/atualização, aviso de afiliado Hotmart e botão desabilitado quando indisponível ou pendente.
- **`/go/[slug]`** — Redirecionamento controlado HTTP 302 com validação de status, allowlist de domínios Hotmart, sanitização/preservação de UTMs e registro anônimo de cliques.
- **`/sobre`**, **`/privacidade`**, **`/afiliados`**, **`/sitemap.xml`**, **`/robots.txt`** e **`/404`**.

### Painel administrativo privado (`/admin`)
- Autenticação privada com Supabase Auth (sem cadastro público).
- Validação de autorização no servidor e no banco (`public.admin_users` + `public.is_admin()`).
- Dashboard com estatísticas de cliques (total, 7 dias, 30 dias, top produtos, origens UTM) e contadores por status.
- CRUD completo de produtos e categorias (múltiplas categorias por produto, upload de imagens no Supabase Storage com validação de assinatura mágica, status de publicação, disponibilidade manual e destaque).

## Requisitos

- Node.js `>= 22`
- Conta no Supabase (plano gratuito)
- Conta na Cloudflare (opcional, apenas quando for publicar)

## Como executar localmente

1. **Instale as dependências:**
   ```bash
   npm install
   ```
   *(No Windows PowerShell com política restrita a scripts `.ps1`, use `npm.cmd install`.)*

2. **Configure as variáveis de ambiente:**
   Copie `.env.example` para `.env` (e `.dev.vars.example` para `.dev.vars` para o runtime local `workerd`):
   - `PUBLIC_SUPABASE_URL` — URL do seu projeto Supabase.
   - `PUBLIC_SUPABASE_PUBLISHABLE_KEY` — chave pública/publishable (`sb_publishable_...`).
   - `SUPABASE_SECRET_KEY` — chave secreta (`sb_secret_...`), **opcional para desenvolvimento local e estritamente server-side**. Nunca compartilhe ou versione.
   - `PUBLIC_SITE_URL` — `http://localhost:4321` em desenvolvimento.

3. **Aplique as migrations SQL no Supabase:**
   No painel do Supabase (**SQL Editor**), execute em ordem:
   1. `supabase/migrations/0001_initial_schema.sql`
   2. `supabase/migrations/0002_rls_and_functions.sql`
   3. `supabase/migrations/0003_storage_setup.sql`

   *(Opcional para testes visuais: `supabase/seed_demo.sql` cria 4 categorias demonstrativas.)*

4. **Crie seu primeiro usuário administrador:**
   - No Supabase: **Authentication → Users → Add user** (crie com e-mail e senha fortes).
   - Copie o `UUID` do usuário criado e execute no SQL Editor:
     ```sql
     INSERT INTO public.admin_users (user_id, role)
     VALUES ('SEU-UUID-AQUI', 'owner')
     ON CONFLICT (user_id) DO NOTHING;
     ```

5. **Inicie o servidor local:**
   ```bash
   npm run dev
   ```
   Acesse `http://localhost:4321` e `http://localhost:4321/admin/login`.

## Testes e build

```bash
npm test      # Executa a suíte Vitest (31 testes)
npm run build # Gera o build de produção para Cloudflare Workers
npm run preview # Executa o build localmente no runtime workerd
```

## Documentação complementar

- [Arquitetura](docs/architecture.md)
- [Banco de dados e migrations](docs/database.md)
- [Segurança e privacidade](docs/security.md)
- [Guia de implantação (Cloudflare)](docs/deploy.md)
- [Status da implementação](IMPLEMENTATION_STATUS.md)
