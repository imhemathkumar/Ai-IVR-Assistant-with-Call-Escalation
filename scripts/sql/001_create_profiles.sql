-- Create profiles table linked to auth.users
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  phone text,
  website text,
  updated_at timestamptz default now()
);

-- Enable row-level security
alter table public.profiles enable row level security;

-- Allow users to manage their own profile
do $$
begin
  if not exists (
    select 1 from pg_policies where policyname = 'profiles_select_own'
  ) then
    create policy profiles_select_own on public.profiles
      for select using (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies where policyname = 'profiles_upsert_own'
  ) then
    create policy profiles_upsert_own on public.profiles
      for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end
$$;
