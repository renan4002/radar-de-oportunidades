# Segurança e Privacidade

## Segredos e variáveis de ambiente

- `.env` e `.dev.vars` estão listados no `.gitignore`.
- `.env.example` e `.dev.vars.example` contêm apenas placeholders ou valores vazios.
- `SUPABASE_SECRET_KEY` **não** possui prefixo `PUBLIC_`, não é enviada ao navegador e nunca deve ser versionada no GitHub.
- `PUBLIC_SUPABASE_PUBLISHABLE_KEY` substitui a antiga chave `anon` e só acessa o que o RLS permite.

## Autenticação e autorização administrativa

1. **Verificação no servidor**: todas as rotas `/admin/*` e `/api/admin/*` executam `supabase.auth.getUser()` (validando o JWT junto ao Supabase Auth, não apenas confiando em cookies).
2. **Autorização explícita**: além da autenticação, o usuário precisa existir em `public.admin_users`.
3. **Defesa no banco (RLS)**: mesmo em acesso direto à API REST do Supabase, políticas RLS garantem que somente `public.is_admin()` possa criar, editar, publicar, arquivar ou excluir registros.
4. **Sem cadastro público**: nenhuma tela ou endpoint público cria contas de usuário ou administradores.
5. **Logout completo**: `POST /api/auth/logout` chama `signOut()` e envia `Clear-Site-Data: "cookies", "storage", "cache"`.

## Proteção contra redirecionamento aberto e XSS

- `/go/[slug]` **nunca** aceita URL de destino por query string.
- Todo `affiliate_url` é validado no cadastro e novamente no redirecionamento: apenas `https:`, sem credenciais embutidas, e pertencente à allowlist `ALLOWED_AFFILIATE_HOSTS` (padrão: `pay.hotmart.com`, `go.hotmart.com`, `hotmart.com`, `hotm.art`).
- O parâmetro `next` pós-login aceita somente caminhos internos `/admin...`.
- Uploads em `/api/admin/upload` verificam tamanho (<= 5 MB) e assinatura mágica dos bytes (JPEG, PNG, WebP, AVIF), rejeitando SVGs e executáveis.
- Nenhum código administrativo usa `innerHTML` para dados dinâmicos.

## Cabeçalhos HTTP e CSRF

- `src/middleware.js` e `public/_headers` aplicam:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), geolocation=(), microphone=(), payment=()`
  - `Cross-Origin-Opener-Policy: same-origin-allow-popups`
  - `Content-Security-Policy`
  - `Cache-Control: no-store` e `X-Robots-Tag: noindex, nofollow` em `/admin` e `/api/`
- Requisições mutáveis em `/api/*` (`POST`, `PUT`, `PATCH`, `DELETE`) validam `Origin` / `Referer` / `Sec-Fetch-Site` contra CSRF.

## Privacidade (minimização de dados)

- Visitantes públicos não precisam de conta nem fornecem dados pessoais.
- `click_events` registra apenas `product_id`, `clicked_at`, `source`, `medium` e `campaign` (sanitizados). Nenhum IP, e-mail ou User-Agent completo é armazenado.
