-- Waterline — database setup
-- Paste this whole file into Supabase: SQL Editor > New query > Run

create table if not exists plans (
  user_id    uuid primary key references auth.users on delete cascade,
  data       jsonb not null,
  updated_at timestamptz default now()
);

-- Row-level security: the database itself refuses cross-user reads,
-- so a bug in the front end cannot leak one person's data to another.
alter table plans enable row level security;

drop policy if exists "own rows only" on plans;
create policy "own rows only" on plans
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Size cap: one saved plan can't be bigger than 1 MB, so nobody can fill the
-- free-tier database by saving a huge plan through the public API.
-- (A real plan with hundreds of bills is well under 100 KB.)
alter table plans drop constraint if exists plan_size_limit;
alter table plans add constraint plan_size_limit check (octet_length(data::text) < 1000000);

-- Only signed-in users can touch the table at all (RLS above also scopes them to their own row).
revoke all on plans from anon;
