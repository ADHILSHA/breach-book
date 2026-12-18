# open-cors

**Severity:** medium

CORS tells browsers which other websites may call your API and read the answers. Echoing back whatever `Origin` asks, together with `Access-Control-Allow-Credentials: true`, lets any website make requests with your visitor's cookies and read what comes back.

## What the repo scan reads

- code that copies the request's `Origin` (or `*`) into `Access-Control-Allow-Origin` while also allowing credentials, with no allow-list check
- `cors({ origin: true, credentials: true })` and the same with `"*"` or a function that accepts every origin
- `vercel.json` headers with `*` and credentials

## What the URL scan reads

A CORS preflight (`OPTIONS`) from a made-up origin to your app and to the API routes in your repo, plus one `HEAD` request to the page itself. API routes get only the preflight, so none of their handlers run. If the made-up origin is accepted with credentials, it is reported. No response bodies are read.

## The fix

Keep a fixed list of your own domains, set the header only when the origin is on it, and allow credentials only for those.

MDN on CORS: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
