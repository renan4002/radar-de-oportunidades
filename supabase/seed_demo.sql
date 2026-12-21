-- =============================================================================
-- Radar de Oportunidades — DADOS DEMONSTRATIVOS (OPCIONAL)
-- =============================================================================
-- ATENÇÃO: Estes registros são FICTÍCIOS e servem apenas para testar o layout
-- em ambiente de desenvolvimento após aplicar as migrations 0001..0003.
-- NUNCA publique em produção com links de exemplo! Substitua pelos seus links
-- reais de afiliado da Hotmart antes de divulgar o site.
-- =============================================================================

INSERT INTO public.categories (name, slug, description)
VALUES
  ('Produtividade', 'produtividade', 'Ferramentas práticas, métodos de organização e fluxos de trabalho para otimizar sua rotina.'),
  ('Marketing Digital', 'marketing-digital', 'Formações e materiais sobre posicionamento, conteúdo, tráfego e conversão online.'),
  ('Finanças Pessoais', 'financas-pessoais', 'Guias e cursos voltados ao planejamento financeiro, orçamento e educação econômica.'),
  ('Carreira & Tecnologia', 'carreira-e-tecnologia', 'Capacitações em habilidades digitais, desenvolvimento e crescimento profissional.')
ON CONFLICT (slug) DO NOTHING;

-- Exemplo comentado de cadastro inicial de administrador:
-- 1. Crie o usuário no painel do Supabase em Authentication -> Users -> Add user.
-- 2. Copie o UUID do usuário criado e execute:
-- INSERT INTO public.admin_users (user_id, role)
-- VALUES ('COLE-O-UUID-DO-USUARIO-AQUI', 'owner')
-- ON CONFLICT (user_id) DO NOTHING;
