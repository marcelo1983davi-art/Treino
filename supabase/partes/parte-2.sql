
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
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
-- Fallback do app: usuário autenticado pode criar SOMENTE o próprio
-- profile, e somente como aluno, caso o trigger não tenha criado.
drop policy if exists profiles_insert_own_student on public.profiles;
drop policy if exists profiles_insert_own_student on public.profiles;
create policy profiles_insert_own_student on public.profiles
  for insert to authenticated
  with check (id = auth.uid() and role = 'student');
-- Sem política de delete para usuários: profile morre em cascata
-- com a conta.

-- ===== Políticas: workouts (aluno lê o dele; admin monta) =====
drop policy if exists workouts_select_own_or_admin on public.workouts;
drop policy if exists workouts_select_own_or_admin on public.workouts;
create policy workouts_select_own_or_admin on public.workouts
  for select to authenticated
  using (student_id = auth.uid() or public.is_admin());

drop policy if exists workouts_admin_insert on public.workouts;
drop policy if exists workouts_admin_insert on public.workouts;
create policy workouts_admin_insert on public.workouts
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists workouts_admin_update on public.workouts;
drop policy if exists workouts_admin_update on public.workouts;
create policy workouts_admin_update on public.workouts
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

