import { signOut } from "./actions";
import { getSettings } from "@/lib/settings";

export default async function Shell({ tab, toShip, title, children }: { tab: "produtos" | "encomendas" | "metricas" | "definicoes"; toShip: number; title: string; children: React.ReactNode }) {
  const s = await getSettings();
  return (
    <div className="adm">
      <div className="hero">
        <div className="in">
          <nav className="nav">
            <a className="logo" href="/painel">{s.store_name}</a>
            <span className="sp" />
            <a className="btn lite small" href="/" target="_blank" rel="noreferrer">Ver a loja</a>
            <form action={signOut}><button className="btn small" style={{ background: "rgba(255,255,255,.16)" }}>Sair</button></form>
          </nav>
          <h1>{title}</h1>
          <div className="sub">
            <a href="/painel" className={tab === "produtos" ? "on" : ""}>Produtos</a>
            <a href="/painel/encomendas" className={tab === "encomendas" ? "on" : ""}>Encomendas {toShip > 0 && <span className="n">{toShip}</span>}</a>
            <a href="/painel/metricas" className={tab === "metricas" ? "on" : ""}>Métricas</a>
            <a href="/painel/definicoes" className={tab === "definicoes" ? "on" : ""}>A minha loja</a>
          </div>
        </div>
      </div>
      <main className="in">{children}</main>
    </div>
  );
}
