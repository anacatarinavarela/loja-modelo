import { notFound, redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Product } from "@/lib/shop";
import Shell from "../../Shell";
import { countToShip } from "../../data";
import ProductForm from "./ProductForm";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  if (!(await currentAdmin())) redirect("/painel/entrar?motivo=sem-acesso");
  const { id } = await params;
  let product: Product | null = null;
  if (id !== "novo") {
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
    const { data } = await createAdminClient().from("products").select("*, product_variants(id,name,swatch,image_url,stock,position), kit_options(id,line,name,description,price_cents,image_url)").eq("id", id).maybeSingle();
    if (!data) notFound();
    const { product_variants, kit_options, ...rest } = data;
    product = { ...rest, kits: kit_options ?? [], variants: ((product_variants ?? []) as NonNullable<Product["variants"]>).sort((a, b) => a.position - b.position) } as Product;
  }
  const s = await getSettings();
  return (
    <Shell tab="produtos" toShip={await countToShip()} title={product ? "Editar produto" : "Novo produto"}>
      <a href="/painel" className="muted" style={{ textDecoration: "none" }}>← Voltar aos produtos</a>
      <div className="box"><ProductForm key={product?.id ?? "novo"} product={product} secs={[s.sec1_title, s.sec2_title]} /></div>
    </Shell>
  );
}
