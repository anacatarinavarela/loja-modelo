"use client";

import { useEffect, useMemo, useState } from "react";
import type { Settings } from "@/lib/settings";
import { CATEGORIES, euros, kitSummary, leadText, parseKitKey, type KitAnswers, type Product, type Variant } from "@/lib/shop";
import Quiz from "./Quiz";
import { track } from "@/lib/track";

// Chave do carrinho: "produto" ou "produto:cor"
type Cart = Record<string, number>;
type Item = { key: string; p: Product; v: Variant | null; stock: number; real?: number; image: string | null; label: string; price: number; kit: (KitAnswers & { name: string }) | null };
const MTO_MAX = 10; // máximo por produto quando é por encomenda
const KEY = "loja-carrinho";

function Bottle() {
  return (
    <svg width="56" height="96" viewBox="0 0 70 120" aria-hidden="true">
      <rect x="23" y="4" width="24" height="22" rx="6" style={{ fill: "var(--b)" }} />
      <rect x="10" y="26" width="50" height="90" rx="18" fill="#fff" />
      <rect x="20" y="62" width="30" height="3" rx="1.5" style={{ fill: "var(--l)" }} />
    </svg>
  );
}

function BagIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 7h12l-1.2 12H7.2z" /><path d="M9 7a3 3 0 0 1 6 0" />
    </svg>
  );
}

export default function Store({ products, settings }: { products: Product[]; settings: Settings }) {
  const SHIPPING_CENTS = settings.shipping_cents;
  const [cat, setCat] = useState("Todos");
  const [cart, setCart] = useState<Cart>({});
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const [pick, setPick] = useState<Record<string, string>>({});

  // Traduz uma chave do carrinho no produto (e cor) correspondente
  const resolve = useMemo(() => (key: string): Item | null => {
    if (key.includes("|")) {
      const a = parseKitKey(key);
      const p = a ? byId[a.pid] : null;
      const opt = a && p?.quiz ? p.kits?.find((k) => k.line === a.line) : null;
      if (!a || !p || !opt) return null;
      return { key, p, v: null, stock: MTO_MAX, image: opt.image_url || p.image_url, label: opt.name, price: opt.price_cents, kit: { ...a, name: opt.name } };
    }
    const [pid, vid] = key.split(":");
    const p = byId[pid];
    if (!p || p.quiz) return null;
    const hasColors = !!p.variants?.length;
    if (hasColors !== !!vid) return null;
    const v = vid ? p.variants!.find((x) => x.id === vid) ?? null : null;
    if (vid && !v) return null;
    const real = v ? v.stock : p.stock;
    // Com encomenda ao fornecedor, pode comprar-se mesmo sem unidades em casa
    const stock = p.made_to_order ? MTO_MAX : p.backorder ? Math.max(real, MTO_MAX) : real;
    return { key, p, v, stock, real, image: v?.image_url || p.image_url, label: v ? `${p.name} · ${v.name}` : p.name, price: p.price_cents, kit: null };
  }, [byId]);

  // Carrega o carrinho guardado e acerta-o ao stock atual
  useEffect(() => {
    let saved: Cart = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
    const fixed: Cart = {};
    for (const [key, q] of Object.entries(saved)) {
      const it = resolve(key);
      if (it && it.stock > 0) fixed[key] = Math.min(q, it.stock);
    }
    setCart(fixed);
    if (new URLSearchParams(window.location.search).get("carrinho") === "1") setOpen(true);
  }, [resolve]);

  // Uma visita por sessão do browser (voltar da Stripe ou recarregar não conta outra vez)
  useEffect(() => {
    try {
      if (sessionStorage.getItem("loja-visita")) return;
      sessionStorage.setItem("loja-visita", "1");
    } catch {}
    const q = new URLSearchParams(window.location.search);
    track("visita", { ref: document.referrer, utm: q.get("utm_source") || q.get("ref") || "" });
  }, []);

  function openCart() {
    setOpen(true);
    track("carrinho");
  }

  function save(next: Cart) {
    setCart(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  }

  function change(key: string, d: number) {
    const it = resolve(key);
    if (!it) return;
    const q = Math.max(0, Math.min(it.stock, (cart[key] || 0) + d));
    const next = { ...cart };
    if (q) next[key] = q; else delete next[key];
    setError(null);
    save(next);
  }

  const lines = Object.entries(cart).map(([key, qty]) => ({ it: resolve(key), qty })).filter((l): l is { it: Item; qty: number } => !!l.it).map(({ it, qty }) => ({ ...it, qty }));
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const subtotal = lines.reduce((a, l) => a + l.qty * l.price, 0);
  const boLine = (l: { p: Product; kit: unknown; real?: number; qty: number }) => !l.kit && !l.p.made_to_order && !!l.p.backorder && l.qty > (l.real ?? 0);
  const leadDays = Math.max(0, ...lines.filter((l) => l.p.made_to_order || l.p.quiz).map((l) => l.p.lead_days ?? 10), ...lines.filter(boLine).map((l) => l.p.backorder_days ?? 21));
  const [quizFor, setQuizFor] = useState<Product | null>(null);

  const cats = ["Todos", ...CATEGORIES.filter((c) => products.some((p) => p.category === c))];
  // Esgotados vão sempre para o fim (a ordem dentro de cada grupo mantém-se)
  const isOut = (p: Product) => !(p.made_to_order || p.quiz) && (p.variants?.length ? p.variants.every((x) => x.stock <= 0) : p.stock <= 0);
  const shown = products.filter((p) => cat === "Todos" || p.category === cat).sort((a, b) => Number(isOut(a)) - Number(isOut(b)));

  const list1 = shown.filter((p) => p.section !== "extras");
  const list2 = shown.filter((p) => p.section === "extras");
  const card = (p: Product) => {
              const colors = p.variants ?? [];
              const v = colors.length ? colors.find((x) => x.id === pick[p.id]) ?? colors.find((x) => x.stock > 0) ?? colors[0] : null;
              const key = v ? `${p.id}:${v.id}` : p.id;
              const mto = !!p.made_to_order || !!p.quiz;
              const real = v ? v.stock : p.stock;
              const stock = mto ? MTO_MAX : p.backorder ? Math.max(real, MTO_MAX) : real;
              const inCart = cart[key] || 0;
              const soldOut = mto ? false : colors.length ? colors.every((x) => x.stock <= 0) : p.stock <= 0;
              const colorOut = !mto && !!v && v.stock <= 0;
              const bo = !mto && !!p.backorder && (soldOut || colorOut);
              const kitPrices = (p.kits ?? []).filter((k) => !k.sold_out).map((k) => k.price_cents);
              const maxed = inCart >= stock;
              const img = v?.image_url || p.image_url;
              return (
                <article className="pc" key={p.id}>
                  <div className="im">
                    {img ? <img src={img} alt={v ? `${p.name} · ${v.name}` : p.name} loading="lazy" /> : <Bottle />}
                    {p.tag && !soldOut && <span className="tag">{p.tag}</span>}
                    {soldOut && <div className="out"><span>Esgotado</span></div>}
                  </div>
                  <div className="cat">{p.category}</div>
                  <h3>{p.name}</h3>
                  {p.description && <p className="desc">{p.description}</p>}
                  {v && (
                    <div className="colors">
                      <span className="cname">{p.option_kind === "versao" ? "Versão" : "Cor"}: <b>{v.name}</b>{colorOut && !soldOut ? " · esgotada" : ""}</span>
                      <div className="sw" role="radiogroup" aria-label={`${p.option_kind === "versao" ? "Versões" : "Cores"} de ${p.name}`}>
                        {colors.map((c) => (
                          <button key={c.id} role="radio" aria-checked={c.id === v.id} aria-label={c.stock > 0 ? c.name : `${c.name} (esgotada)`}
                            className={(c.id === v.id ? "on" : "") + (c.stock <= 0 ? " off" : "") + (p.option_kind === "versao" ? " txt" : "")} style={p.option_kind === "versao" ? undefined : { background: c.swatch }}
                            onClick={() => setPick((o) => ({ ...o, [p.id]: c.id }))}>{p.option_kind === "versao" ? c.name : null}</button>
                        ))}
                      </div>
                    </div>
                  )}
                  {!mto && !soldOut && !colorOut && real === 1 && <div className="few">Só resta 1 unidade</div>}
                  {mto && <div className="mto">Por encomenda · entrega em cerca de {p.lead_days ?? 10} dias</div>}
                  {bo && <div className="mto">Disponível por encomenda · chega em até {leadText(p.backorder_days ?? 21)}</div>}
                  <div className="row">
                    {p.quiz && kitPrices.length ? (
                      <span className="price from"><small>A partir de</small>{(() => { const m = Math.min(...kitPrices); return m % 100 === 0 ? `${m / 100}€` : euros(m); })()}</span>
                    ) : <span className="price">{euros(p.price_cents)}</span>}
                    {p.quiz ? (
                    <button className="btn" disabled={!kitPrices.length} onClick={() => { setQuizFor(p); track("categoria", { target: "Questionário de rotina" }); }}>Fazer o teste</button>
                    ) : (
                    <button className="btn" disabled={(!bo && (soldOut || colorOut)) || maxed} onClick={() => { change(key, 1); setOpen(true); track("adicionar", { product_id: p.id, product_name: v ? `${p.name} · ${v.name}` : p.name }); }}>
                      {bo ? (maxed ? "No carrinho" : "Encomendar") : soldOut || colorOut ? "Esgotado" : maxed ? "No carrinho" : "Adicionar"}
                    </button>
                    )}
                  </div>
                </article>
              );
  };

  async function checkout() {
    setBusy(true);
    setError(null);
    track("pagamento");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: lines.map((l) => ({ id: l.p.id, variant_id: l.v?.id, kit: l.kit ? { line: l.kit.line, day: l.kit.day, night: l.kit.night, skin: l.kit.skin, meno: l.kit.meno } : undefined, qty: l.qty })) }),
      });
      const data = await res.json();
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.error || "Não foi possível abrir o pagamento. Tenta outra vez.");
      if (data.soldOut) {
        // Atualiza a página para mostrar o stock certo
        setTimeout(() => window.location.reload(), 2500);
      }
    } catch {
      setError("Não foi possível abrir o pagamento. Verifica a ligação e tenta outra vez.");
    }
    setBusy(false);
  }

  return (
    <>
      <div className="hero">
        <div className="in">
          <nav className="nav">
            <a className="logo" href="/">{settings.store_name}</a>
            <span className="sp" />
            <button className="cartbtn" onClick={openCart}>
              <BagIcon /> <span className="hide">Carrinho</span> <span className="n">{count}</span>
            </button>
          </nav>
          <div className="top">
            <div className="txt">
              {settings.badge && <span className="badge">{settings.badge}</span>}
              <h1>{settings.title}</h1>
              {settings.text && <p>{settings.text}</p>}
            </div>
            {settings.photo_url && <div className="photo">
              <img src={settings.photo_url} alt={settings.store_name} />
              <div className="seal">
                <i>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
                </i>
                <span>{settings.seal}</span>
              </div>
            </div>}
          </div>
          {cats.length > 2 && (
            <div className="tabs" role="tablist" aria-label="Categorias">
              {cats.map((c) => (
                <button key={c} role="tab" aria-selected={cat === c} className={cat === c ? "on" : ""} onClick={() => { setCat(c); track("categoria", { target: c }); }}>{c}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="in">
        {shown.length === 0 ? (
          <div className="empty shelf" style={{ display: "block" }}>
            <h2 style={{ fontSize: "1.4rem" }}>Estamos a preparar a loja</h2>
            <p className="muted">Os primeiros produtos chegam muito em breve.</p>
          </div>
        ) : (
          <>
            {list1.length > 0 && (
              <section className="sec">
                {settings.sec1_label && <span className="eyebrow">{settings.sec1_label}</span>}
                {settings.sec1_title && <h2 className="sec-h one">{settings.sec1_title}</h2>}
                {settings.sec1_text && <p className="sec-p">{settings.sec1_text}</p>}
                <div className="shelf">{list1.map(card)}</div>
              </section>
            )}
            {list1.length > 0 && list2.length > 0 && <hr className="sec-line" />}
            {list2.length > 0 && (
              <section className="sec">
                {settings.sec2_label && <span className="eyebrow">{settings.sec2_label}</span>}
                {settings.sec2_title && <h2 className="sec-h">{settings.sec2_title}</h2>}
                {settings.sec2_text && <p className="sec-p">{settings.sec2_text}</p>}
                <div className="shelf sm">{list2.map(card)}</div>
              </section>
            )}
          </>
        )}
        <footer className="foot">
          <span>© {settings.store_name}</span>
          <span>Pagamento seguro com Stripe · Envio para Portugal: {euros(SHIPPING_CENTS)}</span>
        </footer>
      </div>

      <div className={"bar" + (count ? " show" : "")}>
        <button onClick={openCart}>
          <span>{count} {count === 1 ? "produto" : "produtos"} no carrinho</span>
          <span>Ver carrinho</span>
        </button>
      </div>

      {open && (
        <div className="shade" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <aside className="drawer" role="dialog" aria-modal="true" aria-label="Carrinho">
            <div className="hd">
              <h2>O teu carrinho</h2>
              <button className="x" aria-label="Fechar carrinho" onClick={() => setOpen(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#141014" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            {lines.length === 0 && <p className="muted" style={{ margin: 0 }}>Ainda não juntaste nenhum produto.</p>}
            {lines.map(({ key, p, v, image, stock, real, qty, price, kit }) => (
              <div className="line" key={key}>
                <div className="th">{image && <img src={image} alt="" />}</div>
                <div className="nm">{kit ? kit.name : p.name}<small>{v ? <><i className="dot" style={{ background: v.swatch }} />{v.name} · </> : null}{euros(price)}</small>
                  {kit && <small>{kitSummary(kit)}</small>}
                  {(p.made_to_order || p.quiz) && <small className="mto">Por encomenda · ~{p.lead_days ?? 10} dias</small>}
                  {boLine({ p, kit, real, qty }) && <small className="mto">Por encomenda · até {leadText(p.backorder_days ?? 21)}</small>}
                </div>
                <div className="qty">
                  <button aria-label={`Tirar um ${p.name}`} onClick={() => change(key, -1)}>−</button>
                  <span>{qty}</span>
                  <button className="plus" aria-label={`Juntar mais um ${p.name}`} disabled={qty >= stock} onClick={() => change(key, 1)}>+</button>
                </div>
              </div>
            ))}
            {error && <p className="err">{error}</p>}
            {lines.length > 0 && (
              <>
                <div className="sum">
                  <div><span>Produtos</span><span>{euros(subtotal)}</span></div>
                  <div><span>Envio</span><span>{euros(SHIPPING_CENTS)}</span></div>
                  <div className="tot"><span>Total</span><span>{euros(subtotal + SHIPPING_CENTS)}</span></div>
                </div>
                {leadDays > 0 && <p className="mtonote">O teu carrinho tem produtos <b>por encomenda</b>: pedimo-los ao fornecedor depois do pagamento, por isso a encomenda chega em até <b>{leadText(leadDays)}</b>.</p>}
                <button className="btn grad" style={{ minHeight: 54, fontSize: "1rem" }} disabled={busy} onClick={checkout}>
                  {busy ? "A abrir o pagamento…" : "Pagar com Stripe"}
                </button>
                <p className="muted" style={{ textAlign: "center", fontSize: ".85rem", margin: 0 }}>Um só pagamento para todos os produtos</p>
              </>
            )}
          </aside>
        </div>
      )}
      {quizFor && (
        <Quiz product={quizFor} onClose={() => setQuizFor(null)} onAdd={(key) => {
          setQuizFor(null);
          change(key, 1);
          setOpen(true);
          track("adicionar", { product_id: quizFor.id, product_name: resolve(key)?.label });
        }} />
      )}
    </>
  );
}
