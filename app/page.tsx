import { createAdminClient } from "@/lib/supabase/admin";
import type { Product } from "@/lib/shop";
import Store from "./Store";
import { getSettings } from "@/lib/settings";

// A montra é sempre lida na hora, para o stock aparecer certo
export const dynamic = "force-dynamic";

export default async function Home() {
  const db = createAdminClient();
  const { data } = await db
    .from("products")
    .select("id,name,description,category,tag,section,option_kind,price_cents,stock,image_url,active,position,made_to_order,lead_days,backorder,backorder_days,quiz,product_variants(id,name,swatch,image_url,stock,position),kit_options(id,line,name,description,price_cents,image_url,sold_out)")
    .eq("active", true)
    .order("position", { ascending: true })
    .order("created_at", { ascending: false });
  const products = (data ?? []).map(({ product_variants, kit_options, ...p }) => ({
    ...p,
    kits: (kit_options ?? []) as NonNullable<Product["kits"]>,
    variants: ((product_variants ?? []) as NonNullable<Product["variants"]>).sort((a, b) => a.position - b.position),
  })) as Product[];
  const settings = await getSettings();
  return <Store products={products} settings={settings} />;
}
