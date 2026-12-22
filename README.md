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

## Como administrar o catálogo de afiliados

Esta seção usa como exemplo o **primeiro produto real de afiliado**, cadastrado a partir do link:

```
https://go.hotmart.com/D109105826B
```

> **Preservação do link:** o valor acima está gravado **exatamente como fornecido**, sem parâmetros extras, sem barra final e sem alteração de domínio. Todo o redirecionamento é feito por `/go/[slug]`, que valida a URL contra a allowlist Hotmart (`src/lib/constants.js`) e só acrescenta UTMs quando elas existirem na requisição.

### 1. Onde o produto foi armazenado (Supabase)

A tabela é **`public.products`**, criada em `supabase/migrations/0001_initial_schema.sql` e complementada pela migration **`supabase/migrations/0004_first_affiliate_product.sql`**, que insere este primeiro registro.

**Tela do Supabase:** abra seu projeto → **Table Editor** → selecione o schema `public` → clique em **`products`**. Você verá a linha com `slug = hotmart-d109105826b`.

Tabelas relacionadas (mesmo schema `public`):

| Tabela | Papel |
| --- | --- |
| `products` | Cadastro dos produtos (nome, slug, preço, link de afiliado, status etc.) |
| `platforms` | Plataforma `Hotmart` (já inserida pela migration `0001`) |
| `categories` | Categorias editoriais (opcional, `supabase/seed_demo.sql` cria 4 categorias de teste) |
| `product_categories` | Vínculo N:N entre `products` e `categories` |
| `click_events` | Cliques anônimos registrados em `/go/[slug]` |
| `admin_users` | Lista de usuários autorizados a usar `/admin` |

#### Campos utilizados no primeiro cadastro

| Campo | Valor gravado | Finalidade |
| --- | --- | --- |
| `id` | `a1000000-0000-4000-8000-000000000001` | Identificador estável (mesmo no bootstrap local e no banco) |
| `platform_id` | UUID da linha `slug = 'hotmart'` em `platforms` (preenchido pelo trigger `assign_default_platform()` se omitido) | Identifica a Hotmart |
| `name` | `[PROVISÓRIO] Produto Hotmart D109105826B — preencher nome` | **Provisório** — substituir pelo nome real |
| `slug` | `hotmart-d109105826b` | Usado em `/produto/hotmart-d109105826b` e `/go/hotmart-d109105826b` |
| `description` | Texto iniciado por `[PROVISÓRIO — PREENCHER]` explicando o que falta confirmar | **Provisória** — substituir pela descrição editorial |
| `image_url` | `NULL` | **Provisório** — sem imagem inventada; o cartão mostra o placeholder "Hotmart" |
| `price` | `19.90` | **Provisório** — valor `R$ 19,90` observado na página de destino; confirmar antes de divulgar |
| `original_price` | `NULL` | Sem "preço anterior" inventado |
| `affiliate_url` | `https://go.hotmart.com/D109105826B` | Link oficial do afiliado, preservado exatamente |
| `publication_status` | `published` | Visível no catálogo público |
| `availability_status` | `available` | Libera o botão de acesso à oferta |
| `featured` | `false` | Não inventa destaque editorial |
| `is_provisional` | `true` | Coluna criada na migration `0004`; exibe o selo **"Dados provisórios"** na loja, no detalhe e no painel |
| `last_checked_at` | `now()` (data da migração) | Data da verificação manual |

**Arquivos que implementam o cadastro:**

- `supabase/migrations/0004_first_affiliate_product.sql` — cria a coluna `is_provisional` e insere o registro no Supabase (`ON CONFLICT (slug) DO NOTHING`, idempotente).
- `src/lib/firstAffiliateProduct.js` — contraparte em JavaScript com **o mesmo `id`, `slug`, `affiliate_url` e campos provisórios**. É usada **apenas como bootstrap local** enquanto as migrations não forem aplicadas (`unconfigured` ou `schema_missing`). Assim o catálogo já mostra o produto e o botão funciona localmente; depois da migration, **o banco passa a ser a única fonte**.
- `src/lib/catalog.js` — `PUBLIC_PRODUCT_SELECT`, `normalizeProductRow()`, `fetchHomeData()`, `fetchPublicCatalog()`, `fetchPublicProductBySlug()` e `fetchSitemapEntries()`.
- `src/pages/go/[slug].js` + `src/lib/redirect.js` — redirecionamento controlado 302.
- `src/pages/produto/[slug].astro`, `src/components/ProductCard.astro`, `src/components/SystemNotice.astro` — exibição pública e avisos provisórios.
- `src/components/ProductForm.astro`, `src/lib/admin.js`, `src/lib/validation.js`, `src/pages/api/admin/products/` — CRUD administrativo com o campo `is_provisional`.

#### Aplicando a migration (uma vez)

1. No Supabase, abra **SQL Editor → New query**.
2. Execute em ordem: `supabase/migrations/0001_initial_schema.sql`, `0002_rls_and_functions.sql`, `0003_storage_setup.sql` e, por último, **`0004_first_affiliate_product.sql`**.
3. Confira em **Table Editor → products**: deve existir a linha `hotmart-d109105826b` com `is_provisional = true` e `affiliate_url = https://go.hotmart.com/D109105826B`.
4. Se você já havia executado `0004` antes da criação da coluna, rodá-la novamente é seguro: `ADD COLUMN IF NOT EXISTS` e `ON CONFLICT (slug) DO NOTHING` não duplicam nem sobrescrevem edições.

> **Importante:** a RLS em `public.products` permite leitura pública somente de `publication_status = 'published'` e escrita apenas para usuários presentes em `public.admin_users`. Antes de usar o painel, habilite **Authentication → Sign In / Providers → Allow new users to sign up = OFF**, crie seu usuário em **Authentication → Users → Add user** e autorize-o em **SQL Editor**:
>
> ```sql
> INSERT INTO public.admin_users (user_id, role)
> VALUES ('COLE-O-UUID-DO-USUARIO', 'owner')
> ON CONFLICT (user_id) DO NOTHING;
> ```

### 2. Como adicionar um segundo produto

**Opção A — pelo painel administrativo (recomendado):**

1. Acesse `http://localhost:4321/admin/login` (em produção, `https://SEU-DOMINIO/admin/login`).
2. Vá em **Produtos → + Novo produto** (`/admin/produtos/novo`), arquivo `src/pages/admin/produtos/novo.astro` + `src/components/ProductForm.astro`.
3. Preencha:
   - **Nome do produto** (obrigatório, 2–160 caracteres); o **slug** é gerado automaticamente ou pode ser informado manualmente.
   - **Descrição editorial** (opcional; parágrafos separados por linha em branco).
   - **Preço atual (R$)** (obrigatório; use `0` apenas se for realmente gratuito) e, se houver desconto real, **Preço anterior** (deve ser maior que o atual).
   - **Link de afiliado Hotmart (HTTPS)** (obrigatório; aceita `pay.hotmart.com`, `go.hotmart.com`, `hotmart.com` e `hotm.art`, conforme `ALLOWED_AFFILIATE_HOSTS` em `.env`).
   - **URL da imagem (HTTPS)** ou **enviar imagem** (JPEG/PNG/WebP/AVIF até 5 MB → Supabase Storage, bucket `product-images`).
   - **Status de publicação** (`Rascunho` / `Publicado` / `Arquivado`), **Disponibilidade manual** (`Disponível` / `Indisponível` / `Aguardando verificação`), **Destaque** e **Dados provisórios**.
   - **Categorias vinculadas** (se já criou categorias em `/admin/categorias`).
4. Clique em **Cadastrar produto**. O formulário envia `POST /api/admin/products` (`src/pages/api/admin/products/index.js`), valida com `createProductSchema()` (`src/lib/validation.js`) e grava em `products` + `product_categories` via `createAdminProduct()` (`src/lib/admin.js`).

**Opção B — por SQL (SQL Editor do Supabase):**

```sql
INSERT INTO public.products (
  name,
  slug,
  description,
  price,
  affiliate_url,
  publication_status,
  availability_status,
  featured,
  is_provisional
)
VALUES (
  'Nome real do segundo produto',
  'nome-real-do-segundo-produto',
  'Descrição objetiva, editorial e verificada.',
  97.00,
  'https://go.hotmart.com/COLOQUE-SEU-LINK-REAL-AQUI',
  'published',
  'available',
  false,
  false
)
ON CONFLICT (slug) DO NOTHING;
```

> Substitua os valores de exemplo pelos dados reais antes de publicar. `platform_id` é preenchido automaticamente com a Hotmart pelo trigger `trg_products_default_platform`.

### 3. Como modificar nome, descrição, imagem e preço

**Pelo painel:** `/admin/produtos` → clique em **Editar** na linha do produto (ou `/admin/produtos/a1000000-0000-4000-8000-000000000001` para o primeiro cadastro) → altere os campos → **Salvar alterações** (`PATCH /api/admin/products/[id]` → `updateAdminProduct()`).

Para o **primeiro produto**, aproveite para:
1. Substituir `[PROVISÓRIO] Produto Hotmart D109105826B — preencher nome` pelo nome real.
2. Substituir a descrição provisória pela descrição editorial conferida.
3. Informar a URL da imagem ou enviar o arquivo (o caminho público gerado pelo Storage é gravado em `image_url`).
4. Confirmar ou corrigir o preço `R$ 19,90`.
5. **Desmarcar** a opção **"Dados provisórios (aguardando confirmação)"** e salvar — isso muda `is_provisional` para `false` e remove o selo de provisório do catálogo.

**Por SQL (SQL Editor):**

```sql
UPDATE public.products
SET
  name = 'Nome real conferido',
  description = 'Descrição editorial conferida, sem promessas exageradas.',
  image_url = 'https://URL-PUBLICA-DA-IMAGEM',
  price = 19.90,
  original_price = NULL,
  is_provisional = false
WHERE slug = 'hotmart-d109105826b';
```

O campo `updated_at` é atualizado automaticamente pelo trigger `trg_products_updated_at` (`0001_initial_schema.sql`). Para enviar uma imagem sem URL externa: **Storage → product-images → Upload file**, copie a URL pública e cole em `image_url` (ou use o campo de upload do formulário admin, que passa por `/api/admin/upload` e valida a assinatura mágica do arquivo).

### 4. Como trocar o link de afiliado

**Pelo painel:** edite o produto, altere o campo **Link de afiliado Hotmart (HTTPS)** e salve.

**Por SQL:**

```sql
UPDATE public.products
SET affiliate_url = 'https://go.hotmart.com/NOVO-CODIGO-DE-AFILIADO'
WHERE slug = 'hotmart-d109105826b';
```

Regras de segurança (`src/lib/security.js`, `validateAffiliateUrl()`):
- somente HTTPS;
- host na allowlist Hotmart (`pay.hotmart.com`, `go.hotmart.com`, `hotmart.com`, `hotm.art`, configurável por `ALLOWED_AFFILIATE_HOSTS`);
- sem credenciais embutidas (`usuario:senha@`);
- o botão sempre aponta para **`/go/[slug]`**, nunca diretamente para o link gravado no banco, para que a validação e o registro de cliques funcionem.

> Se as migrations **ainda não** foram aplicadas e você está usando apenas o bootstrap local, altere `affiliate_url` em **ambos** os lugares: `supabase/migrations/0004_first_affiliate_product.sql` e `src/lib/firstAffiliateProduct.js`. Depois que o banco estiver ativo, altere somente o registro em `public.products`.

### 5. Como remover um produto

Há duas formas, dependendo do objetivo:

- **Ocultar sem perder histórico (recomendado):** arquivar. No painel, use o botão **Arquivar** em `/admin/produtos` ou mude **Status de publicação** para `Arquivado`. Por SQL:
  ```sql
  UPDATE public.products
  SET publication_status = 'archived'
  WHERE slug = 'hotmart-d109105826b';
  ```
  O produto sai do catálogo, da Home, do sitemap e do `/go/[slug]` (404), mas continua no banco e no dashboard de cliques.
- **Excluir definitivamente:** no painel, abra a edição do produto → **Excluir produto** → **Confirmar exclusão** (`DELETE /api/admin/products/[id]` → `deleteAdminProduct()`). Por SQL:
  ```sql
  DELETE FROM public.products
  WHERE slug = 'hotmart-d109105826b';
  ```
  Por causa das chaves estrangeiras `ON DELETE CASCADE` (`0001_initial_schema.sql`), os vínculos em `product_categories` e os eventos em `click_events` desse produto também são removidos.

### 6. Como controlar a publicação no catálogo

`publication_status` (`src/lib/constants.js`, `PUBLICATION_STATUSES`):

| Valor | Visível no catálogo? | Botão `/go/[slug]` |
| --- | --- | --- |
| `draft` (Rascunho) | Não | 404 |
| `published` (Publicado) | Sim | Liberado se `availability_status = 'available'` |
| `archived` (Arquivado) | Não | 404 |

`availability_status` (`AVAILABILITY_STATUSES`) controla o botão **somente para produtos publicados**:

| Valor | Botão na página do produto | `/go/[slug]` |
| --- | --- | --- |
| `available` (Disponível) | Ativo: "Acessar oferta na Hotmart →" | 302 para `affiliate_url` |
| `pending_verification` (Aguardando verificação) | Desabilitado | 409 |
| `unavailable` (Indisponível) | Desabilitado | 409 |

**No painel:** `/admin/produtos` tem ações rápidas **Publicar / Arquivar** e **Destacar / Remover destaque** (`PATCH` com `productPatchSchema` em `src/lib/validation.js`). Na edição, use os seletores **Status de publicação** e **Disponibilidade manual**.

**Por SQL:**

```sql
-- Publicar e liberar o botão
UPDATE public.products
SET publication_status = 'published', availability_status = 'available'
WHERE slug = 'hotmart-d109105826b';

-- Pausar o botão sem remover o produto do catálogo
UPDATE public.products
SET availability_status = 'unavailable'
WHERE slug = 'hotmart-d109105826b';

-- Retirar do catálogo
UPDATE public.products
SET publication_status = 'draft'
WHERE slug = 'hotmart-d109105826b';
```

### 7. Como verificar se o botão está direcionando corretamente

1. **Página pública:** abra `http://localhost:4321/produto/hotmart-d109105826b`. O botão **"Acessar oferta na Hotmart →"** deve estar ativo e ter `href="/go/hotmart-d109105826b"` (gerado em `src/pages/produto/[slug].astro` quando `isProductPurchasable()` retorna `true`).
2. **Linha de comando (teste decisivo):**
   ```bash
   curl -i http://localhost:4321/go/hotmart-d109105826b
   ```
   A resposta esperada é:
   ```http
   HTTP/1.1 302 Found
   Location: https://go.hotmart.com/D109105826B
   ```
   O `Location` deve ser **exatamente** o link fornecido, sem alteração de domínio, caminho ou parâmetros.
3. **Com UTMs:**
   ```bash
   curl -i "http://localhost:4321/go/hotmart-d109105826b?utm_source=newsletter&utm_campaign=outono"
   ```
   O `Location` mantém `https://go.hotmart.com/D109105826B` e acrescenta `?utm_source=newsletter&utm_campaign=outono&src=newsletter` (função `buildAffiliateRedirectUrl()` em `src/lib/security.js`).
4. **No navegador:** abra DevTools → **Network** → marque **Preserve log** → clique no botão → confira o `302` e o destino `go.hotmart.com/D109105826B` (a Hotmart então redireciona para a página oficial do produto).
5. **Clique registrado:** após aplicar as migrations, abra **Table Editor → click_events** no Supabase; cada clique no `/go/[slug]` gera uma linha com `product_id`, `clicked_at` e, quando presentes, `source`, `medium` e `campaign` (sem IP ou dados pessoais). O dashboard `/admin` mostra os totais via RPC `get_admin_click_stats()`.
6. **Códigos de bloqueio esperados:** `404` para rascunho/arquivado ou slug inválido, `409` para `unavailable`/`pending_verification`, `422` para link fora da allowlist Hotmart, `503` se o banco estiver inacessível e sem bootstrap.

### 8. Checklist para concluir o primeiro cadastro

- [ ] Aplicar `supabase/migrations/0001` a `0004` no **SQL Editor**.
- [ ] Confirmar em **Table Editor → products** que `hotmart-d109105826b` existe com `affiliate_url = https://go.hotmart.com/D109105826B`.
- [ ] Preencher nome, descrição editorial, imagem e confirmar o preço `R$ 19,90` em `/admin/produtos`.
- [ ] Desmarcar **"Dados provisórios (aguardando confirmação)"** (`is_provisional = false`).
- [ ] Rodar `curl -i http://localhost:4321/go/hotmart-d109105826b` e conferir `Location: https://go.hotmart.com/D109105826B`.
- [ ] Testar a suíte com `npm.cmd test` (38 testes) antes de publicar em produção.
