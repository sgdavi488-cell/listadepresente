# Lista de Presentes 🎁

Aplicação de listas de presentes de aniversário com React, TypeScript, Tailwind CSS e Supabase.

## Funcionalidades

- Lista pública com filtros por categoria e status.
- Reservas de convidados persistidas no Supabase.
- Atualização em tempo real da disponibilidade.
- Nomes dos convidados armazenados em tabela privada e nunca exibidos publicamente.
- Painel administrativo autenticado para cadastrar presentes, cancelar reservas e confirmar compras.
- Operações de reserva atômicas no PostgreSQL para impedir reservas duplicadas.

## Requisitos

- Node.js 20+
- Projeto Supabase

## Configuração local

1. Instale as dependências: `npm install`.
2. Copie `.env.example` para `.env`.
3. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os dados do projeto Supabase.
4. Execute o SQL de `supabase/schema.sql` no SQL Editor do Supabase.
5. Crie o usuário do aniversariante em Supabase Authentication > Users.
6. Cadastre o UUID desse usuário em `public.admin_users` usando o SQL indicado no final de `supabase/schema.sql`.
7. Inicie com `npm run dev`.

## Variáveis de ambiente

- `VITE_SUPABASE_URL`: URL pública do projeto Supabase.
- `VITE_SUPABASE_ANON_KEY`: chave anon/public do Supabase. Nunca use a `service_role` no navegador.

## Publicação na Vercel

Importe este repositório na Vercel, selecione o preset Vite e configure as duas variáveis públicas acima. A Vercel publicará automaticamente novos commits da branch `main`.

## Segurança

A tabela de reservas não permite leitura pública. Os convidados reservam por uma função PostgreSQL `SECURITY DEFINER` que só altera presentes ainda disponíveis. Apenas usuários autenticados cadastrados em `admin_users` podem gerenciar presentes e reservas. A chave `service_role` nunca deve ser colocada no frontend.

## Personalização

As informações do aniversário e a mensagem principal podem ser ajustadas no topo de `src/App.tsx`. A lista começa vazia intencionalmente: nenhum presente fictício é apresentado como real.