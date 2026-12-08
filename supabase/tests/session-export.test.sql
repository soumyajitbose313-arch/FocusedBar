begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(1);

insert into auth.users(id) values ('3d4967de-0f3e-4aff-a94c-7cd9ca31a001');
set local role anon;
do $$
begin
  begin
    perform public.begin_session_export();
    raise exception 'Anonymous export succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '3d4967de-0f3e-4aff-a94c-7cd9ca31a001', true);
insert into public.user_preferences(user_id) values (auth.uid());
do $$
declare
  first_session constant uuid := '51b684ea-abbb-479e-a074-3634441fb001';
  second_session constant uuid := '51b684ea-abbb-479e-a074-3634441fb002';
  ended constant timestamptz := statement_timestamp();
  boundary jsonb;
  exported uuid[];
begin
  perform public.record_session_completion(first_session, 0, 'focus', 60, ended - interval '1 minute', ended);
  boundary := public.begin_session_export();
  perform pg_sleep(0.001);
  perform public.record_session_completion(second_session, 0, 'focus', 60, ended - interval '1 minute', ended);

  select array_agg(id) into exported
    from public.focus_sessions
    where history_version = (boundary->>'history_version')::bigint
      and received_at <= (boundary->>'received_through')::timestamptz;
  if exported is distinct from array[first_session] then
    raise exception 'Session export boundary included a later insert or lost an existing row';
  end if;

  perform public.clear_session_history(0);
  if (select history_version from public.user_preferences) = (boundary->>'history_version')::bigint then
    raise exception 'History clear did not invalidate the export boundary';
  end if;
end;
$$;

select extensions.pass('History export boundary and authorization assertions passed');
select * from extensions.finish();
rollback;
