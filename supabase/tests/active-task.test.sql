begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(1);

insert into auth.users(id) values
  ('f6fbad8c-9e94-4b1f-9f48-3387bfd00001'),
  ('f6fbad8c-9e94-4b1f-9f48-3387bfd00002');

set local role anon;
do $$
begin
  begin
    perform public.set_active_task(null, 0);
    raise exception 'Anonymous task selection succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'f6fbad8c-9e94-4b1f-9f48-3387bfd00001', true);
insert into public.user_preferences(user_id) values (auth.uid());
insert into public.tasks (user_id, id, title) values
  (auth.uid(), 'f6fbad8c-9e94-4b1f-9f48-3387bfd00a01', 'First task'),
  (auth.uid(), 'f6fbad8c-9e94-4b1f-9f48-3387bfd00a02', 'Second task');

select set_config('request.jwt.claim.sub', 'f6fbad8c-9e94-4b1f-9f48-3387bfd00002', true);
insert into public.user_preferences(user_id) values (auth.uid());
insert into public.tasks (user_id, id, title) values
  (auth.uid(), 'f6fbad8c-9e94-4b1f-9f48-3387bfd00b01', 'Other owner task');

select set_config('request.jwt.claim.sub', 'f6fbad8c-9e94-4b1f-9f48-3387bfd00001', true);
do $$
declare
  first_id constant uuid := 'f6fbad8c-9e94-4b1f-9f48-3387bfd00a01';
  second_id constant uuid := 'f6fbad8c-9e94-4b1f-9f48-3387bfd00a02';
  foreign_id constant uuid := 'f6fbad8c-9e94-4b1f-9f48-3387bfd00b01';
  result jsonb;
begin
  begin
    perform public.set_active_task(foreign_id, 0);
    raise exception 'A foreign task was selected';
  exception when sqlstate 'PT404' then null;
  end;

  begin
    update public.user_preferences set active_task_id = first_id where user_id = auth.uid();
    raise exception 'Direct write bypassed active task validation';
  exception when insufficient_privilege then null;
  end;

  result := public.set_active_task(first_id, 0);
  if (result->>'active_task_id')::uuid is distinct from first_id
    or (result->>'active_task_version')::bigint is distinct from 1::bigint
    or (select version from public.user_preferences where user_id = auth.uid()) is distinct from 1::bigint then
    raise exception 'Selection has an invalid revision or interfered with settings';
  end if;
  if public.set_active_task(first_id, 0) is distinct from result then
    raise exception 'Selection retry changed the committed result';
  end if;

  begin
    perform public.set_active_task(second_id, 0);
    raise exception 'A stale account view overwrote the current selection';
  exception when sqlstate 'PT409' then null;
  end;

  result := public.delete_task(first_id, 1);
  if result->>'active_task_id' is not null
    or (result->>'active_task_version')::bigint is distinct from 2::bigint then
    raise exception 'Deleting the selected task did not clear the selection';
  end if;

  begin
    perform public.set_active_task(first_id, 2);
    raise exception 'A deleted task was selected';
  exception when sqlstate 'PT404' then null;
  end;

  perform public.set_active_task(second_id, 2);
  result := public.delete_task(first_id, 1);
  if (result->>'active_task_id')::uuid is distinct from second_id then
    raise exception 'Retrying the deletion cleared a later selection';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', 'f6fbad8c-9e94-4b1f-9f48-3387bfd00002', true);
do $$
begin
  if exists (select 1 from public.user_preferences where active_task_id is not null) then
    raise exception 'Another owner selection was visible';
  end if;
end;
$$;

select extensions.pass('Active task is owner-bound, versioned, retry-safe and cleared atomically with deletion.');
select * from extensions.finish();
rollback;
