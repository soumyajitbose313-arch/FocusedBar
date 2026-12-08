begin;

alter table public.user_preferences
  add column active_task_id uuid,
  add column active_task_version bigint not null default 0 check (active_task_version >= 0),
  add constraint active_task_owned
    foreign key (user_id, active_task_id) references public.tasks (user_id, id)
    on delete set null (active_task_id);

create function focusedbar_private.track_preferences_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- The active task has its own revision so pinning does not invalidate open settings.
  if (to_jsonb(new) - array['active_task_id', 'active_task_version'])
    is distinct from (to_jsonb(old) - array['active_task_id', 'active_task_version']) then
    new.version := old.version + 1;
  end if;
  if new is distinct from old then new.updated_at := clock_timestamp(); end if;
  return new;
end;
$$;

revoke all on function focusedbar_private.track_preferences_update() from public, anon, authenticated;
drop trigger track_preference_update on public.user_preferences;
create trigger track_preference_update before update on public.user_preferences
  for each row execute function focusedbar_private.track_preferences_update();

create function public.set_active_task(task_id uuid, expected_active_task_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  workspace public.user_preferences%rowtype;
begin
  if owner_id is null then raise sqlstate '28000' using message = 'UNAUTHENTICATED'; end if;
  if expected_active_task_version is null or expected_active_task_version < 0 then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;

  select * into workspace from public.user_preferences where user_id = owner_id for update;
  if not found then raise sqlstate 'PT409' using message = 'PREFERENCES_REQUIRED'; end if;
  if workspace.active_task_id is not distinct from task_id then
    return jsonb_build_object('active_task_id', workspace.active_task_id, 'active_task_version', workspace.active_task_version);
  end if;
  if workspace.active_task_version <> expected_active_task_version then
    raise sqlstate 'PT409' using message = 'VERSION_CONFLICT';
  end if;
  if task_id is not null then
    perform 1 from public.tasks where user_id = owner_id and id = task_id and deleted_at is null for update;
    if not found then raise sqlstate 'PT404' using message = 'NOT_FOUND'; end if;
  end if;

  update public.user_preferences
    set active_task_id = task_id, active_task_version = active_task_version + 1
    where user_id = owner_id returning * into workspace;
  return jsonb_build_object('active_task_id', workspace.active_task_id, 'active_task_version', workspace.active_task_version);
end;
$$;

create or replace function public.delete_task(task_id uuid, expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  task public.tasks%rowtype;
  workspace public.user_preferences%rowtype;
  outcome text := 'already_deleted';
begin
  if owner_id is null then raise sqlstate '28000' using message = 'UNAUTHENTICATED'; end if;
  if expected_version is null or expected_version < 1 then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;

  -- Use the same lock order as timer completion, import and active task changes.
  select * into workspace from public.user_preferences where user_id = owner_id for update;
  select * into task from public.tasks where user_id = owner_id and id = task_id for update;
  if not found then raise sqlstate 'PT404' using message = 'NOT_FOUND'; end if;

  if task.deleted_at is null then
    if task.version <> expected_version then
      raise sqlstate 'PT409' using message = 'VERSION_CONFLICT';
    end if;
    update public.tasks set deleted_at = clock_timestamp(), title = null, tag = null, due_time = null
      where user_id = owner_id and id = task_id returning * into task;
    outcome := 'deleted';
  end if;

  if workspace.active_task_id = task.id then
    update public.user_preferences
      set active_task_id = null, active_task_version = active_task_version + 1
      where user_id = owner_id returning * into workspace;
  end if;

  return jsonb_build_object(
    'status', outcome, 'id', task.id, 'version', task.version,
    'active_task_id', workspace.active_task_id, 'active_task_version', coalesce(workspace.active_task_version, 0)
  );
end;
$$;

revoke all on function public.set_active_task(uuid, bigint) from public, anon, authenticated;
grant execute on function public.set_active_task(uuid, bigint) to authenticated;

commit;
