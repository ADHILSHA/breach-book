---
id: BB-004
title: Browser API keys meant to be public quietly gained access to a paid AI API on the same project
check: secret-in-bundle
stack: [google-cloud, gemini]
disclosed: 2026-02-25
fixed: 2026-06-19
disclosure: https://trufflesecurity.com/blog/google-api-keys-werent-secrets-but-then-gemini-changed-the-rules
fix_evidence: https://trufflesecurity.com/blog/google-fixes-gemini-api-key-privilege-escalation-issue
impact: Truffle Security found 2,863 live keys in public web pages that could call the Gemini API on their owners' projects and bills
---
## What went wrong

Google API keys for services such as Maps have long been placed in web pages, and that was safe while the key could only reach those services. When a project also turned on the Gemini API, existing keys without API restrictions could call it too. A key published years earlier for a map became a key to a paid AI service and to the files and data stored with it. Google later started blocking keys found in public pages from Gemini.

## How to spot it

List the API keys in each Google Cloud project that ships a key to the browser. A key with no API restriction, in a project where the Gemini or another paid API is on, is the risk. Breach Book does not flag these keys by themselves, because a restricted browser key is normal.

## The fix

Give every browser key an API restriction to the services the page needs, and a website restriction. Call paid AI APIs from your server with a separate key. Google's guide: https://cloud.google.com/docs/authentication/api-keys
