# supabase-open-table

**Severity:** high

Every Supabase app ships its public anon key to the browser. That is by design, because row-level security (RLS) decides what the key can read. A table in the `public` schema without RLS, or with a policy that says `using (true)` for everyone, can be read and changed by anyone who copies the key out of the page.

## What the repo scan reads

Every `.sql` file, in path order, the way Supabase runs migrations:

- `create table` in the `public` schema with no later `enable row level security`
- `disable row level security` on a public table
- a `select` or `all` policy for the `anon` or `public` role that says `using (true)`
- an `insert`, `update` or `delete` policy for the `anon` or `public` role that says `using (true)` or `with check (true)`
- the same kind of write policy on `storage.objects`, which lets anyone upload, replace or delete files in your buckets. Read policies there are left to the bucket check, since a public bucket of avatars is fine.
- a `security definer` function in the `public` schema that nothing in its body checks the caller (`auth.uid()`, `auth.jwt()`, `auth.role()`) and whose `execute` right is never revoked from `anon` or `public`. Such a function skips RLS, and Supabase lets the anon key call public functions through the API by default.

## What the URL scan reads

With `--url` on an app you own, Breach Book finds the Supabase project and anon key in the app's own JavaScript, then sends a `HEAD` request per table asking only for the row count. It never asks for rows. A table that reports more than zero rows to the anon key is reported.

## What it can't see

Tables made in the Supabase dashboard and never written to a migration, policies whose condition is always true but written another way, and a definer function whose caller check is there but wrong. A count of zero is not proof the table is safe.

## The fix

```sql
alter table public.customers enable row level security;

create policy "owners read their customers"
  on public.customers for select
  to authenticated
  using (auth.uid() = owner_id);
```

For a function that has to skip RLS, check the caller first, or take it away from the anon key:

```sql
revoke execute on function public.record_usage from anon, public;
```

Supabase's guides: https://supabase.com/docs/guides/database/postgres/row-level-security and https://supabase.com/docs/guides/database/functions#security-definer-vs-invoker
