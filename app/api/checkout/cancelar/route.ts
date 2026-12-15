import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/shop";

export const runtime = "nodejs";

// A cliente voltou atrás no pagamento: fecha-o já, para as unidades voltarem logo à loja.
// (A devolução ao stock é feita pelo webhook quando a Stripe confirma que o pagamento expirou.)
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("encomenda") || "";
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    const db = createAdminClient();
    const { data: order } = await db.from("orders").select("status,stripe_session_id").eq("id", id).maybeSingle();
    if (order?.status === "pending" && order.stripe_session_id) {
      try { await getStripe().checkout.sessions.expire(order.stripe_session_id); } catch {}
    }
  }
  return NextResponse.redirect(`${siteUrl()}/?carrinho=1`, 303);
}
