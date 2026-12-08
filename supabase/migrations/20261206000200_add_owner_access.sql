begin;

grant select on table public.tasks, public.user_preferences, public.focus_sessions, public.guest_imports
  to authenticated;

grant insert (id, user_id, title, tag, due_time, estimated_cycles, section) on public.tasks to authenticated;
grant update (title, tag, due_time, estimated_cycles, section, status) on public.tasks to authenticated;
grant insert (user_id) on public.user_preferences to authenticated;
grant update (
  theme, focus_duration, short_break_duration, long_break_duration, cycles_before_long_break,
  auto_start_next_phase, breathing_guidance, continuous_ambience, reduced_motion, custom_accent
) on public.user_preferences to authenticated;

create policy tasks_read_own on public.tasks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy tasks_insert_own on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id and deleted_at is null);
create policy tasks_update_own on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id and deleted_at is null)
  with check ((select auth.uid()) = user_id and deleted_at is null);

create policy preferences_read_own on public.user_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy preferences_insert_own on public.user_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy preferences_update_own on public.user_preferences for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy sessions_read_own on public.focus_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy imports_read_own on public.guest_imports for select to authenticated
  using ((select auth.uid()) = user_id);

create schema focusedbar_private;
revoke all on schema focusedbar_private from public, anon, authenticated;

create function focusedbar_private.track_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new is distinct from old then
    new.version := old.version + 1;
    new.updated_at := clock_timestamp();
  end if;
  return new;
end;
$$;

create function focusedbar_private.normalize_task()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.title := btrim(new.title);
  new.tag := nullif(btrim(new.tag), '');
  new.due_time := nullif(btrim(new.due_time), '');
  if new.status <> 'completed' then
    new.completed_at := null;
  elsif tg_op = 'UPDATE' then
    if old.status <> 'completed' then
      new.completed_at := clock_timestamp();
    end if;
  else
    new.completed_at := coalesce(new.completed_at, clock_timestamp());
  end if;
  return new;
end;
$$;

revoke all on function focusedbar_private.track_update(), focusedbar_private.normalize_task()
  from public, anon, authenticated;

create trigger normalize_task before insert or update on public.tasks
  for each row execute function focusedbar_private.normalize_task();
create trigger track_task_update before update on public.tasks
  for each row execute function focusedbar_private.track_update();
create trigger track_preference_update before update on public.user_preferences
  for each row execute function focusedbar_private.track_update();

commit;

