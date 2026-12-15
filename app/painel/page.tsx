import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { euros, type Product } from "@/lib/shop";
import Shell from "./Shell";
import { countToShip } from "./data";
import StockButtons from "./StockButtons";

export const dynamic = "force-dynamic";

export default async function Painel() {
  if (!(await currentAdmin())) redirect("/painel/entrar?motivo=sem-acesso");
  const db = createAdminClient();
  const [{ data }, toShip] = await Promise.all([
    db.from("products").select("*, product_variants(name,stock,position)").order("position").order("created_at", { ascending: false }),
    countToShip(),
  ]);
  const products = (data ?? []) as (Product & { product_variants: { name: string; stock: number; position: number }[] })[];
  return (
    <Shell tab="produtos" toShip={toShip} title="Os teus produtos">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <p className="muted" style={{ margin: 0 }}>{products.length} {products.length === 1 ? "produto" : "produtos"} · usa − e + para acertar as unidades que tens em casa.</p>
        <a className="btn grad" href="/painel/produto/novo">+ Novo produto</a>
      </div>
      {products.length === 0 && (
        <div className="box"><p style={{ margin: 0 }}>Ainda não tens produtos. Carrega em <b>Novo produto</b> para pores o primeiro na loja.</p></div>
      )}
      {products.map((p) => (
        <div className="box prow" key={p.id}>
          <div className="th">{p.image_url && <img src={p.image_url} alt="" />}</div>
          <div className="info">
            <b>{p.name}</b>
            <small>{p.category}{p.tag ? ` · ${p.tag}` : ""} · {euros(p.price_cents)}</small>
            <div style={{ marginTop: 4 }}>
              {!p.active ? <span className="pill off">Escondido</span> : !p.made_to_order && p.stock <= 0 ? (p.backorder ? <span className="pill wait">Esgotado · aceita encomendas</span> : <span className="pill no">Esgotado</span>) : <span className="pill ok">À venda</span>}
            </div>
          </div>
          {p.made_to_order ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span className="pill wait">{p.quiz ? "Questionário · por encomenda" : "Por encomenda"} · ~{p.lead_days} dias</span>
              <StockButtons id={p.id} stock={p.stock} active={p.active} hideStock />
            </div>
          ) : p.product_variants?.length ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <small style={{ maxWidth: 260 }}>
                <b>{p.stock}</b> {p.stock === 1 ? "unidade" : "unidades"} · {[...p.product_variants].sort((a, b) => a.position - b.position).map((v) => `${v.name} ${v.stock}`).join(" · ")}
                <br /><span className="muted">As unidades de cada cor mudam em Editar.</span>
              </small>
              <StockButtons id={p.id} stock={p.stock} active={p.active} hideStock />
            </div>
          ) : (
            <StockButtons id={p.id} stock={p.stock} active={p.active} />
          )}
          <a className="btn line small" href={`/painel/produto/${p.id}`}>Editar</a>
        </div>
      ))}
    </Shell>
  );
}
