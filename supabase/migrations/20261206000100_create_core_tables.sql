begin;

create table public.tasks (
  id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  tag text check (tag is null or (tag = btrim(tag) and char_length(tag) between 1 and 50)),
  due_time text check (char_length(due_time) <= 100),
  estimated_cycles smallint not null default 1 check (estimated_cycles between 1 and 4),
  completed_cycles integer not null default 0 check (completed_cycles >= 0),
  section text not null default 'today' check (section in ('today', 'backlog')),
  status text not null default 'pending' check (status in ('pending', 'active', 'completed')),
  created_at timestamptz not null default now() check (isfinite(created_at)),
  updated_at timestamptz not null default now(),
  completed_at timestamptz check (completed_at is null or isfinite(completed_at)),
  version bigint not null default 1 check (version > 0),
  deleted_at timestamptz,
  primary key (user_id, id),
  check (
    (deleted_at is null and title is not null and title = btrim(title)
      and char_length(title) between 1 and 200)
    or (deleted_at is not null and title is null and tag is null and due_time is null)
  ),
  check ((status = 'completed') = (completed_at is not null))
);

create index tasks_owner_section_created_idx
  on public.tasks (user_id, section, created_at desc, id desc) where deleted_at is null;

create index tasks_owner_created_idx
  on public.tasks (user_id, created_at desc, id desc) where deleted_at is null;

create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'matcha' check (theme in ('matcha', 'sunrise', 'nordic')),
  focus_duration smallint not null default 25 check (focus_duration between 1 and 120),
  short_break_duration smallint not null default 5 check (short_break_duration between 1 and 60),
  long_break_duration smallint not null default 15 check (long_break_duration between 1 and 60),
  cycles_before_long_break smallint not null default 4 check (cycles_before_long_break between 1 and 12),
  auto_start_next_phase boolean not null default false,
  breathing_guidance boolean not null default true,
  continuous_ambience boolean not null default false,
  reduced_motion boolean not null default false,
  custom_accent text check (custom_accent is null or custom_accent ~ '^#[0-9A-Fa-f]{6}$'),
  history_version bigint not null default 0 check (history_version >= 0),
  updated_at timestamptz not null default now(),
  version bigint not null default 1 check (version > 0)
);

create table public.focus_sessions (
  id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid,
  task_title text check (char_length(task_title) <= 200),
  task_tag text check (char_length(task_tag) <= 50),
  phase text not null check (phase in ('focus', 'shortBreak', 'longBreak')),
  duration_seconds integer not null check (duration_seconds between 1 and 86400),
  started_at timestamptz not null check (isfinite(started_at)),
  completed_at timestamptz not null check (isfinite(completed_at)),
  received_at timestamptz not null default clock_timestamp(),
  history_version bigint not null check (history_version >= 0),
  source text not null default 'timer' check (source in ('timer', 'guest_import')),
  primary key (user_id, id),
  foreign key (user_id, task_id) references public.tasks (user_id, id),
  check (started_at <= completed_at),
  check (duration_seconds <= extract(epoch from completed_at - started_at))
);

create index focus_sessions_owner_history_idx
  on public.focus_sessions (user_id, completed_at desc, id desc);
create index focus_sessions_owner_task_idx on public.focus_sessions (user_id, task_id);

create table public.guest_imports (
  id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  source_id uuid not null,
  snapshot_hash text not null check (snapshot_hash ~ '^[a-f0-9]{64}$'),
  task_id_map jsonb not null check (jsonb_typeof(task_id_map) = 'object'),
  session_id_map jsonb not null check (jsonb_typeof(session_id_map) = 'object'),
  task_count integer not null check (task_count between 0 and 500),
  session_count integer not null check (session_count between 0 and 5000),
  preferences_applied boolean not null,
  completed_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id),
  unique (user_id, source_id),
  unique (user_id, snapshot_hash)
);

alter table public.tasks enable row level security;
alter table public.user_preferences enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.guest_imports enable row level security;

revoke all on table public.tasks, public.user_preferences, public.focus_sessions, public.guest_imports
  from public, anon, authenticated;

commit;

