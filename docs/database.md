# Banco de Dados e Migrations — Supabase PostgreSQL

## Ordem de aplicação

As migrations em `supabase/migrations/` devem ser executadas em ordem numérica no **SQL Editor** do Supabase (ou via Supabase CLI quando vinculado ao projeto):

1. `0001_initial_schema.sql` — Cria extensões, triggers e tabelas.
2. `0002_rls_and_functions.sql` — Ativa Row Level Security (RLS), políticas de acesso, `is_admin()`, `record_product_click()` e `get_admin_click_stats()`.
3. `0003_storage_setup.sql` — Cria o bucket público `product-images` (limite 5 MB, JPEG/PNG/WebP/AVIF) e suas políticas RLS.
4. `0004_first_affiliate_product.sql` — Adiciona `is_provisional boolean NOT NULL DEFAULT false` em `products` e insere o primeiro produto real de afiliado (`https://go.hotmart.com/D109105826B`, slug `hotmart-d109105826b`) com metadados provisórios sinalizados.

## Tabelas

| Tabela | Finalidade | Acesso público (anon) | Acesso admin (`is_admin()`) |
| --- | --- | --- | --- |
| `platforms` | Plataformas de afiliados (`Hotmart` semeada) | `SELECT` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| `categories` | Categorias editoriais | `SELECT` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| `products` | Produtos digitais do catálogo | `SELECT` somente `publication_status = 'published'` | Controle total |
| `product_categories` | Relação N:N (PK composta `product_id, category_id`) | `SELECT` somente de produtos publicados | Controle total |
| `click_events` | Eventos anônimos de cliques em `/go/[slug]` | Sem leitura direta; gravação controlada via RPC `record_product_click` | `SELECT`, `DELETE` |
| `admin_users` | Lista explícita de administradores (`auth.users.id`) | Bloqueado | Apenas leitura do próprio registro (escrita só via SQL Editor / DB owner) |

## Estados dos produtos

- `publication_status`: `draft` | `published` | `archived`
- `availability_status`: `available` | `unavailable` | `pending_verification`

A disponibilidade é gerenciada **exclusivamente de forma manual** pelo administrador.

## Cadastro do primeiro administrador

Como não há cadastro público de administradores (`enable_signup = false` recomendado no Supabase Auth):

1. Crie o usuário manualmente em **Authentication → Users → Add user**.
2. Desabilite **Allow new users to sign up** em **Authentication → Sign In / Providers**.
3. Autorize o usuário no banco:
   ```sql
   INSERT INTO public.admin_users (user_id, role)
   VALUES ('UUID-DO-USUARIO', 'owner')
   ON CONFLICT (user_id) DO NOTHING;
   ```

## Dados demonstrativos

O arquivo `supabase/seed_demo.sql` contém apenas 4 categorias iniciais de exemplo (claramente identificadas como opcionais/demonstrativas). **Nenhum produto fictício é inserido automaticamente**: a migration `0004_first_affiliate_product.sql` cadastra somente o primeiro link real de afiliado (`https://go.hotmart.com/D109105826B`), com campos editoriais provisórios e `is_provisional = true`. Antes das migrations, `src/lib/firstAffiliateProduct.js` fornece o mesmo registro como bootstrap local para exibição e redirecionamento.

Consulte o passo a passo completo em **README.md → "Como administrar o catálogo de afiliados"**.
