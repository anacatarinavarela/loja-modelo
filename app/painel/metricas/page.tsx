import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { euros, siteUrl } from "@/lib/shop";
import Shell from "../Shell";
import { countToShip } from "../data";

export const dynamic = "force-dynamic";

type Row = { k: string | null; n: number; cents?: number };
type Stats = {
  visitas: number; pessoas: number; adicionaram: number; pagamento: number; encomendas: number; unidades: number; faturacao: number;
  vendidos: Row[]; adicionados: Row[]; categorias: Row[]; origem: Row[]; dispositivo: Row[]; meses: { m: string; v: number }[];
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ORIGEM: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", whatsapp: "WhatsApp", google: "Pesquisa (Google…)", plataforma: "A tua plataforma", direto: "Acesso direto", outro: "Outros sites" };

// Primeiro dia de um mês, à meia-noite de Lisboa, em UTC
function lisbonStart(y: number, m: number) {
  const guess = new Date(Date.UTC(y, m, 1));
  const off = new Date(guess.toLocaleString("en-US", { timeZone: "Europe/Lisbon" })).getTime() - new Date(guess.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
  return new Date(guess.getTime() - off);
}

function List({ title, rows, empty, label, money }: { title: string; rows: Row[]; empty: string; label?: (k: string) => string; money?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="box" style={{ display: "grid", gap: 10 }}>
      <b>{title}</b>
      {rows.length === 0 && <span className="muted" style={{ fontSize: ".92rem" }}>{empty}</span>}
      {rows.map((r, i) => (
        <div key={i} style={{ display: "grid", gap: 4 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: ".95rem" }}>
            <span>{label ? label(r.k ?? "") : r.k || "—"}</span>
            <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{r.n}{money && r.cents != null ? ` · ${euros(r.cents)}` : ""}</span>
          </div>
          <div style={{ height: 8, borderRadius: 8, background: "#F3E6DA" }}>
            <div style={{ width: `${(r.n / max) * 100}%`, height: "100%", borderRadius: 8, background: "var(--g)" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default async function Metricas({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  if (!(await currentAdmin())) redirect("/painel/entrar?motivo=sem-acesso");
  const { mes } = await searchParams;
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Lisbon" }));
  const cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const sel = /^\d{4}-\d{2}$/.test(mes ?? "") ? mes! : cur;
  const [y, m] = sel.split("-").map(Number);
  const from = lisbonStart(y, m - 1);
  const to = lisbonStart(m === 12 ? y + 1 : y, m === 12 ? 0 : m);

  const [{ data, error }, toShip] = await Promise.all([
    createAdminClient().rpc("loja_stats", { p_from: from.toISOString(), p_to: to.toISOString() }),
    countToShip(),
  ]);
  const s = data as Stats | null;

  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const label = (k: string) => { const [yy, mm] = k.split("-").map(Number); return `${MESES[mm - 1]}${yy !== now.getFullYear() ? " " + String(yy).slice(2) : ""}`; };

  if (error || !s) {
    return (
      <Shell tab="metricas" toShip={toShip} title="Métricas">
        <div className="box"><p style={{ margin: 0 }}>As métricas ainda não estão ativas: falta criar na Supabase o sítio onde ficam guardadas (ficheiro <b>002_metricas.sql</b>).</p></div>
      </Shell>
    );
  }

  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const byMonth = Object.fromEntries(s.meses.map((x) => [x.m, x.v]));
  const maxV = Math.max(1, ...months.map((k) => byMonth[k] ?? 0));
  const tiles: [string, string, string][] = [
    ["Visitas", String(s.visitas), `${s.pessoas} ${s.pessoas === 1 ? "pessoa" : "pessoas"}`],
    ["Juntaram ao carrinho", String(s.adicionaram), `${pct(s.adicionaram, s.pessoas)} de quem visitou`],
    ["Foram pagar", String(s.pagamento), `${pct(s.pagamento, s.adicionaram)} de quem juntou`],
    ["Encomendas pagas", String(s.encomendas), `${s.unidades} ${s.unidades === 1 ? "unidade" : "unidades"} vendidas`],
    ["Faturação", euros(s.faturacao), "com portes incluídos"],
    ["Conversão", pct(s.encomendas, s.pessoas), "visitas que compraram"],
  ];

  return (
    <Shell tab="metricas" toShip={toShip} title="Métricas da loja">
      <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
        {months.map((k) => (
          <a key={k} href={`/painel/metricas?mes=${k}`} className={k === sel ? "btn small" : "btn small line"} style={{ flex: "none" }}>{label(k)}</a>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
        {tiles.map(([t, v, sub]) => (
          <div className="box" key={t} style={{ display: "grid", gap: 2 }}>
            <span className="muted" style={{ fontSize: ".85rem" }}>{t}</span>
            <b style={{ fontSize: "1.7rem", letterSpacing: "-.02em" }}>{v}</b>
            <span className="muted" style={{ fontSize: ".82rem" }}>{sub}</span>
          </div>
        ))}
      </div>
      <div className="box">
        <b>Visitas por mês</b>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 140, marginTop: 14 }}>
          {months.map((k) => {
            const v = byMonth[k] ?? 0;
            return (
              <a key={k} href={`/painel/metricas?mes=${k}`} title={`${label(k)}: ${v} visitas`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, height: "100%", justifyContent: "flex-end", textDecoration: "none" }}>
                <span style={{ fontSize: ".72rem", color: "var(--mut)" }}>{v || ""}</span>
                <span style={{ width: "100%", maxWidth: 34, height: `${Math.max(3, (v / maxV) * 100)}%`, borderRadius: 8, background: k === sel ? "var(--g)" : "#EAD5C4" }} />
                <span style={{ fontSize: ".72rem", color: k === sel ? "var(--b)" : "var(--mut)", fontWeight: k === sel ? 700 : 400 }}>{label(k)}</span>
              </a>
            );
          })}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 14 }}>
        <List title="Produtos mais vendidos" rows={s.vendidos} money empty="Ainda sem vendas neste mês." />
        <List title="Mais juntados ao carrinho" rows={s.adicionados} empty="Ninguém juntou produtos ao carrinho neste mês." />
        <List title="Categorias mais clicadas" rows={s.categorias} empty="Ainda sem cliques nas categorias." />
        <List title="De onde vêm as visitas" rows={s.origem} label={(k) => ORIGEM[k] ?? k} empty="Ainda sem visitas neste mês." />
        <List title="Dispositivo" rows={s.dispositivo} label={(k) => k.charAt(0).toUpperCase() + k.slice(1)} empty="Ainda sem visitas neste mês." />
      </div>
      <p className="muted" style={{ fontSize: ".85rem", margin: 0 }}>
        As tuas visitas não contam quando tens a sessão do painel iniciada. Sem cookies: cada pessoa é contada de forma anónima uma vez por dia, por isso “pessoas” é uma estimativa.
        Para saber de onde vem cada venda, usa nos stories o link <b>{siteUrl().replace(/^https?:\/\//, "")}/?ref=instagram</b>.
      </p>
    </Shell>
  );
}
