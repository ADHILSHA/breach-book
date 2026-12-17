# Demo app: deliberately insecure

This is a tiny invoicing app with all 7 Breach Book mistakes planted on purpose. It is the scanner's test fixture and the subject of the README's demo GIF.

**Do not use it with real data or real keys, and do not "fix" it here.** Each mistake is marked with a `PLANTED:` comment naming the check that should catch it. The scanner must find them without reading those comments.

| Check | Where it's planted |
| --- | --- |
| `supabase-open-table` | `supabase/migrations/20261217000000_init.sql`: the `customers` table never turns on row-level security |
| `secret-in-bundle` | `app/admin/page.tsx`: a client component reads the service-role key through a `NEXT_PUBLIC_` variable |
| `firebase-open-rules` | `firestore.rules`: anyone can read and write every document |
| `public-bucket` | `supabase/migrations/20261217000000_init.sql`: the `invoice-pdfs` bucket is created public |
| `unauthed-route` | `app/api/customers/route.ts`: returns every customer with no auth check |
| `unsigned-webhook` | `app/api/webhooks/stripe/route.ts`: trusts the request body without checking Stripe's signature |
| `open-cors` | `middleware.ts`: echoes any origin back and allows credentials |

The rest of the app (the invoices table, the home page, the server-side admin client) is written the safe way, so the checks also have code they must not flag.

Only Adhil deploys this app, to his own Supabase and Firebase projects with throwaway data, for the `--url` checks and the GIF.
