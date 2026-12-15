"use client";

import { useState } from "react";
import { KIT_LINES, SKIN, TEXTURE, euros, kitKey, type KitLine, type Product, type Texture } from "@/lib/shop";

type Step = "skin" | "meno" | "goal" | "day" | "night" | "result";

// Questionário do kit personalizado: uma pergunta por ecrã e, no fim, a rotina recomendada
export default function Quiz({ product, onClose, onAdd }: { product: Product; onClose: () => void; onAdd: (key: string) => void }) {
  const [step, setStep] = useState<Step>("skin");
  const [skin, setSkin] = useState<string>("");
  const [meno, setMeno] = useState<boolean | null>(null);
  const [goal, setGoal] = useState<KitLine | null>(null);
  const [day, setDay] = useState<Texture | null>(null);
  const [night, setNight] = useState<Texture | null>(null);

  const line: KitLine | null = meno ? "restore" : goal;
  const kit = line ? product.kits?.find((k) => k.line === line) : null;
  const flow: Step[] = meno ? ["skin", "meno", "result"] : ["skin", "meno", "goal", "day", "night", "result"];
  const idx = flow.indexOf(step);
  const total = flow.length - 1;
  const back = () => (idx > 0 ? setStep(flow[idx - 1]) : onClose());

  const goals = KIT_LINES.filter((l) => l.line !== "restore");

  function Options<T extends string>({ items, value, onPick, to }: { items: { v: T; label: string; sub?: string }[]; value: T | null; onPick: (v: T) => void; to: (v: T) => Step }) {
    return (
      <div className="qopts">
        {items.map((o) => (
          <button key={o.v} className={value === o.v ? "on" : ""} onClick={() => { onPick(o.v); setTimeout(() => setStep(to(o.v)), 180); }}>
            <b>{o.label}</b>{o.sub && <span>{o.sub}</span>}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="shade" style={{ justifyContent: "center", alignItems: "center", padding: 16 }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="quiz" role="dialog" aria-modal="true" aria-label={`Questionário ${product.name}`}>
        <div className="qhd">
          <button className="x" aria-label={idx > 0 ? "Voltar" : "Fechar"} onClick={back}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#141014" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{idx > 0 ? <path d="M15 6l-6 6 6 6" /> : <path d="M6 6l12 12M18 6L6 18" />}</svg>
          </button>
          {step !== "result" && <div className="qbar"><i style={{ width: `${(idx / total) * 100}%` }} /></div>}
          {step !== "result" && <span className="muted" style={{ fontSize: ".85rem" }}>{idx + 1}/{total}</span>}
        </div>

        {step === "skin" && (<>
          <span className="cat">{product.name}</span>
          <h2>Como é a tua pele?</h2>
          <Options items={SKIN.map((s) => ({ v: s, label: s }))} value={skin || null} onPick={setSkin} to={() => "meno"} />
        </>)}

        {step === "meno" && (<>
          <h2>Estás na fase da menopausa?</h2>
          <Options items={[{ v: "sim", label: "Sim" }, { v: "nao", label: "Não" }]} value={meno === null ? null : meno ? "sim" : "nao"} onPick={(v) => setMeno(v === "sim")} to={(v) => (v === "sim" ? "result" : "goal")} />
        </>)}

        {step === "goal" && (<>
          <h2>Qual é o teu principal objetivo?</h2>
          <Options items={goals.map((g) => ({ v: g.line, label: g.goal }))} value={goal} onPick={setGoal} to={() => "day"} />
        </>)}

        {step === "day" && (<>
          <h2>De manhã, que creme preferes?</h2>
          <Options items={(Object.keys(TEXTURE) as Texture[]).map((t) => ({ v: t, label: TEXTURE[t], sub: t === "rich" ? "Mais nutritivo e confortável" : "Fresco e de absorção rápida" }))} value={day} onPick={setDay} to={() => "night"} />
        </>)}

        {step === "night" && (<>
          <h2>E à noite?</h2>
          <Options items={(Object.keys(TEXTURE) as Texture[]).map((t) => ({ v: t, label: TEXTURE[t], sub: t === "rich" ? "Mais nutritivo e confortável" : "Fresco e de absorção rápida" }))} value={night} onPick={setNight} to={() => "result"} />
        </>)}

        {step === "result" && (
          kit && line && skin && (line === "restore" || (day && night)) ? (
            <div style={{ display: "grid", gap: 12 }}>
              <span className="cat">A tua rotina ideal</span>
              <h2>{kit.name}</h2>
              {kit.image_url && <img src={kit.image_url} alt="" style={{ width: "100%", maxHeight: 240, objectFit: "contain", background: "#fafafa", borderRadius: 18 }} />}
              {kit.description && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{kit.description}</p>}
              {line !== "restore" && day && night && (
                <ul className="qlist">
                  <li>Creme de dia: <b>{TEXTURE[day]}</b></li>
                  <li>Creme de noite: <b>{TEXTURE[night]}</b></li>
                </ul>
              )}
              {kit.sold_out ? <p className="mtonote" style={{ margin: 0 }}>Esta rotina está <b>esgotada</b> de momento. Volta em breve!</p> : <p className="mtonote" style={{ margin: 0 }}>Este kit é preparado para ti: encomendamos ao fornecedor depois do pagamento e chega a tua casa em cerca de <b>{product.lead_days ?? 10} dias</b>.</p>}
              {kit.sold_out ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <b style={{ fontSize: "1.4rem" }}>{euros(kit.price_cents)}</b>
                  <button className="btn" disabled>Esgotado</button>
                </div>
              ) : (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <b style={{ fontSize: "1.4rem" }}>{euros(kit.price_cents)}</b>
                <button className="btn grad" onClick={() => onAdd(kitKey(product.id, { skin, meno: !!meno, line, day: day ?? "light", night: night ?? "light" }))}>Juntar ao carrinho</button>
              </div>
              )}
            </div>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              <h2>Ainda não temos este kit disponível</h2>
              <p className="muted" style={{ margin: 0 }}>Fala connosco e ajudamos-te a escolher a rotina certa.</p>
              <button className="btn" onClick={onClose}>Fechar</button>
            </div>
          )
        )}
      </div>
    </div>
  );
}
