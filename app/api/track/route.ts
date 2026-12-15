import { siteUrl } from "@/lib/shop";
import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { currentAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const KINDS = new Set(["visita", "categoria", "adicionar", "carrinho", "pagamento"]);
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|lighthouse|headless/i;

function source(ref: string, utm: string) {
  const s = `${utm} ${ref}`.toLowerCase();
  if (/instagram|\big\b/.test(s)) return "instagram";
  if (/facebook|fb\.|\bfb\b/.test(s)) return "facebook";
  if (/tiktok/.test(s)) return "tiktok";
  if (/whatsapp|wa\.me/.test(s)) return "whatsapp";
  if (/google|bing|duckduckgo/.test(s)) return "google";
  const own = siteUrl().replace(/^https?:\/\//, "");
  if (!ref || ref.includes(own) || /stripe\.com/.test(ref)) return "direto";
  return "outro";
}

function device(ua: string) {
  if (/ipad|tablet/i.test(ua)) return "tablet";
  if (/mobi|iphone|android/i.test(ua)) return "telemóvel";
  return "computador";
}

// Regista visitas e cliques da loja, sem cookies nem dados pessoais
export async function POST(req: Request) {
  try {
    const ua = req.headers.get("user-agent") || "";
    if (BOT.test(ua)) return new NextResponse(null, { status: 204 });
    if (await currentAdmin()) return new NextResponse(null, { status: 204 }); // as tuas visitas não contam
    const body = await req.json().catch(() => ({}));
    const kind = String(body.kind || "");
    if (!KINDS.has(kind)) return new NextResponse(null, { status: 204 });
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
    const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
    const visitor = createHash("sha256").update(`${ip}|${ua}|${day}|${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`).digest("hex").slice(0, 16);
    const pid = /^[0-9a-f-]{36}$/i.test(String(body.product_id || "")) ? String(body.product_id) : null;
    await createAdminClient().from("events").insert({
      kind,
      product_id: pid,
      product_name: body.product_name ? String(body.product_name).slice(0, 120) : null,
      target: body.target ? String(body.target).slice(0, 60) : null,
      visitor,
      source: kind === "visita" ? source(String(body.ref || ""), String(body.utm || "")) : null,
      device: device(ua),
      country: req.headers.get("x-vercel-ip-country") || req.headers.get("x-country") || req.headers.get("x-nf-country") || null,
    });
  } catch {}
  return new NextResponse(null, { status: 204 });
}
