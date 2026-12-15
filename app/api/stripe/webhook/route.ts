import type Stripe from "stripe";
import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// A Stripe chama este endereço quando um pagamento da loja termina.
// Eventos a ativar no webhook: checkout.session.completed, checkout.session.expired,
//   checkout.session.async_payment_succeeded, checkout.session.async_payment_failed
export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  const body = await req.text();

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature!, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return NextResponse.json({ error: "Assinatura inválida" }, { status: 400 });
  }

  try {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.order_id;
    if (session.object === "checkout.session" && orderId && session.metadata?.loja === "loja") {
      switch (event.type) {
        case "checkout.session.completed":
          if (session.payment_status === "unpaid") await markAwaiting(orderId, session);
          else await markPaid(orderId, session);
          break;
        case "checkout.session.async_payment_succeeded":
          await markPaid(orderId, session);
          break;
        case "checkout.session.async_payment_failed":
        case "checkout.session.expired":
          await release(orderId);
          break;
      }
    }
  } catch (err) {
    console.error("Erro no webhook", event.type, err);
    return NextResponse.json({ error: "Erro a processar" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}

function customer(session: Stripe.Checkout.Session) {
  const details = session.collected_information?.shipping_details;
  return {
    customer_name: details?.name || session.customer_details?.name || null,
    email: session.customer_details?.email || null,
    phone: session.customer_details?.phone || null,
    address: details?.address || session.customer_details?.address || null,
    total_cents: session.amount_total ?? undefined,
  };
}

// O webhook da conta pode usar uma versão antiga da Stripe: lê-se sempre a sessão atual com a versão da loja
async function fresh(session: Stripe.Checkout.Session) {
  try { return await getStripe().checkout.sessions.retrieve(session.id); } catch { return session; }
}

async function markPaid(orderId: string, sessionIn: Stripe.Checkout.Session) {
  const session = await fresh(sessionIn);
  const db = createAdminClient();
  const { error } = await db.from("orders")
    .update({ status: "paid", paid_at: new Date().toISOString(), stripe_session_id: session.id, ...customer(session) })
    .eq("id", orderId).in("status", ["pending", "awaiting"]);
  if (error) throw error;
}

// Pagamento por referência (ex.: Multibanco): as unidades ficam reservadas até a Stripe confirmar
async function markAwaiting(orderId: string, sessionIn: Stripe.Checkout.Session) {
  const session = await fresh(sessionIn);
  const db = createAdminClient();
  const { error } = await db.from("orders")
    .update({ status: "awaiting", stripe_session_id: session.id, ...customer(session) })
    .eq("id", orderId).eq("status", "pending");
  if (error) throw error;
}

// Não pagou: a encomenda fecha e as unidades voltam à loja (só uma vez)
async function release(orderId: string) {
  const db = createAdminClient();
  const { data, error } = await db.from("orders")
    .update({ status: "expired" })
    .eq("id", orderId).in("status", ["pending", "awaiting"])
    .select("items");
  if (error) throw error;
  const row = data?.[0];
  if (!row) return;
  // Linhas encomendadas ao fornecedor (sem stock) não reservaram nada
  const items = (row.items as { id: string; variant_id?: string | null; qty: number; backorder?: boolean }[]).filter((i) => !i.backorder).map(({ id, variant_id, qty }) => ({ id, variant_id: variant_id ?? null, qty }));
  const { error: relError } = await db.rpc("release_items", { p_items: items });
  if (relError) throw relError;
}
