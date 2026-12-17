"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase-browser";

type Invoice = { id: string; amount_cents: number; created_at: string };

// Safe: reads the signed-in owner's invoices with the anon key; row-level security limits the rows.
export default function Home() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  useEffect(() => {
    supabase
      .from("invoices")
      .select("id, amount_cents, created_at")
      .then(({ data }) => setInvoices(data ?? []));
  }, []);

  return (
    <main>
      <h1>Your invoices</h1>
      <ul>
        {invoices.map((inv) => (
          <li key={inv.id}>{(inv.amount_cents / 100).toFixed(2)}</li>
        ))}
      </ul>
    </main>
  );
}
