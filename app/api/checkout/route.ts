import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/settings";
import { leadText, CHECKOUT_MINUTES, KIT_LINES, SKIN, TEXTURE, kitSummary, siteUrl, type KitAnswers } from "@/lib/shop";

export const runtime = "nodejs";

type Line = { id: string; variant_id: string | null; kit: KitAnswers | null; qty: number };
const UUID = /^[0-9a-f-]{36}$/i;

function cleanKit(k: unknown): KitAnswers | null {
  if (!k || typeof k !== "object") return null;
  const a = k as Record<string, unknown>;
  const line = String(a.line), day = String(a.day), night = String(a.night), skin = String(a.skin);
  if (!KIT_LINES.some((l) => l.line === line) || !(day in TEXTURE) || !(night in TEXTURE) || !(SKIN as readonly string[]).includes(skin)) return null;
  return { line: line as KitAnswers["line"], day: day as KitAnswers["day"], night: night as KitAnswers["night"], skin, meno: !!a.meno };
}

// Cria o pagamento na Stripe para todo o carrinho, reservando as unidades durante o pagamento.
export async function POST(req: Request) {
  let lines: Line[] = [];
  try {
    const body = await req.json();
    lines = (Array.isArray(body?.items) ? body.items : [])
      .map((l: Line) => ({ id: String(l.id), variant_id: l.variant_id ? String(l.variant_id) : null, kit: cleanKit(l.kit), qty: Math.floor(Number(l.qty)) }))
      .filter((l: Line) => UUID.test(l.id) && (!l.variant_id || UUID.test(l.variant_id)) && l.qty > 0 && l.qty <= 50);
  } catch {}
  if (!lines.length) return NextResponse.json({ error: "O carrinho está vazio." }, { status: 400 });

  // Junta linhas repetidas
  const merged = new Map<string, Line>();
  lines.forEach((l) => {
    const k = `${l.id}:${l.variant_id ?? ""}:${l.kit ? JSON.stringify(l.kit) : ""}`;
    const prev = merged.get(k);
    merged.set(k, { ...l, qty: (prev?.qty || 0) + l.qty });
  });
  lines = [...merged.values()];

  const db = createAdminClient();
  const { shipping_cents: SHIPPING_CENTS } = await getSettings();
  const { data: products, error } = await db
    .from("products").select("id,name,price_cents,stock,image_url,active,made_to_order,lead_days,backorder,backorder_days,quiz,product_variants(id,name,image_url,stock),kit_options(line,name,price_cents,image_url,sold_out)")
    .in("id", lines.map((l) => l.id));
  if (error) return NextResponse.json({ error: "Erro a ler os produtos. Tenta outra vez." }, { status: 500 });

  const byId = new Map((products ?? []).map((p) => [p.id, p]));
  type V = { id: string; name: string; image_url: string | null; stock: number };
  type K = { line: string; name: string; price_cents: number; image_url: string | null; sold_out: boolean | null };
  const items: { id: string; variant_id: string | null; name: string; color: string | null; details: string | null; price_cents: number; qty: number; image_url: string | null; lead: number | null; bo?: boolean }[] = [];
  for (const l of lines) {
    const p = byId.get(l.id);
    // Kit personalizado: o preço vem do kit que o questionário escolheu
    if (p?.quiz) {
      const opt = l.kit ? ((p.kit_options ?? []) as K[]).find((k) => k.line === l.kit!.line) : null;
      if (opt?.sold_out) return NextResponse.json({ error: `"${opt.name}" está esgotada de momento. Tira-a do carrinho.`, soldOut: true }, { status: 409 });
      if (!p.active || !opt || !l.kit) return NextResponse.json({ error: `"${p.name}" mudou entretanto. Tira-o do carrinho e faz o questionário outra vez.`, soldOut: true }, { status: 409 });
      items.push({ id: p.id, variant_id: null, name: opt.name, color: null, details: kitSummary(l.kit), price_cents: opt.price_cents, qty: Math.min(l.qty, 10), image_url: opt.image_url || p.image_url, lead: p.lead_days ?? 10 });
      continue;
    }
    if (p?.active && p.made_to_order) {
      const v = l.variant_id ? ((p.product_variants ?? []) as { id: string; name: string; image_url: string | null }[]).find((c) => c.id === l.variant_id) : null;
      items.push({ id: p.id, variant_id: v?.id ?? null, name: p.name, color: v?.name ?? null, details: null, price_cents: p.price_cents, qty: Math.min(l.qty, 10), image_url: v?.image_url || p.image_url, lead: p.lead_days ?? 10 });
      continue;
    }
    const colors = (p?.product_variants ?? []) as V[];
    const v = l.variant_id ? colors.find((c) => c.id === l.variant_id) : null;
    const invalid = !p || !p.active || (colors.length > 0) !== !!l.variant_id || (l.variant_id && !v);
    const stock = v ? v.stock : p?.stock ?? 0;
    // Sem unidades suficientes mas pode encomendar-se ao fornecedor: não se reserva stock
    if (!invalid && stock < l.qty && p!.backorder) {
      items.push({ id: p!.id, variant_id: v?.id ?? null, name: p!.name, color: v?.name ?? null, details: null, price_cents: p!.price_cents, qty: Math.min(l.qty, 10), image_url: v?.image_url || p!.image_url, lead: p!.backorder_days ?? 21, bo: true });
      continue;
    }
    if (invalid || stock < l.qty) {
      const name = p?.name ? `"${p.name}${v ? ` · ${v.name}` : ""}"` : "Um dos produtos";
      const msg = invalid || stock <= 0
        ? `${name} acabou de esgotar. Tira-o do carrinho para continuar.`
        : `${name} só tem ${stock} ${stock === 1 ? "unidade disponível" : "unidades disponíveis"}.`;
      return NextResponse.json({ error: msg, soldOut: true }, { status: 409 });
    }
    items.push({ id: p!.id, variant_id: v?.id ?? null, name: p!.name, color: v?.name ?? null, details: null, price_cents: p!.price_cents, qty: l.qty, image_url: v?.image_url || p!.image_url, lead: null });
  }

  // Reserva todas as unidades de uma vez (se alguém comprou entretanto, falha sem reservar nada)
  const { error: reserveError } = await db.rpc("reserve_items", { p_items: items.filter((i) => !i.bo).map(({ id, variant_id, qty }) => ({ id, variant_id, qty })) });
  if (reserveError) {
    return NextResponse.json({ error: "Um dos produtos acabou de esgotar. Atualiza a página e tenta outra vez.", soldOut: true }, { status: 409 });
  }

  const subtotal = items.reduce((a, i) => a + i.price_cents * i.qty, 0);
  const { data: order, error: orderError } = await db.from("orders").insert({
    status: "pending",
    items: items.map(({ id, variant_id, name, color, details, price_cents, qty, lead, bo }) => ({ id, variant_id, name: color ? `${name} · ${color}` : name, color, details, lead_days: lead, backorder: !!bo, price_cents, qty })),
    subtotal_cents: subtotal,
    shipping_cents: SHIPPING_CENTS,
    total_cents: subtotal + SHIPPING_CENTS,
  }).select("id").single();
  if (orderError || !order) {
    await db.rpc("release_items", { p_items: items.filter((i) => !i.bo).map(({ id, variant_id, qty }) => ({ id, variant_id, qty })) });
    return NextResponse.json({ error: "Erro a criar a encomenda. Tenta outra vez." }, { status: 500 });
  }

  const site = siteUrl();
  const leadDays = Math.max(0, ...items.map((i) => i.lead ?? 0));
  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      locale: "pt",
      client_reference_id: order.id,
      metadata: { order_id: order.id, loja: "loja", ...(leadDays ? { por_encomenda: String(leadDays) } : {}) },
      ...(leadDays ? { custom_text: { submit: { message: `Inclui produtos por encomenda: pedimo-los ao fornecedor depois do pagamento e a encomenda chega em até ${leadText(leadDays)}.` } } } : {}),
      payment_intent_data: { metadata: { order_id: order.id, loja: "loja" } },
      line_items: items.map((i) => ({
        quantity: i.qty,
        price_data: {
          currency: "eur",
          unit_amount: i.price_cents,
          product_data: {
            name: i.color ? `${i.name} · ${i.color}` : i.name,
            ...(i.details || i.lead ? { description: [i.details, i.lead ? `Por encomenda: entrega em até ${leadText(i.lead)}` : null].filter(Boolean).join(" · ") } : {}),
            ...(i.image_url ? { images: [i.image_url] } : {}),
          },
        },
      })),
      shipping_address_collection: { allowed_countries: ["PT"] },
      shipping_options: [{
        shipping_rate_data: {
          type: "fixed_amount",
          display_name: "Envio para Portugal",
          fixed_amount: { amount: SHIPPING_CENTS, currency: "eur" },
        },
      }],
      phone_number_collection: { enabled: true },
      expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_MINUTES * 60 + 30,
      success_url: `${site}/obrigada?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/api/checkout/cancelar?encomenda=${order.id}`,
    });
    await db.from("orders").update({ stripe_session_id: session.id }).eq("id", order.id);
    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("Erro a criar o pagamento", err);
    await db.rpc("release_items", { p_items: items.map(({ id, variant_id, qty }) => ({ id, variant_id, qty })) });
    await db.from("orders").update({ status: "expired" }).eq("id", order.id);
    return NextResponse.json({ error: "Não foi possível abrir o pagamento. Tenta outra vez daqui a pouco." }, { status: 502 });
  }
}
