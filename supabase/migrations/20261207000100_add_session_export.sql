begin;

create function public.begin_session_export()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  current_version bigint;
begin
  if owner_id is null then raise sqlstate '28000' using message = 'UNAUTHENTICATED'; end if;

  -- Completion, import, and clear all take this same account lock.
  select history_version into current_version
    from public.user_preferences where user_id = owner_id for update;
  if not found then raise sqlstate 'PT409' using message = 'PREFERENCES_REQUIRED'; end if;

  return jsonb_build_object('history_version', current_version, 'received_through', clock_timestamp());
end;
$$;

revoke all on function public.begin_session_export() from public, anon, authenticated;
grant execute on function public.begin_session_export() to authenticated;

commit;

