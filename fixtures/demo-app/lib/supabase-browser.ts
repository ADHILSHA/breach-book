import { createClient } from "@supabase/supabase-js";

// Safe: the anon key is meant to be public. Row-level security decides what it can read.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);
