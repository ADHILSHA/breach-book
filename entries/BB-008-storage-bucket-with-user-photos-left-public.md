---
id: BB-008
title: A cloud storage bucket holding private user photos was left open to the public
check: public-bucket
stack: [google-cloud-storage]
disclosed: 2025-07-16
fixed: 2025-07-22
disclosure: https://www.mactech.com/2025/07/16/cybernews-claims-ios-fitify-app-has-a-massive-data-leak
fix_evidence: https://www.ctvnews.ca/sci-tech/article/fitify-shuts-down-cloud-storage-after-373000-private-files-left-unprotected-report-says/
impact: About 373,000 files, including progress photos, body scans and profile pictures of fitness app users
---
## What went wrong

A fitness app stored the photos users uploaded, including progress pictures and body scans, in a Google Cloud Storage bucket. The bucket allowed public access, so the files were not limited to the user who uploaded them. Researchers reported it, and the company secured the bucket.

## How to spot it

Check every bucket your app writes user uploads to. In Google Cloud, look for `allUsers` or `allAuthenticatedUsers` in the bucket's permissions. In Supabase, look for `public = true` on a bucket in your migrations or `config.toml`. Breach Book's bucket check reports buckets made public in code, unless the name says they hold public media such as avatars.

## The fix

Keep private uploads in a private bucket and hand out short-lived signed links from your server.

```ts
const [url] = await bucket.file(path).getSignedUrl({
  action: "read",
  expires: Date.now() + 5 * 60 * 1000,
});
```

Google's guide: https://cloud.google.com/storage/docs/access-control/signed-urls
