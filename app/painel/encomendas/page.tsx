import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { euros } from "@/lib/shop";
import Shell from "../Shell";
import ShipButton from "./ShipButton";

export const dynamic = "force-dynamic";

type Order = {
  id: string; status: string; created_at: string; paid_at: string | null; shipped_at: string | null;
  items: { name: string; qty: number; price_cents: number; details?: string | null; lead_days?: number | null }[];
  total_cents: number; customer_name: string | null; email: string | null; phone: string | null;
  address: { line1?: string | null; line2?: string | null; postal_code?: string | null; city?: string | null } | null;
};

const LABEL: Record<string, [string, string]> = {
  paid: ["Por enviar", "wait"],
  awaiting: ["À espera do pagamento", "off"],
  shipped: ["Enviada", "ok"],
};

function when(d: string | null) {
  return d ? new Date(d).toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Lisbon" }) : "";
}

export default async function Encomendas() {
  if (!(await currentAdmin())) redirect("/painel/entrar?motivo=sem-acesso");
  const { data } = await createAdminClient().from("orders").select("*")
    .in("status", ["paid", "awaiting", "shipped"]).order("created_at", { ascending: false }).limit(200);
  const orders = (data ?? []) as Order[];
  const rank: Record<string, number> = { paid: 0, awaiting: 1, shipped: 2 };
  orders.sort((a, b) => rank[a.status] - rank[b.status]);
  const toShip = orders.filter((o) => o.status === "paid").length;
  return (
    <Shell tab="encomendas" toShip={toShip} title="Encomendas">
      {orders.length === 0 && <div className="box"><p style={{ margin: 0 }}>Ainda não há encomendas pagas. Quando alguém comprar, aparece aqui com a morada de envio.</p></div>}
      {orders.map((o) => {
        const [label, kind] = LABEL[o.status] ?? [o.status, "off"];
        const a = o.address;
        return (
          <div className="box ord" key={o.id}>
            <div className="hd">
              <div>
                <b>{o.customer_name || o.email || "Cliente"}</b>{" "}
                <span className={`pill ${kind}`}>{label}</span>
                <div className="muted" style={{ fontSize: ".85rem" }}>{when(o.paid_at || o.created_at)}{o.shipped_at ? ` · enviada a ${when(o.shipped_at)}` : ""}</div>
              </div>
              <b>{euros(o.total_cents)}</b>
            </div>
            <ul>{o.items.map((i, n) => (
              <li key={n}>{i.qty} × {i.name}
                {i.lead_days ? <span className="pill wait" style={{ marginLeft: 6 }}>Por encomenda</span> : null}
                {i.details && <div className="muted" style={{ fontSize: ".88rem" }}>{i.details}</div>}
              </li>
            ))}</ul>
            {a && <div style={{ fontSize: ".95rem" }}>{[a.line1, a.line2].filter(Boolean).join(", ")}<br />{[a.postal_code, a.city].filter(Boolean).join(" ")}</div>}
            <div className="muted" style={{ fontSize: ".9rem" }}>
              {o.email && <a href={`mailto:${o.email}`}>{o.email}</a>}{o.phone ? ` · ${o.phone}` : ""}
            </div>
            {(o.status === "paid" || o.status === "shipped") && <ShipButton id={o.id} shipped={o.status === "shipped"} />}
          </div>
        );
      })}
    </Shell>
  );
}
