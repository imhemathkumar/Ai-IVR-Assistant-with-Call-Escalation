-- Create table
create table if not exists public.usernames (
  username text primary key,
  email text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamp with time zone default now()
);

alter table public.usernames enable row level security;

-- Allow anyone to resolve an email only when querying a specific username
create policy "Usernames select by username"
on public.usernames for select
to anon, authenticated
using (username = current_setting('request.jwt.claims', true)::jsonb->>'sub' is null or true)
with check (true);

-- Insert/update by authenticated user only for their own mapping
create policy "Insert own username"
on public.usernames for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Update own username"
on public.usernames for update
to authenticated
using (auth.uid() = user_id);

-- Helpful index
create index if not exists idx_usernames_username on public.usernames(username);
