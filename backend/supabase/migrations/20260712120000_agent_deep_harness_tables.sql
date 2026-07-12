create table if not exists public.agent_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null,
  title text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid references public.agent_threads(id) on delete set null,
  user_id uuid references public.users(id) on delete cascade,
  role text not null,
  status text not null default 'running',
  goal text,
  final_response jsonb not null default '{}',
  warnings text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.agent_events (
  id uuid primary key default gen_random_uuid(),
  run_id uuid,
  thread_id uuid,
  user_id uuid references public.users(id) on delete cascade,
  role text,
  event_type text not null,
  node text,
  label text,
  status text,
  summary text,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.agent_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null,
  memory_type text not null,
  content jsonb not null default '{}',
  source_run_id uuid,
  confidence numeric(5,4),
  created_at timestamptz not null default now()
);

create table if not exists public.agent_artifacts (
  id uuid primary key default gen_random_uuid(),
  run_id uuid,
  user_id uuid references public.users(id) on delete cascade,
  artifact_type text not null,
  title text,
  content jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_events_run_id_created_at on public.agent_events(run_id, created_at);
create index if not exists idx_agent_memories_user_role_created_at on public.agent_memories(user_id, role, created_at desc);
create index if not exists idx_agent_runs_user_role_created_at on public.agent_runs(user_id, role, created_at desc);

alter table public.agent_threads enable row level security;
alter table public.agent_runs enable row level security;
alter table public.agent_events enable row level security;
alter table public.agent_memories enable row level security;
alter table public.agent_artifacts enable row level security;
