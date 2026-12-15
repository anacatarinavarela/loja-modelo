"use client";

import { useOptimistic, useTransition } from "react";
import { changeStock, toggleActive } from "./actions";

export default function StockButtons({ id, stock, active, hideStock }: { id: string; stock: number; active: boolean; hideStock?: boolean }) {
  const [pending, start] = useTransition();
  const [shown, add] = useOptimistic(stock, (s: number, d: number) => Math.max(0, s + d));
  const bump = (d: number) => start(async () => { add(d); await changeStock(id, d); });
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      {!hideStock && <div className="stock" aria-label="Unidades disponíveis">
        <button aria-label="Menos uma unidade" disabled={pending || shown <= 0} onClick={() => bump(-1)}>−</button>
        <b>{shown}</b>
        <button aria-label="Mais uma unidade" disabled={pending} onClick={() => bump(1)}>+</button>
      </div>}
      <button className="btn small" style={{ background: active ? "#EEE6DC" : "var(--p)", color: active ? "var(--p)" : "#fff" }}
        disabled={pending} onClick={() => start(() => toggleActive(id, !active))}>
        {active ? "Esconder" : "Mostrar"}
      </button>
    </div>
  );
}
