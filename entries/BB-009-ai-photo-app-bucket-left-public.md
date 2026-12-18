---
id: BB-009
title: An AI photo app kept every user upload in a publicly readable bucket
check: public-bucket
stack: [google-cloud-storage]
disclosed: 2026-02-20
fixed: 2026-02-20
disclosure: https://www.techradar.com/pro/security/top-android-ai-photo-and-video-editor-exposes-nearly-two-million-user-images-and-videos
fix_evidence: https://petapixel.com/2026/02/25/ai-image-app-leaks-1-5-million-user-generated-photos/
impact: About 8.27 million files, including about 1.5 million user photos and 385,000 videos
---
## What went wrong

An Android app that turns photos into AI art and video stored users' uploads and the generated results in one Google Cloud Storage bucket. The bucket was readable by anyone, so personal photos and videos sat beside the app's own media with no access check. Researchers told the developer, who locked the bucket down shortly after.

## How to spot it

Find the bucket that receives user uploads and check whether it allows public reads. Mixing user uploads with public app assets in one bucket is a warning sign, because the bucket gets opened for the assets. Breach Book's bucket check reports buckets made public in code.

## The fix

Split public assets and private uploads into separate buckets. Keep the upload bucket private, and serve files through signed URLs that expire.

```ts
await storage.bucket("user-uploads").setMetadata({
  iamConfiguration: { publicAccessPrevention: "enforced" },
});
```

Google's guide: https://cloud.google.com/storage/docs/public-access-prevention
