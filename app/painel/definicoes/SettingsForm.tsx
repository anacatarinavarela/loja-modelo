"use client";

import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/browser";
import type { Settings } from "@/lib/settings";
import { imageUploadUrl, saveSettings } from "../actions";

async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return await new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("foto"))), "image/jpeg", 0.85));
}

type Pal = { id: string; name: string; b: string; r: string; l: string; c: string };

export default function SettingsForm({ settings, palettes }: { settings: Settings; palettes: Pal[] }) {
  const [f, setF] = useState({ ...settings, shipping: (settings.shipping_cents / 100).toFixed(2).replace(".", ",") });
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const set = (k: string, v: string | null) => { setMsg({}); setF((o) => ({ ...o, [k]: v })); };

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const blob = await shrink(file).catch(() => file);
      const up = await imageUploadUrl("jpg");
      if (up.error || !up.path || !up.token) throw new Error(up.error);
      const { error } = await createClient().storage.from("produtos").uploadToSignedUrl(up.path, up.token, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      set("photo_url", up.publicUrl!);
    } catch {
      setMsg({ err: "Não foi possível carregar a fotografia." });
    }
    setBusy(false);
    e.target.value = "";
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await saveSettings({ store_name: f.store_name, badge: f.badge, title: f.title, text: f.text, seal: f.seal, photo_url: f.photo_url, shipping: f.shipping, palette: f.palette });
      setMsg(r.error ? { err: r.error } : { ok: "Guardado. A loja já mostra as alterações." });
    });
  }

  return (
    <form className="box" onSubmit={onSubmit} style={{ display: "grid", gap: 14, maxWidth: 720 }}>
      <label>Nome da loja
        <input required value={f.store_name} onChange={(e) => set("store_name", e.target.value)} placeholder="Ex.: Beleza by Joana" />
      </label>
      <label>Frase pequena por cima do título
        <input value={f.badge} onChange={(e) => set("badge", e.target.value)} placeholder="Ex.: Os meus produtos preferidos" />
      </label>
      <label>Título da página
        <input required value={f.title} onChange={(e) => set("title", e.target.value)} />
      </label>
      <label>Texto de apresentação
        <textarea value={f.text} onChange={(e) => set("text", e.target.value)} />
      </label>
      <div className="colorsbox">
        <b>Fotografia do topo</b>
        <div className="imgpick">
          <label className="th" style={{ width: 96, height: 120, cursor: "pointer" }}>
            {f.photo_url ? <img src={f.photo_url} alt="" /> : <span>{busy ? "…" : "+ foto"}</span>}
            <input type="file" accept="image/*" style={{ display: "none" }} disabled={busy} onChange={onPhoto} />
          </label>
          <div style={{ display: "grid", gap: 8, flex: 1 }}>
            <span className="hint">Uma fotografia tua, ao alto. Sem fotografia, o topo mostra só o texto.</span>
            {f.photo_url && <button type="button" className="btn line small" style={{ justifySelf: "start" }} onClick={() => set("photo_url", null)}>Tirar a fotografia</button>}
            <label>Selo na fotografia
              <input value={f.seal} onChange={(e) => set("seal", e.target.value)} placeholder="Ex.: Testado e aprovado por mim" />
            </label>
          </div>
        </div>
      </div>
      <label>Envio por encomenda (€)
        <input inputMode="decimal" value={f.shipping} onChange={(e) => set("shipping", e.target.value)} style={{ maxWidth: 160 }} />
        <span className="hint">Escreve 0 se o envio for grátis.</span>
      </label>
      <div className="colorsbox">
        <b>Cores da loja</b>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 10 }}>
          {palettes.map((p) => (
            <button key={p.id} type="button" aria-pressed={f.palette === p.id} onClick={() => set("palette", p.id)}
              style={{ font: "inherit", textAlign: "left", background: p.c, border: f.palette === p.id ? `3px solid ${p.b}` : "1px solid var(--line)", borderRadius: 16, padding: 10, minHeight: 44, cursor: "pointer", display: "grid", gap: 8 }}>
              <span style={{ height: 34, borderRadius: 10, background: `linear-gradient(120deg, ${p.b} 0%, ${p.r} 55%, ${p.l} 100%)` }} />
              <span style={{ fontWeight: 600, color: p.b }}>{p.name}</span>
            </button>
          ))}
        </div>
      </div>
      {msg.err && <p className="err" role="alert">{msg.err}</p>}
      {msg.ok && <p className="okmsg" role="status">{msg.ok}</p>}
      <button className="btn grad" disabled={pending || busy}>{pending ? "A guardar…" : "Guardar"}</button>
    </form>
  );
}
