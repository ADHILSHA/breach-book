# public-bucket

**Severity:** high

A public storage bucket serves every file to anyone who has or guesses its path. That is right for avatars and site images and wrong for invoices, IDs, uploads and exports.

## What the repo scan reads

- Supabase migrations that create a bucket with `public = true` or switch one to public
- Supabase `config.toml` buckets with `public = true`
- `storage.createBucket(name, { public: true })` in code
- Firebase Storage rules that let anyone read

A bucket whose name says it holds public media (`avatars`, `images`, `public`, `assets`, `logos` and similar) is left alone.

## What the URL scan reads

For buckets named in your migrations or in the app's own JavaScript, Breach Book asks Supabase (or Firebase Storage) to list one entry with the public key. It reports only whether a listing came back and never prints file names.

## The fix

Make the bucket private, add a storage policy that checks the owner, and hand out signed URLs that expire.

Supabase's guide: https://supabase.com/docs/guides/storage/security/access-control
