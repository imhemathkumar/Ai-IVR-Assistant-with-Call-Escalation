create extension if not exists pgcrypto;

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text,
  created_at timestamptz not null default now()
);

-- link to auth users (optional FK; Supabase recommends using references)
alter table public.chats
  add constraint chats_user_fk
  foreign key (user_id)
  references auth.users(id)
  on delete cascade;

alter table public.chats enable row level security;

-- RLS: only owners can access their rows
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'chats' and policyname = 'chats_select_own') then
    create policy chats_select_own on public.chats
      for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'chats' and policyname = 'chats_insert_own') then
    create policy chats_insert_own on public.chats
      for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'chats' and policyname = 'chats_update_own') then
    create policy chats_update_own on public.chats
      for update using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'chats' and policyname = 'chats_delete_own') then
    create policy chats_delete_own on public.chats
      for delete using (auth.uid() = user_id);
  end if;
end
$$;
