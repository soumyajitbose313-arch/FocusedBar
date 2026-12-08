begin;

create function public.delete_task(task_id uuid, expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  task public.tasks%rowtype;
begin
  if owner_id is null then raise sqlstate '28000' using message = 'UNAUTHENTICATED'; end if;
  if expected_version is null or expected_version < 1 then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;

  select * into task from public.tasks where user_id = owner_id and id = task_id for update;
  if not found then raise sqlstate 'PT404' using message = 'NOT_FOUND'; end if;
  if task.deleted_at is not null then
    return jsonb_build_object('status', 'already_deleted', 'id', task.id, 'version', task.version);
  end if;
  if task.version <> expected_version then
    raise sqlstate 'PT409' using message = 'VERSION_CONFLICT';
  end if;

  update public.tasks set deleted_at = clock_timestamp(), title = null, tag = null, due_time = null
    where user_id = owner_id and id = task_id returning * into task;
  return jsonb_build_object('status', 'deleted', 'id', task.id, 'version', task.version);
end;
$$;

create function public.record_session_completion(
  completion_id uuid,
  expected_history_version bigint,
  phase text,
  duration_seconds integer,
  started_at timestamptz,
  completed_at timestamptz,
  task_id uuid default null,
  task_title text default null,
  task_tag text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  current_history_version bigint;
  session public.focus_sessions%rowtype;
  task public.tasks%rowtype;
  result_status text := 'inserted';
begin
  if owner_id is null then raise sqlstate '28000' using message = 'UNAUTHENTICATED'; end if;
  if completion_id is null or expected_history_version is null or expected_history_version < 0
    or phase is null or phase not in ('focus', 'shortBreak', 'longBreak')
    or duration_seconds is null or duration_seconds not between 1 and 86400
    or started_at is null or completed_at is null
    or not isfinite(started_at) or not isfinite(completed_at)
    or completed_at < started_at or completed_at > clock_timestamp() + interval '5 minutes'
    or duration_seconds > extract(epoch from completed_at - started_at)
    or char_length(task_title) > 200 or char_length(task_tag) > 50 then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;

  -- The preferences row serializes history mutations for this owner.
  select history_version into current_history_version
    from public.user_preferences where user_id = owner_id for update;
  if not found then raise sqlstate 'PT409' using message = 'PREFERENCES_REQUIRED'; end if;
  if expected_history_version < current_history_version then
    raise sqlstate 'PT409' using message = 'HISTORY_CLEARED';
  elsif expected_history_version > current_history_version then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;

  if task_id is not null then
    select * into task from public.tasks where user_id = owner_id and id = task_id for update;
    if not found then raise sqlstate 'PT404' using message = 'NOT_FOUND'; end if;
  end if;

  insert into public.focus_sessions (
    id, user_id, task_id, task_title, task_tag, phase, duration_seconds, started_at, completed_at, history_version
  ) values (
    completion_id, owner_id, task_id, task_title, task_tag, phase, duration_seconds,
    started_at, completed_at, expected_history_version
  ) on conflict (user_id, id) do nothing returning * into session;

  if not found then
    select * into session from public.focus_sessions where user_id = owner_id and id = completion_id;
    if not found or row(
      session.task_id, session.task_title, session.task_tag, session.phase, session.duration_seconds,
      session.started_at, session.completed_at, session.history_version, session.source
    ) is distinct from row(
      task_id, task_title, task_tag, phase, duration_seconds, started_at, completed_at,
      expected_history_version, 'timer'::text
    ) then
      raise sqlstate 'PT409' using message = 'IDEMPOTENCY_CONFLICT';
    end if;
    result_status := 'already_recorded';
  elsif phase = 'focus' and task_id is not null and task.deleted_at is null then
    update public.tasks set completed_cycles = completed_cycles + 1
      where user_id = owner_id and id = task_id and deleted_at is null returning * into task;
  end if;

  return jsonb_build_object(
    'status', result_status,
    'session', to_jsonb(session),
    'task', case when task.id is not null and task.deleted_at is null then
      jsonb_build_object('id', task.id, 'completed_cycles', task.completed_cycles, 'version', task.version)
    end
  );
end;
$$;

create function public.clear_session_history(expected_history_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  current_history_version bigint;
  deleted_count bigint;
begin
  if owner_id is null then raise sqlstate '28000' using message = 'UNAUTHENTICATED'; end if;
  select history_version into current_history_version
    from public.user_preferences where user_id = owner_id for update;
  if not found then raise sqlstate 'PT409' using message = 'PREFERENCES_REQUIRED'; end if;
  if expected_history_version is null or expected_history_version < 0
    or expected_history_version > current_history_version then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;
  if expected_history_version < current_history_version then
    return jsonb_build_object('status', 'already_cleared', 'history_version', current_history_version, 'deleted_count', null);
  end if;

  delete from public.focus_sessions where user_id = owner_id;
  get diagnostics deleted_count = row_count;
  update public.user_preferences set history_version = history_version + 1
    where user_id = owner_id returning history_version into current_history_version;
  return jsonb_build_object('status', 'cleared', 'history_version', current_history_version, 'deleted_count', deleted_count);
end;
$$;

revoke all on function public.delete_task(uuid, bigint),
  public.record_session_completion(uuid, bigint, text, integer, timestamptz, timestamptz, uuid, text, text),
  public.clear_session_history(bigint) from public, anon, authenticated;
grant execute on function public.delete_task(uuid, bigint),
  public.record_session_completion(uuid, bigint, text, integer, timestamptz, timestamptz, uuid, text, text),
  public.clear_session_history(bigint) to authenticated;

commit;

