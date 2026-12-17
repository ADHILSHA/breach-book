---
id: BB-000
title: The mistake in plain words, not the company name
check: supabase-open-table
stack: [supabase, nextjs]
builder: lovable        # only if the disclosure names it; delete this line otherwise
disclosed: 2025-01-01
fixed: 2025-01-15
disclosure: https://example.com/public-disclosure
fix_evidence: https://example.com/public-fix-evidence
impact: what was exposed, as the disclosure reports it
---
## What went wrong

The mistake in plain words, in two or three sentences. Say what was misconfigured, not how anyone could use it.

## How to spot it

What to look for in your own code or config. This is what the check looks for too.

## The fix

The safe pattern, with a short snippet that uses placeholders, never real values.

```sql
alter table public.orders enable row level security;
```
