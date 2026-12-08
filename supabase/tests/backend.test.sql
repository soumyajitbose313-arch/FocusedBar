begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(1);

insert into auth.users(id) values
  ('3d4967de-0f3e-4aff-a94c-7cd9ca31a001'),
  ('3d4967de-0f3e-4aff-a94c-7cd9ca31a002');

set local role anon;
do $$
begin
  begin
    perform 1 from public.tasks;
    raise exception 'Anonymous task read succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.clear_session_history(0);
    raise exception 'Anonymous RPC call succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '3d4967de-0f3e-4aff-a94c-7cd9ca31a001', true);
insert into public.user_preferences(user_id) values (auth.uid());
insert into public.tasks(id, user_id, title, tag)
values ('36dc87e5-e54c-4d5e-bd52-e462554c8001', auth.uid(), '  Write notes  ', ' Study ');

do $$
begin
  if (select title from public.tasks) is distinct from 'Write notes' then
    raise exception 'Task normalization failed';
  end if;
  update public.tasks set status = 'completed' where version = 1;
  if not exists (select 1 from public.tasks where version = 2 and completed_at is not null) then
    raise exception 'Task version or completion timestamp was not updated';
  end if;
  begin
    update public.tasks set completed_cycles = 900;
    raise exception 'Protected task counter was writable';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.user_preferences set history_version = 9;
    raise exception 'Protected history version was writable';
  exception when insufficient_privilege then null;
  end;
end;
$$;

do $$
declare
  task_id constant uuid := '36dc87e5-e54c-4d5e-bd52-e462554c8001';
  phase_id constant uuid := '51b684ea-abbb-479e-a074-3634441fb001';
  ended constant timestamptz := statement_timestamp();
  started constant timestamptz := ended - interval '25 minutes';
  result jsonb;
begin
  result := public.record_session_completion(phase_id, 0, 'focus', 1500, started, ended, task_id, 'Write notes', 'Study');
  if result->>'status' is distinct from 'inserted' then raise exception 'Completion insert failed'; end if;
  result := public.record_session_completion(phase_id, 0, 'focus', 1500, started, ended, task_id, 'Write notes', 'Study');
  if result->>'status' is distinct from 'already_recorded' then raise exception 'Retry did not return prior result'; end if;
  if (select count(*) from public.focus_sessions) <> 1
    or (select completed_cycles from public.tasks) <> 1 then
    raise exception 'Completion retried more than once';
  end if;
  begin
    perform public.record_session_completion(phase_id, 0, 'focus', 1499, started, ended, task_id, 'Write notes', 'Study');
    raise exception 'Changed completion payload accepted';
  exception when sqlstate 'PT409' then
    if sqlerrm <> 'IDEMPOTENCY_CONFLICT' then raise; end if;
  end;
  perform public.record_session_completion(gen_random_uuid(), 0, 'shortBreak', 300, ended - interval '5 minutes', ended, task_id);
  if (select completed_cycles from public.tasks) <> 1 then raise exception 'Break incremented focus progress'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', '3d4967de-0f3e-4aff-a94c-7cd9ca31a002', true);
insert into public.user_preferences(user_id) values (auth.uid());
do $$
declare
  foreign_task constant uuid := '36dc87e5-e54c-4d5e-bd52-e462554c8001';
begin
  if exists (select 1 from public.tasks) or exists (select 1 from public.focus_sessions)
    or (select count(*) from public.user_preferences) <> 1 then raise exception 'Foreign rows visible'; end if;
  update public.tasks set title = 'Foreign edit' where id = foreign_task;
  if found then raise exception 'Foreign task update succeeded'; end if;
  begin
    insert into public.tasks(id, user_id, title) values (gen_random_uuid(), '3d4967de-0f3e-4aff-a94c-7cd9ca31a001', 'Foreign insert');
    raise exception 'Foreign insert succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.delete_task(foreign_task, 3);
    raise exception 'Foreign delete succeeded';
  exception when sqlstate 'PT404' then null;
  end;
  begin
    perform public.record_session_completion(gen_random_uuid(), 0, 'focus', 1, now() - interval '1 second', now(), foreign_task);
    raise exception 'Foreign task link succeeded';
  exception when sqlstate 'PT404' then null;
  end;
  perform public.clear_session_history(0);
end;
$$;

select set_config('request.jwt.claim.sub', '3d4967de-0f3e-4aff-a94c-7cd9ca31a001', true);
do $$
declare
  task_id constant uuid := '36dc87e5-e54c-4d5e-bd52-e462554c8001';
  result jsonb;
begin
  if (select count(*) from public.focus_sessions) <> 2 then raise exception 'Foreign clear removed sessions'; end if;
  result := public.delete_task(task_id, 3);
  if result->>'status' is distinct from 'deleted' then raise exception 'Delete failed'; end if;
  result := public.delete_task(task_id, 3);
  if result->>'status' is distinct from 'already_deleted' then raise exception 'Delete retry failed'; end if;
  update public.tasks set title = 'Revived';
  if found then raise exception 'Tombstone was writable'; end if;
  if not exists (select 1 from public.tasks where title is null and tag is null and completed_cycles = 1)
    or not exists (select 1 from public.focus_sessions where task_title = 'Write notes' and task_tag = 'Study') then
    raise exception 'Delete failed to scrub the task or retain session snapshots';
  end if;

  result := public.clear_session_history(0);
  if (result->>'deleted_count')::int is distinct from 2 then raise exception 'Clear returned wrong row count'; end if;
  result := public.clear_session_history(0);
  if result->>'status' is distinct from 'already_cleared'
    or (result->>'history_version')::int is distinct from 1 then raise exception 'Clear retry failed'; end if;
  begin
    perform public.record_session_completion(gen_random_uuid(), 0, 'focus', 1, now() - interval '1 second', now());
    raise exception 'Old completion repopulated cleared history';
  exception when sqlstate 'PT409' then
    if sqlerrm <> 'HISTORY_CLEARED' then raise; end if;
  end;
end;
$$;

do $$
declare
  import_id constant uuid := '48301203-da6b-4159-bb9f-99e61786b001';
  source_id constant uuid := '48301203-da6b-4159-bb9f-99e61786b002';
  task_rows constant jsonb := '[{
    "id":"48301203-da6b-4159-bb9f-99e61786b003", "legacy_id":"task-1", "title":"Imported notes", "tag":"Writing",
    "estimated_cycles":2, "completed_cycles":1, "section":"today", "status":"pending", "created_at":"2026-01-01T00:00:00Z"
  }]';
  session_rows constant jsonb := '[{
    "id":"48301203-da6b-4159-bb9f-99e61786b004","legacy_id":"old-session","legacy_task_id":"task-1",
    "task_title":"Historical title","phase":"focus","duration_seconds":1500,
    "started_at":"2026-01-01T00:00:00Z","completed_at":"2026-01-01T00:25:00Z"
  }]';
  result jsonb;
begin
  begin
    perform public.import_guest_data(import_id, source_id, 1, task_rows,
      jsonb_set(session_rows, '{0,duration_seconds}', '0'));
    raise exception 'Invalid import succeeded';
  exception when sqlstate '22023' then null;
  end;
  if exists (select 1 from public.tasks where title = 'Imported notes')
    or exists (select 1 from public.guest_imports) then raise exception 'Failed import left partial rows'; end if;

  result := public.import_guest_data(import_id, source_id, 1, task_rows, session_rows);
  if result->>'status' is distinct from 'imported' then raise exception 'Import failed'; end if;
  result := public.import_guest_data(import_id, source_id, 1, task_rows, session_rows);
  if result->>'status' is distinct from 'already_imported' then raise exception 'Import retry failed'; end if;
  begin
    perform public.import_guest_data(import_id, source_id, 1, task_rows, '[]');
    raise exception 'Changed selection was accepted';
  exception when sqlstate 'PT409' then
    if sqlerrm <> 'IDEMPOTENCY_CONFLICT' then raise; end if;
  end;
  if (select completed_cycles from public.tasks where title = 'Imported notes') is distinct from 1
    or (select task_tag from public.focus_sessions) is distinct from 'Writing' then
    raise exception 'Import lost tag or double-counted task credit';
  end if;
  perform public.clear_session_history(1);
  result := public.import_guest_data(import_id, source_id, 1, task_rows, session_rows);
  if result->>'status' is distinct from 'already_imported'
    or exists (select 1 from public.focus_sessions) then raise exception 'Old import restored cleared history'; end if;
end;
$$;

reset role;
-- A failed task credit must roll back the session inserted earlier in the RPC.
update public.tasks set completed_cycles = 2147483647 where title = 'Imported notes';
set local role authenticated;
do $$
begin
  begin
    perform public.record_session_completion(
      gen_random_uuid(), 2, 'focus', 60, now() - interval '1 minute', now(),
      '48301203-da6b-4159-bb9f-99e61786b003'
    );
    raise exception 'Expected task credit overflow';
  exception when numeric_value_out_of_range then null;
  end;
  if exists (select 1 from public.focus_sessions) then
    raise exception 'A failed task credit left a session behind';
  end if;
  if (select completed_cycles from public.tasks where title = 'Imported notes') is distinct from 2147483647 then
    raise exception 'A failed task credit changed task progress';
  end if;
  perform public.record_session_completion(
    gen_random_uuid(), 2, 'shortBreak', 60, now() - interval '1 minute', now(),
    '48301203-da6b-4159-bb9f-99e61786b003'
  );
end;
$$;
reset role;
delete from auth.users where id = '3d4967de-0f3e-4aff-a94c-7cd9ca31a001';
do $$
begin
  if exists (select 1 from public.tasks)
    or exists (select 1 from public.focus_sessions)
    or exists (select 1 from public.guest_imports)
    or (select count(*) from public.user_preferences) <> 1 then raise exception 'Account cascade failed'; end if;
end;
$$;

select extensions.pass('FocusedBar access and transaction assertions passed');
select * from extensions.finish();
rollback;

