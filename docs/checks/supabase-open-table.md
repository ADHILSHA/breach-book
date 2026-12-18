# supabase-open-table

**Severity:** high

Every Supabase app ships its public anon key to the browser. That is by design, because row-level security (RLS) decides what the key can read. A table in the `public` schema without RLS, or with a policy that says `using (true)` for everyone, can be read and changed by anyone who copies the key out of the page.

## What the repo scan reads

Every `.sql` file, in path order, the way Supabase runs migrations:

- `create table` in the `public` schema with no later `enable row level security`
- `disable row level security` on a public table
- a `select` or `all` policy for the `anon` or `public` role that says `using (true)`

## What the URL scan reads

With `--url` on an app you own, Breach Book finds the Supabase project and anon key in the app's own JavaScript, then sends a `HEAD` request per table asking only for the row count. It never asks for rows. A table that reports more than zero rows to the anon key is reported.

## What it can't see

Tables made in the Supabase dashboard and never written to a migration, and policies whose condition is always true but written another way. A count of zero is not proof the table is safe.

## The fix

```sql
alter table public.customers enable row level security;

create policy "owners read their customers"
  on public.customers for select
  to authenticated
  using (auth.uid() = owner_id);
```

Supabase's guide: https://supabase.com/docs/guides/database/postgres/row-level-security
