drop policy if exists workouts_admin_delete on public.workouts;
drop policy if exists workouts_admin_delete on public.workouts;
create policy workouts_admin_delete on public.workouts
  for delete to authenticated
  using (public.is_admin());

-- ===== Políticas: exercises (seguem o dono do treino) =====
drop policy if exists exercises_select_own_or_admin on public.exercises;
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
drop policy if exists exercises_admin_insert on public.exercises;
create policy exercises_admin_insert on public.exercises
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists exercises_admin_update on public.exercises;
drop policy if exists exercises_admin_update on public.exercises;
create policy exercises_admin_update on public.exercises
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists exercises_admin_delete on public.exercises;
drop policy if exists exercises_admin_delete on public.exercises;
create policy exercises_admin_delete on public.exercises
  for delete to authenticated
  using (public.is_admin());

-- ===== Políticas: workout_logs (aluno registra e lê o dele) =====
drop policy if exists logs_select_own_or_admin on public.workout_logs;
drop policy if exists logs_select_own_or_admin on public.workout_logs;
create policy logs_select_own_or_admin on public.workout_logs
  for select to authenticated
  using (student_id = auth.uid() or public.is_admin());

drop policy if exists logs_insert_own on public.workout_logs;
drop policy if exists logs_insert_own on public.workout_logs;
create policy logs_insert_own on public.workout_logs
  for insert to authenticated
  with check (student_id = auth.uid());

drop policy if exists logs_update_own on public.workout_logs;
drop policy if exists logs_update_own on public.workout_logs;
create policy logs_update_own on public.workout_logs
  for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

drop policy if exists logs_delete_own on public.workout_logs;
drop policy if exists logs_delete_own on public.workout_logs;
create policy logs_delete_own on public.workout_logs
  for delete to authenticated
  using (student_id = auth.uid());

-- ===== Políticas: workout_completions (mesma regra dos logs) =====
drop policy if exists completions_select_own_or_admin on public.workout_completions;
drop policy if exists completions_select_own_or_admin on public.workout_completions;
create policy completions_select_own_or_admin on public.workout_completions
  for select to authenticated
  using (student_id = auth.uid() or public.is_admin());

drop policy if exists completions_insert_own on public.workout_completions;
drop policy if exists completions_insert_own on public.workout_completions;
create policy completions_insert_own on public.workout_completions
  for insert to authenticated
  with check (student_id = auth.uid());

drop policy if exists completions_update_own on public.workout_completions;
drop policy if exists completions_update_own on public.workout_completions;
create policy completions_update_own on public.workout_completions
  for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

drop policy if exists completions_delete_own on public.workout_completions;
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
