---
id: BB-023
title: A storage bucket for app icons let anyone upload, replace or delete files
check: supabase-open-table
stack: [supabase]
disclosed: 2026-06-24
fixed: 2026-06-24
disclosure: https://osv.dev/vulnerability/CVE-2026-56302
fix_evidence: https://www.vulncheck.com/advisories/capgo-unsecured-supabase-images-bucket-via-missing-row-level-security
impact: Anyone could read, add or delete app icons, and the file paths showed app and user IDs (fixed in 12.128.2)
---
## What went wrong

A mobile app update platform kept app icons in a Supabase Storage bucket called `images`. Icons are meant to be seen, so a public bucket looked harmless. But the bucket had no access rules tied to who was signed in, so anyone with the public key could also upload, replace or delete files, and the folder names exposed internal IDs. Version 12.128.2 added policies for the bucket.

## How to spot it

Read the policies on `storage.objects` for each bucket, not only whether the bucket is public. Public means anyone can read; it says nothing about writing. Breach Book's table check reports insert, update and delete policies on `storage.objects` that are open to the anon role.

## The fix

Give writes to signed-in owners only, per bucket.

```sql
create policy "Owners upload icons" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'images' and owner_id = (select auth.uid())::text);
```

Supabase's guide: https://supabase.com/docs/guides/storage/security/access-control
