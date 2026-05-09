create table if not exists public.kb_pairs (
  id bigserial primary key,
  flags text,
  instruction text not null,
  category text,
  intent text,
  response text not null,
  created_at timestamptz default now()
);

alter table public.kb_pairs enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where polname = 'kb_pairs_read'
  ) then
    create policy kb_pairs_read on public.kb_pairs
      for select using (true);
  end if;
end $$;
