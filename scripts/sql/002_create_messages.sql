create extension if not exists pgcrypto;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.messages
  add constraint messages_chat_fk
  foreign key (chat_id)
  references public.chats(id)
  on delete cascade;

alter table public.messages enable row level security;

-- RLS: only owners of parent chat can access messages
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'messages' and policyname = 'messages_select_own') then
    create policy messages_select_own on public.messages
      for select using (exists (
        select 1 from public.chats c where c.id = messages.chat_id and c.user_id = auth.uid()
      ));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'messages' and policyname = 'messages_insert_own') then
    create policy messages_insert_own on public.messages
      for insert with check (exists (
        select 1 from public.chats c where c.id = messages.chat_id and c.user_id = auth.uid()
      ));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'messages' and policyname = 'messages_update_own') then
    create policy messages_update_own on public.messages
      for update using (exists (
        select 1 from public.chats c where c.id = messages.chat_id and c.user_id = auth.uid()
      ));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'messages' and policyname = 'messages_delete_own') then
    create policy messages_delete_own on public.messages
      for delete using (exists (
        select 1 from public.chats c where c.id = messages.chat_id and c.user_id = auth.uid()
      ));
  end if;
end
$$;
