"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIES, TAGS } from "@/lib/shop";

export type ProductInput = {
  id?: string;
  name: string;
  description: string;
  category: string;
  tag: string | null;
  section?: string;
  option_kind?: string;
  price: string;          // em euros, como a administradora escreve ("12,90")
  stock: number;
  image_url: string | null;
  active: boolean;
  position: number;
  variants?: { id?: string; name: string; swatch: string; image_url: string | null; stock: number }[];
  made_to_order?: boolean;
  lead_days?: number;
  backorder?: boolean;
  backorder_days?: number;
  quiz?: boolean;
  kits?: { line: string; name: string; description: string; price: string; image_url: string | null }[];
};

function cents(price: string) {
  const n = Number(String(price).replace(/\s|€/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export async function saveProduct(input: ProductInput): Promise<{ error?: string; id?: string }> {
  await requireAdmin();
  const name = input.name.trim();
  if (!name) return { error: "Escreve o nome do produto." };
  let price_cents = cents(input.price);
  if (input.quiz) {
    // No kit com questionário o preço vem de cada kit; guarda-se o mais baixo como referência
    const ps = (input.kits ?? []).map((k) => cents(k.price)).filter((x): x is number => x !== null && x >= 50);
    if (!ps.length) return { error: "Põe o nome e o preço de pelo menos um kit." };
    price_cents = Math.min(...ps);
  }
  if (price_cents === null || price_cents < 50) return { error: "Escreve um preço válido (mínimo 0,50 €)." };
  const stock = Math.max(0, Math.floor(Number(input.stock) || 0));
  const row = {
    name: name.slice(0, 120),
    description: input.description.trim().slice(0, 400),
    category: (CATEGORIES as readonly string[]).includes(input.category) ? input.category : CATEGORIES[0],
    tag: input.tag && (TAGS as readonly string[]).includes(input.tag) ? input.tag : null,
    section: input.section === "extras" ? "extras" : "principal",
    option_kind: input.option_kind === "versao" ? "versao" : "cor",
    price_cents,
    stock,
    image_url: input.image_url || null,
    active: !!input.active,
    position: Math.floor(Number(input.position) || 0),
    made_to_order: !!input.made_to_order || !!input.quiz,
    lead_days: Math.min(90, Math.max(1, Math.floor(Number(input.lead_days) || 10))),
    backorder: input.backorder !== false,
    backorder_days: Math.min(90, Math.max(1, Math.floor(Number(input.backorder_days) || 21))),
    quiz: !!input.quiz,
    updated_at: new Date().toISOString(),
  };
  const db = createAdminClient();
  if (input.id) {
    const { error } = await db.from("products").update(row).eq("id", input.id);
    if (error) return { error: "Não foi possível guardar. Tenta outra vez." };
  } else {
    const { data, error } = await db.from("products").insert(row).select("id").single();
    if (error || !data) return { error: "Não foi possível guardar. Tenta outra vez." };
    input.id = data.id;
  }
  // Cores: guarda as que vieram do formulário, apaga as que foram tiradas
  const colors = (input.variants ?? [])
    .map((v, i) => ({
      id: v.id && /^[0-9a-f-]{36}$/i.test(v.id) ? v.id : undefined,
      name: String(v.name || "").trim().slice(0, 40),
      swatch: /^#[0-9a-f]{6}$/i.test(v.swatch) ? v.swatch : "#C0562B",
      image_url: v.image_url || null,
      stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
      position: i,
    }))
    .filter((v) => v.name);
  const { data: old } = await db.from("product_variants").select("id").eq("product_id", input.id!);
  const keep = new Set(colors.filter((c) => c.id).map((c) => c.id));
  const gone = (old ?? []).map((o) => o.id).filter((id) => !keep.has(id));
  if (gone.length) await db.from("product_variants").delete().in("id", gone);
  for (const c of colors) {
    const { id, ...row } = c;
    const { error } = id
      ? await db.from("product_variants").update(row).eq("id", id).eq("product_id", input.id!)
      : await db.from("product_variants").insert({ ...row, product_id: input.id! });
    if (error) return { error: "O produto foi guardado, mas houve um erro nas cores. Tenta guardar outra vez.", id: input.id };
  }
  // Kits do questionário: um por linha (os que ficarem sem nome ou preço não aparecem)
  if (input.quiz) {
    const kits = (input.kits ?? []).filter((k) => ["blemish", "wrinkle", "lift", "restore"].includes(k.line));
    for (const k of kits) {
      const pc = cents(k.price);
      if (!k.name.trim() || pc === null || pc < 50) {
        await db.from("kit_options").delete().eq("product_id", input.id!).eq("line", k.line);
        continue;
      }
      const { error } = await db.from("kit_options").upsert(
        { product_id: input.id!, line: k.line, name: k.name.trim().slice(0, 120), description: k.description.trim().slice(0, 800), price_cents: pc, image_url: k.image_url || null },
        { onConflict: "product_id,line" });
      if (error) return { error: "O produto foi guardado, mas houve um erro nos kits. Tenta guardar outra vez.", id: input.id };
    }
  }

  // Num produto com cores, as unidades do produto são a soma das cores
  if (colors.length) await db.from("products").update({ stock: colors.reduce((a, c) => a + c.stock, 0) }).eq("id", input.id!);

  revalidatePath("/");
  revalidatePath("/painel");
  return { id: input.id };
}

export async function changeStock(id: string, delta: number) {
  await requireAdmin();
  const db = createAdminClient();
  const { data } = await db.from("products").select("stock, product_variants(id)").eq("id", id).single();
  if (!data || (data.product_variants as unknown[] | null)?.length) return; // com cores, muda-se por cor
  await db.from("products").update({ stock: Math.max(0, data.stock + delta), updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/painel");
  revalidatePath("/");
}

export async function toggleActive(id: string, active: boolean) {
  await requireAdmin();
  await createAdminClient().from("products").update({ active, updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/painel");
  revalidatePath("/");
}

export async function deleteProduct(id: string) {
  await requireAdmin();
  await createAdminClient().from("products").delete().eq("id", id);
  revalidatePath("/painel");
  revalidatePath("/");
  redirect("/painel");
}

// Dá um endereço para o telemóvel enviar a fotografia diretamente para a Supabase
export async function imageUploadUrl(ext: string): Promise<{ error?: string; path?: string; token?: string; publicUrl?: string }> {
  await requireAdmin();
  const safe = /^(jpg|jpeg|png|webp)$/i.test(ext) ? ext.toLowerCase() : "jpg";
  const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${safe}`;
  const db = createAdminClient();
  const { data, error } = await db.storage.from("produtos").createSignedUploadUrl(path);
  if (error || !data) return { error: "Não foi possível preparar o envio da fotografia." };
  const { data: pub } = db.storage.from("produtos").getPublicUrl(path);
  return { path, token: data.token, publicUrl: pub.publicUrl };
}

export async function markShipped(id: string, shipped: boolean) {
  await requireAdmin();
  await createAdminClient().from("orders")
    .update(shipped ? { status: "shipped", shipped_at: new Date().toISOString() } : { status: "paid", shipped_at: null })
    .eq("id", id).in("status", shipped ? ["paid"] : ["shipped"]);
  revalidatePath("/painel/encomendas");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/painel/entrar");
}

export type SettingsInput = { store_name: string; badge: string; title: string; text: string; seal: string; photo_url: string | null; shipping: string; palette: string; sec1_label?: string; sec1_title?: string; sec1_text?: string; sec2_label?: string; sec2_title?: string; sec2_text?: string };

export async function saveSettings(input: SettingsInput): Promise<{ error?: string }> {
  await requireAdmin();
  const name = input.store_name.trim();
  if (!name) return { error: "Escreve o nome da loja." };
  if (!input.title.trim()) return { error: "Escreve o título da página." };
  const ship = Math.round(Number(String(input.shipping).replace(",", ".").replace(/[^\d.]/g, "")) * 100);
  if (!Number.isFinite(ship) || ship < 0) return { error: "Escreve um valor de envio válido (ex.: 3,50 ou 0)." };
  const { PALETTES } = await import("@/lib/settings");
  const { error } = await createAdminClient().from("store_settings").upsert({
    id: 1, store_name: name.slice(0, 60), badge: input.badge.trim().slice(0, 80), title: input.title.trim().slice(0, 140),
    text: input.text.trim().slice(0, 400), seal: input.seal.trim().slice(0, 60), photo_url: input.photo_url || null,
    sec1_label: (input.sec1_label ?? "").trim().slice(0, 40), sec1_title: (input.sec1_title ?? "").trim().slice(0, 80), sec1_text: (input.sec1_text ?? "").trim().slice(0, 200),
    sec2_label: (input.sec2_label ?? "").trim().slice(0, 40), sec2_title: (input.sec2_title ?? "").trim().slice(0, 80), sec2_text: (input.sec2_text ?? "").trim().slice(0, 200),
    shipping_cents: ship, palette: input.palette in PALETTES ? input.palette : "terracota", updated_at: new Date().toISOString(),
  });
  if (error) return { error: "Não foi possível guardar. Tenta outra vez." };
  revalidatePath("/", "layout");
  return {};
}
