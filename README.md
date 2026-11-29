# Lista de Presentes 🎁

Aplicação responsiva para organizar e compartilhar listas de presentes de aniversário.

## Tecnologias

- React 18 + TypeScript
- Vite
- Tailwind CSS
- Lucide React
- Supabase (PostgreSQL, Auth e Realtime)

## Estrutura do projeto

```text
index.html                 Documento HTML e ponto de entrada
src/
  main.tsx                 Inicialização do React
  App.tsx                  Interface, telas e interações
  index.css                Estilos globais e animações
  types.ts                 Tipos TypeScript
  lib/supabase.ts          Cliente Supabase
supabase/
  schema.sql               Banco, políticas RLS e funções seguras
.github/workflows/ci.yml   Verificação automática de build
```

> Em uma aplicação React, o `index.html` é o documento-base. A interface completa é descrita em JSX dentro de `src/App.tsx` e renderizada dentro de `#root` pelo React. Por isso, o HTML inicial é propositalmente pequeno.

## Funcionalidades

- Lista pública com pesquisa e filtros por categoria.
- Estados de presente: disponível, reservado e comprado.
- Reserva persistente e atômica no banco de dados.
- Atualização em tempo real da disponibilidade.
- Nome do convidado visível somente no painel administrativo.
- Login administrativo pelo Supabase Auth.
- Cadastro, edição e exclusão de presentes.
- Cancelamento de reserva e confirmação administrativa de compra.
- Compartilhamento do link e interface responsiva.

## Configuração local

Requisitos: Node.js 20 ou superior e um projeto Supabase.

1. Instale as dependências: `npm install`.
2. Copie `.env.example` para `.env`.
3. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Execute `supabase/schema.sql` no SQL Editor do Supabase.\n5. Execute, em seguida, todas as migrations de `supabase/migrations/` em ordem alfabética. A migration `202611290001_hardening_and_birthday_settings.sql` adiciona timestamps, configurações do aniversário e trilha privada de auditoria.\n6. Crie o usuário administrativo em Supabase > Authentication > Users.
5. Crie o usuário administrativo em Supabase > Authentication > Users.
6. Cadastre o UUID desse usuário na tabela `public.admin_users`:

   ```sql
   insert into public.admin_users (user_id)
   values ('UUID-DO-USUARIO');
   ```

8. Inicie o projeto: `npm run dev`.

## Variáveis de ambiente

- `VITE_SUPABASE_URL`: URL do projeto Supabase.
- `VITE_SUPABASE_ANON_KEY`: chave pública anon/publishable do Supabase.

Nunca coloque a chave `service_role` no frontend ou no repositório.

## Build e publicação

```bash
npm install
npm run build
npm run preview
```

Para publicar na Vercel, importe este repositório, selecione Vite e configure as duas variáveis de ambiente. A integração GitHub da Vercel publica automaticamente novos commits da branch `main`.

## Segurança

A tabela `gift_reservations` não concede leitura a visitantes anônimos. A reserva é feita pela função PostgreSQL `reserve_gift`, que atualiza somente presentes disponíveis dentro de uma transação e impede reservas duplicadas. Políticas RLS e funções administrativas protegem as operações privadas.

A lista começa vazia intencionalmente: nenhum presente, preço, nome ou data fictícia é apresentado como informação real.


## Banco de dados: ordem de instalação

Para um banco novo, aplique primeiro `supabase/schema.sql` e depois os arquivos de `supabase/migrations/` em ordem alfabética. Em um banco já existente que já recebeu o schema original, aplique somente as migrations ainda não executadas.

A migration de hardening:
- adiciona `updated_at` aos registros mutáveis;
- cria `birthday_settings`, com leitura pública apenas dos dados de apresentação;
- cria `gift_activity`, uma trilha administrativa que não replica nomes de convidados;
- registra reservas, cancelamentos e confirmação de compra;
- mantém a reserva como uma atualização condicional atômica no PostgreSQL;
- restringe operações administrativas a usuários autenticados cadastrados em `admin_users`.

### Verificações manuais no Supabase

Depois de aplicar as migrations, valide com duas sessões independentes:
1. Uma sessão anônima deve conseguir consultar `gifts`, mas não `gift_reservations` nem `gift_activity`.
2. Duas chamadas simultâneas a `reserve_gift` para o mesmo presente devem produzir exatamente uma reserva bem-sucedida.
3. Uma sessão sem registro em `admin_users` não deve conseguir executar `admin_release_gift` ou `admin_mark_purchased`.
4. Uma conta administradora deve conseguir consultar `gift_reservations` e `gift_activity`.
5. A tabela `gifts` e `birthday_settings` devem aparecer na publicação `supabase_realtime`.

Esses passos são verificações operacionais a executar no projeto Supabase real; não são apresentados como testes já executados neste repositório.
