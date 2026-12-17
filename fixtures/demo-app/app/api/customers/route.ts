import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabase-admin";

// PLANTED: unauthed-route. No session or user check: anyone who calls this
// route gets every customer, because the admin client skips row-level security.
export async function GET() {
  const { data, error } = await supabaseAdmin.from("customers").select("id, name, email, phone");
  if (error) return NextResponse.json({ error: "failed" }, { status: 500 });
  return NextResponse.json(data);
}
