---
id: BB-002
title: A SECURITY DEFINER database function let anyone write usage records for any organization
check: supabase-open-table
stack: [supabase]
disclosed: 2026-06-24
fixed: 2026-06-24
disclosure: https://osv.dev/vulnerability/GHSA-42f8-v563-5763
fix_evidence: https://www.vulncheck.com/advisories/supabase-capgo-unauthenticated-cross-tenant-build-time-accounting-poisoning-via-record-build-time-rpc
impact: Build-time and billing records of any organization could be changed with only the public anon key (fixed in 12.128.2)
---
## What went wrong

An open source app update service built on Supabase had a database function that records build time for an organization. The function was declared `security definer`, so it ran with its owner's rights and row-level security did not apply inside it. It never checked that the caller belonged to the organization it was writing for, and the anon role could still call it through the API. Anyone with the public key could add usage records to any organization's billing. Version 12.128.2 fixed it.

## How to spot it

Search your migrations for `security definer`. For each such function in the `public` schema, check that it compares `auth.uid()` with the owner of the rows it touches, or that `execute` is revoked from `anon` and `public`. Supabase grants new public functions to the anon role by default.

## The fix

Check the caller inside the function, or keep it for the server only.

```sql
revoke execute on function public.record_usage from anon, public;
grant execute on function public.record_usage to service_role;
```
