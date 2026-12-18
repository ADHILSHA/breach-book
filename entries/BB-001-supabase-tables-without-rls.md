---
id: BB-001
title: Tables in a Supabase project were left without row-level security
check: supabase-open-table
stack: [supabase]
disclosed: 2026-02-02
fixed: 2026-02-01
disclosure: https://wiz.io/blog/exposed-moltbook-database-reveals-millions-of-api-keys
fix_evidence: https://infosecurity-magazine.com/news/moltbook-exposes-user-data-api
impact: About 1.5 million agent API tokens, about 35,000 email addresses and thousands of private messages were readable and writable
---
## What went wrong

A social network for AI agents kept its data in Supabase and shipped the public anon key in its JavaScript, as every Supabase app does. The tables had no working row-level security, so that public key could read and change every row, including agent tokens, email addresses and private messages. The founder had said the app was built without writing code by hand. The team closed the tables in a few rounds over about three hours once Wiz reported it.

## How to spot it

Look in your migrations for each `create table` in the `public` schema and check that a later migration runs `enable row level security` on it. Tables made in the dashboard count too, so look at the Security Advisor in the Supabase dashboard as well.

## The fix

Turn RLS on for every public table, then add a policy for each kind of access you mean to allow.

```sql
alter table public.agents enable row level security;

create policy "owners read their agents"
  on public.agents for select to authenticated
  using (auth.uid() = owner_id);
```
