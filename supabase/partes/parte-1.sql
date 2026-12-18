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
