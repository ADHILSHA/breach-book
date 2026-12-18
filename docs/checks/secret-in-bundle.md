# secret-in-bundle

**Severity:** high

Anything in the JavaScript a browser downloads is public. A service-role key, a Stripe secret key or an AI provider key that ends up there can be copied by any visitor, and it keeps working until it is rotated.

## What the repo scan reads

- `process.env` and `import.meta.env` reads of a secret-sounding variable (`SERVICE_ROLE`, `SECRET`, `PRIVATE`, `PASSWORD`, `DATABASE_URL`, AI provider keys) that has a prefix bundlers ship to the browser: `NEXT_PUBLIC_`, `VITE_`, `REACT_APP_`, `EXPO_PUBLIC_`, `NUXT_PUBLIC_`, `PUBLIC_`, `GATSBY_`, `VUE_APP_`
- secret-sounding variables passed through `next.config`'s `env` option
- secret key formats written into client-side files (`"use client"` files, `public/`, Vite `src/`)
- the same public-prefixed secrets in `.env` files, when no code reads them yet

Public-by-design keys (the Supabase anon or publishable key, Stripe publishable keys, Firebase web config) are not reported.

## What the URL scan reads

The app's page and the script files it loads from its own domain, looking for the same key formats. Any key it finds is shown masked: the first few characters and the length.

## The fix

Drop the public prefix, read the key only in server code (a route handler, a server action, an edge function), and rotate it, because every earlier build already shipped it.

Next.js on environment variables: https://nextjs.org/docs/app/guides/environment-variables
