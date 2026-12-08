begin;

create function public.import_guest_data(
  request_id uuid,
  source_archive_id uuid,
  expected_history_version bigint,
  tasks jsonb,
  sessions jsonb,
  preferences jsonb default null,
  expected_preference_version bigint default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  state public.user_preferences%rowtype;
  imported_preferences public.user_preferences%rowtype;
  receipt public.guest_imports%rowtype;
  task_map jsonb;
  session_map jsonb;
  content_hash text;
  task_count integer;
  session_count integer;
begin
  if owner_id is null then raise sqlstate '28000' using message = 'UNAUTHENTICATED'; end if;
  if request_id is null or source_archive_id is null
    or expected_history_version is null or expected_history_version < 0
    or jsonb_typeof(tasks) is distinct from 'array'
    or jsonb_typeof(sessions) is distinct from 'array'
    or (preferences is not null and jsonb_typeof(preferences) <> 'object')
    or octet_length(tasks::text) + octet_length(sessions::text)
      + coalesce(octet_length(preferences::text), 0) > 2097152 then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;

  task_count := jsonb_array_length(tasks);
  session_count := jsonb_array_length(sessions);
  if task_count > 500 or session_count > 5000
    or (task_count = 0 and session_count = 0 and preferences is null) then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;

  if exists (
    select 1 from jsonb_array_elements(tasks || sessions) as entry(value)
    where jsonb_typeof(value) <> 'object'
      or jsonb_typeof(value->'legacy_id') is distinct from 'string'
      or char_length(value->>'legacy_id') not between 1 and 200
      or jsonb_typeof(value->'id') is distinct from 'string'
  ) then raise sqlstate '22023' using message = 'VALIDATION_ERROR'; end if;

  select coalesce(jsonb_object_agg(item.legacy_id, item.id), '{}'::jsonb) into task_map
    from jsonb_to_recordset(tasks) as item(legacy_id text, id uuid);
  select coalesce(jsonb_object_agg(item.legacy_id, item.id), '{}'::jsonb) into session_map
    from jsonb_to_recordset(sessions) as item(legacy_id text, id uuid);
  if (select count(*) from jsonb_object_keys(task_map)) <> task_count
    or (select count(*) from jsonb_object_keys(session_map)) <> session_count then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;

  -- Ignore allocation of new IDs and list order when identifying an archive selection.
  select encode(sha256(convert_to(jsonb_build_object(
    'tasks', (select coalesce(jsonb_agg(value - 'id' order by (value->>'legacy_id') collate "C"), '[]'::jsonb)
      from jsonb_array_elements(tasks)),
    'sessions', (select coalesce(jsonb_agg(value - 'id' order by (value->>'legacy_id') collate "C"), '[]'::jsonb)
      from jsonb_array_elements(sessions)),
    'preferences', preferences
  )::text, 'UTF8')), 'hex') into content_hash;

  select * into state from public.user_preferences where user_id = owner_id for update;
  if not found then raise sqlstate 'PT409' using message = 'PREFERENCES_REQUIRED'; end if;

  -- Check the same request or source first. A different selection is a conflict
  -- even if it happens to match an import from a separate source.
  if exists (
    select 1 from public.guest_imports
    where user_id = owner_id and (id = request_id or source_id = source_archive_id)
      and snapshot_hash <> content_hash
  ) then raise sqlstate 'PT409' using message = 'IDEMPOTENCY_CONFLICT'; end if;
  select * into receipt from public.guest_imports
    where user_id = owner_id and snapshot_hash = content_hash;
  if found then
    return jsonb_build_object('status', 'already_imported', 'receipt', to_jsonb(receipt));
  end if;

  if expected_history_version < state.history_version then
    raise sqlstate 'PT409' using message = 'HISTORY_CLEARED';
  elsif expected_history_version > state.history_version then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
  end if;

  if preferences is not null then
    if expected_preference_version is distinct from state.version then
      raise sqlstate 'PT409' using message = 'VERSION_CONFLICT';
    end if;
    if exists (
      select 1 from jsonb_object_keys(preferences) as key(name) where name not in (
        'theme', 'focus_duration', 'short_break_duration', 'long_break_duration',
        'cycles_before_long_break', 'auto_start_next_phase', 'breathing_guidance',
        'continuous_ambience', 'reduced_motion', 'custom_accent'
      )
    ) then raise sqlstate '22023' using message = 'VALIDATION_ERROR'; end if;

    imported_preferences := jsonb_populate_record(null::public.user_preferences, preferences);
    update public.user_preferences set
      theme = imported_preferences.theme,
      focus_duration = imported_preferences.focus_duration,
      short_break_duration = imported_preferences.short_break_duration,
      long_break_duration = imported_preferences.long_break_duration,
      cycles_before_long_break = imported_preferences.cycles_before_long_break,
      auto_start_next_phase = imported_preferences.auto_start_next_phase,
      breathing_guidance = imported_preferences.breathing_guidance,
      continuous_ambience = imported_preferences.continuous_ambience,
      reduced_motion = imported_preferences.reduced_motion,
      custom_accent = imported_preferences.custom_accent
    where user_id = owner_id;
  end if;

  insert into public.tasks (
    id, user_id, title, tag, due_time, estimated_cycles, completed_cycles, section, status, created_at, completed_at
  ) select
    item.id, owner_id, item.title, item.tag, item.due_time, item.estimated_cycles, item.completed_cycles,
    item.section, item.status, item.created_at, item.completed_at
  from jsonb_to_recordset(tasks) as item(
    id uuid, title text, tag text, due_time text, estimated_cycles smallint, completed_cycles integer,
    section text, status text, created_at timestamptz, completed_at timestamptz
  );

  if exists (
    select 1 from jsonb_to_recordset(sessions) as item(completed_at timestamptz)
    where item.completed_at > clock_timestamp() + interval '5 minutes'
  ) then raise sqlstate '22023' using message = 'VALIDATION_ERROR'; end if;

  insert into public.focus_sessions (
    id, user_id, task_id, task_title, task_tag, phase, duration_seconds, started_at, completed_at,
    history_version, source
  ) select
    item.id, owner_id, (task_map->>item.legacy_task_id)::uuid, item.task_title, task.tag, item.phase,
    item.duration_seconds, item.started_at, item.completed_at, state.history_version, 'guest_import'
  from jsonb_to_recordset(sessions) as item(
    id uuid, legacy_task_id text, task_title text, phase text, duration_seconds integer,
    started_at timestamptz, completed_at timestamptz
  )
  left join public.tasks as task
    on task.user_id = owner_id and task.id = (task_map->>item.legacy_task_id)::uuid;

  insert into public.guest_imports (
    id, user_id, source_id, snapshot_hash, task_id_map, session_id_map, task_count, session_count, preferences_applied
  ) values (
    request_id, owner_id, source_archive_id, content_hash, task_map, session_map,
    task_count, session_count, preferences is not null
  ) returning * into receipt;
  return jsonb_build_object('status', 'imported', 'receipt', to_jsonb(receipt));
exception
  when unique_violation then raise sqlstate 'PT409' using message = 'IDEMPOTENCY_CONFLICT';
  when data_exception or check_violation or not_null_violation or foreign_key_violation then
    raise sqlstate '22023' using message = 'VALIDATION_ERROR';
end;
$$;

revoke all on function public.import_guest_data(uuid, uuid, bigint, jsonb, jsonb, jsonb, bigint)
  from public, anon, authenticated;
grant execute on function public.import_guest_data(uuid, uuid, bigint, jsonb, jsonb, jsonb, bigint)
  to authenticated;

commit;

