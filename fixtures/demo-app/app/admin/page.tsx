"use client";

import { createClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

// PLANTED: secret-in-bundle. This is a client component, so the service-role
// key below is compiled into the JavaScript every visitor downloads. That key
// skips row-level security entirely.
const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY!,
);

export default function AdminPage() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    admin
      .from("customers")
      .select("id", { count: "exact", head: true })
      .then(({ count }) => setCount(count ?? 0));
  }, []);

  return <p>Customers: {count ?? "…"}</p>;
}
