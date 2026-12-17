import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";

// PLANTED: unsigned-webhook. The body is trusted as it arrives. Nothing checks
// the Stripe-Signature header with stripe.webhooks.constructEvent, so a request
// from anyone is treated as a real payment.
export async function POST(request: Request) {
  const event = await request.json();

  if (event.type === "checkout.session.completed") {
    const invoiceId = event.data.object.metadata?.invoice_id;
    await supabaseAdmin.from("invoices").update({ paid: true }).eq("id", invoiceId);
  }

  return NextResponse.json({ received: true });
}
