-- Demo schema for Breach Book's test fixture. Deliberately insecure in two places.

-- Safe: invoices have row-level security and a policy per owner.
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id),
  customer_id uuid not null,
  amount_cents integer not null,
  paid boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.invoices enable row level security;

create policy "owners read their invoices"
  on public.invoices for select
  using (auth.uid() = owner_id);

-- PLANTED: supabase-open-table. Row-level security is never enabled on this
-- table, so anyone with the public anon key can read every customer.
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id),
  name text not null,
  email text not null,
  phone text
);

-- PLANTED: public-bucket. Invoice PDFs are private to each owner, but the
-- bucket is created public, so every file is served to anyone with its path.
insert into storage.buckets (id, name, public)
values ('invoice-pdfs', 'invoice-pdfs', true);

-- Safe: avatars are meant to be public.
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true);
