-- Gestão de Condomínios: base de dados e regras de acesso (Supabase).
-- Corre tudo de uma vez em SQL Editor. Pode ser corrido outra vez sem estragar nada.
-- ANTES: troca o email abaixo pelo teu.

-- 1. Quem pode entrar. Só os emails desta lista conseguem ler ou gravar.
create table if not exists public.autorizados (
  email text primary key check (email = lower(email))
);
alter table public.autorizados enable row level security;
revoke all on public.autorizados from anon, authenticated;

insert into public.autorizados (email) values ('o-teu-email@gmail.com') on conflict do nothing;

create or replace function public.tenho_acesso() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.autorizados where email = lower(auth.jwt() ->> 'email'));
$$;
revoke all on function public.tenho_acesso() from public, anon;
grant execute on function public.tenho_acesso() to authenticated;

-- 2. Os dados. Cada linha pertence a um utilizador.
create table if not exists public.documentos (
  utilizador uuid not null default auth.uid() references auth.users (id) on delete cascade,
  colecao text not null check (colecao in ('predios', 'proprietarios', 'pagamentos', 'definicoes', 'emails')),
  id text not null check (length(id) between 1 and 200),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and length(dados::text) < 300000),
  atualizado timestamptz not null default now(),
  primary key (utilizador, colecao, id)
);
alter table public.documentos enable row level security;
alter table public.documentos force row level security;
revoke all on public.documentos from anon, authenticated;
grant select, insert, update, delete on public.documentos to authenticated;

-- 3. A regra: cada pessoa só vê e altera o que é seu, e só se estiver na lista.
drop policy if exists "só os meus dados" on public.documentos;
create policy "só os meus dados" on public.documentos for all to authenticated
  using ((select auth.uid()) = utilizador and (select public.tenho_acesso()))
  with check ((select auth.uid()) = utilizador and (select public.tenho_acesso()));

create or replace function public.marcar_atualizado() returns trigger
language plpgsql set search_path = '' as $$
begin new.atualizado := now(); return new; end $$;
drop trigger if exists atualizado on public.documentos;
create trigger atualizado before update on public.documentos
  for each row execute function public.marcar_atualizado();
