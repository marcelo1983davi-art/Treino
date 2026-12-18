-- =====================================================================
-- Marcelo Treino — schema + Row Level Security (Supabase/Postgres)
-- Cole este arquivo inteiro no SQL Editor do Supabase e execute uma vez.
-- Regra central: aluno só lê/escreve o que é dele; admin (personal)
-- lê todos os alunos e monta os treinos. A chave anon do site é
-- pública; quem protege os dados são estas políticas.
-- =====================================================================

create extension if not exists pgcrypto;

-- ===== Tabelas =====
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  email text not null,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  day_label text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  name text not null,
  sets_reps text not null,
  method text,
  sort_order int not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,  -- evita duplicar registro reenviado offline
  student_id uuid not null references public.profiles (id) on delete cascade,
  workout_id uuid references public.workouts (id) on delete set null,
  exercise_id uuid references public.exercises (id) on delete set null,
  load_kg numeric check (load_kg is null or load_kg >= 0),
  reps_done int check (reps_done is null or reps_done >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.workout_completions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,
  student_id uuid not null references public.profiles (id) on delete cascade,
  workout_id uuid references public.workouts (id) on delete set null,
  completed_at timestamptz not null default now()
);

create index if not exists idx_workouts_student on public.workouts (student_id);
create index if not exists idx_exercises_workout on public.exercises (workout_id, sort_order);
create index if not exists idx_logs_student on public.workout_logs (student_id, created_at desc);
create index if not exists idx_completions_student on public.workout_completions (student_id, completed_at desc);

-- ===== Função auxiliar: usuário atual é admin? =====
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- ===== Perfil automático ao criar conta (sempre aluno) =====
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.email,
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Contas criadas antes do trigger (ou se ele falhou) ganham profile aqui.
-- Idempotente: rodar o schema de novo não duplica nem apaga nada.
insert into public.profiles (id, name, email, role)
select u.id,
       coalesce(u.raw_user_meta_data ->> 'name', split_part(u.email, '@', 1)),
       u.email, 'student'
from auth.users u
on conflict (id) do nothing;

-- ===== Ninguém vira admin sozinho: role só muda fora do app =====
create or replace function public.prevent_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'role só pode ser alterado pelo dono do app no painel do Supabase';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_role_change on public.profiles;
create trigger profiles_prevent_role_change
  before update on public.profiles
  for each row execute function public.prevent_role_change();

-- ===== Exclusão da própria conta (apaga usuário e, em cascata, os dados) =====
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'é preciso estar logado';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

-- ===== Row Level Security: ligar em todas as tabelas =====
alter table public.profiles enable row level security;
alter table public.workouts enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_logs enable row level security;
alter table public.workout_completions enable row level security;

-- ===== Políticas: profiles =====
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
-- Fallback do app: usuário autenticado pode criar SOMENTE o próprio
-- profile, e somente como aluno, caso o trigger não tenha criado.
drop policy if exists profiles_insert_own_student on public.profiles;
create policy profiles_insert_own_student on public.profiles
  for insert to authenticated
  with check (id = auth.uid() and role = 'student');
-- Sem política de delete para usuários: profile morre em cascata
-- com a conta.

-- ===== Políticas: workouts (aluno lê o dele; admin monta) =====
drop policy if exists workouts_select_own_or_admin on public.workouts;
create policy workouts_select_own_or_admin on public.workouts
  for select to authenticated
  using (student_id = auth.uid() or public.is_admin());

drop policy if exists workouts_admin_insert on public.workouts;
create policy workouts_admin_insert on public.workouts
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists workouts_admin_update on public.workouts;
create policy workouts_admin_update on public.workouts
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists workouts_admin_delete on public.workouts;
create policy workouts_admin_delete on public.workouts
  for delete to authenticated
  using (public.is_admin());

-- ===== Políticas: exercises (seguem o dono do treino) =====
drop policy if exists exercises_select_own_or_admin on public.exercises;
create policy exercises_select_own_or_admin on public.exercises
  for select to authenticated
  using (
    public.is_admin() or exists (
      select 1 from public.workouts w
      where w.id = exercises.workout_id and w.student_id = auth.uid()
    )
  );

drop policy if exists exercises_admin_insert on public.exercises;
create policy exercises_admin_insert on public.exercises
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists exercises_admin_update on public.exercises;
create policy exercises_admin_update on public.exercises
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists exercises_admin_delete on public.exercises;
create policy exercises_admin_delete on public.exercises
  for delete to authenticated
  using (public.is_admin());

-- ===== Políticas: workout_logs (aluno registra e lê o dele) =====
drop policy if exists logs_select_own_or_admin on public.workout_logs;
create policy logs_select_own_or_admin on public.workout_logs
  for select to authenticated
  using (student_id = auth.uid() or public.is_admin());

drop policy if exists logs_insert_own on public.workout_logs;
create policy logs_insert_own on public.workout_logs
  for insert to authenticated
  with check (student_id = auth.uid());

drop policy if exists logs_update_own on public.workout_logs;
create policy logs_update_own on public.workout_logs
  for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

drop policy if exists logs_delete_own on public.workout_logs;
create policy logs_delete_own on public.workout_logs
  for delete to authenticated
  using (student_id = auth.uid());

-- ===== Políticas: workout_completions (mesma regra dos logs) =====
drop policy if exists completions_select_own_or_admin on public.workout_completions;
create policy completions_select_own_or_admin on public.workout_completions
  for select to authenticated
  using (student_id = auth.uid() or public.is_admin());

drop policy if exists completions_insert_own on public.workout_completions;
create policy completions_insert_own on public.workout_completions
  for insert to authenticated
  with check (student_id = auth.uid());

drop policy if exists completions_update_own on public.workout_completions;
create policy completions_update_own on public.workout_completions
  for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

drop policy if exists completions_delete_own on public.workout_completions;
create policy completions_delete_own on public.workout_completions
  for delete to authenticated
  using (student_id = auth.uid());

-- =====================================================================
-- DEPOIS DE CRIAR SUA CONTA NO APP, vire admin executando UMA vez
-- (troque o e-mail pelo seu). Isso é feito só aqui no painel, nunca
-- pelo aplicativo:
--
-- update public.profiles set role = 'admin'
-- where email = 'SEU-EMAIL-AQUI';
-- =====================================================================
