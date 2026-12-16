"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { CATEGORIES, KIT_LINES, TAGS, type Product } from "@/lib/shop";
import { deleteProduct, imageUploadUrl, saveProduct } from "../../actions";

// Reduz a fotografia do telemóvel para 1200 px antes de a enviar (fica leve e rápida na loja)
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const max = 1200;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return await new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("foto"))), "image/jpeg", 0.85));
}

type Color = { id?: string; name: string; swatch: string; image_url: string | null; stock: number | string };

async function uploadPhoto(file: File): Promise<string> {
  const blob = await shrink(file).catch(() => file);
  const up = await imageUploadUrl("jpg");
  if (up.error || !up.path || !up.token) throw new Error(up.error);
  const { error } = await createClient().storage.from("produtos").uploadToSignedUrl(up.path, up.token, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  return up.publicUrl!;
}

export default function ProductForm({ product, secs }: { product: Product | null; secs: [string, string] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const blank = {
    name: "", description: "", category: CATEGORIES[0] as string, tag: "", section: "principal", option_kind: "cor", price: "", stock: 1,
    image_url: "", active: true, position: 0, made_to_order: false, lead_days: 10, quiz: false, backorder: true, backorder_days: 21,
  };
  const [colors, setColors] = useState<Color[]>((product?.variants ?? []).map((v) => ({ id: v.id, name: v.name, swatch: v.swatch, image_url: v.image_url, stock: v.stock })));
  const [colorBusy, setColorBusy] = useState<number | null>(null);
  const setColor = (i: number, k: keyof Color, v: string | number | null) => { setSaved(null); setColors((o) => o.map((c, j) => (j === i ? { ...c, [k]: v } : c))); };
  const totalColors = colors.reduce((a, c) => a + (Math.max(0, Number(c.stock) || 0)), 0);
  async function onColorImage(i: number, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setColorBusy(i);
    setError(null);
    try { setColor(i, "image_url", await uploadPhoto(file)); } catch { setError("Não foi possível carregar a fotografia da cor. Tenta outra vez."); }
    setColorBusy(null);
    e.target.value = "";
  }
  const [f, setF] = useState({
    name: product?.name ?? "",
    description: product?.description ?? "",
    category: product?.category ?? CATEGORIES[0],
    tag: product?.tag ?? "",
    section: (product?.section ?? "principal") as string,
    option_kind: (product?.option_kind ?? "cor") as string,
    price: product ? (product.price_cents / 100).toFixed(2).replace(".", ",") : "",
    stock: product?.stock ?? 1,
    image_url: product?.image_url ?? "",
    active: product?.active ?? true,
    position: product?.position ?? 0,
    made_to_order: product?.made_to_order ?? false,
    lead_days: product?.lead_days ?? 10,
    backorder: product?.backorder ?? true,
    backorder_days: product?.backorder_days ?? 21,
    quiz: product?.quiz ?? false,
  });
  type KitForm = { line: string; name: string; description: string; price: string; image_url: string | null };
  const [kits, setKits] = useState<KitForm[]>(KIT_LINES.map((l) => {
    const k = product?.kits?.find((x) => x.line === l.line);
    return { line: l.line, name: k?.name ?? "", description: k?.description ?? "", price: k ? (k.price_cents / 100).toFixed(2).replace(".", ",") : "", image_url: k?.image_url ?? null };
  }));
  const [kitBusy, setKitBusy] = useState<string | null>(null);
  const setKit = (line: string, k: keyof KitForm, v: string | null) => { setSaved(null); setKits((o) => o.map((x) => (x.line === line ? { ...x, [k]: v } : x))); };
  async function onKitImage(line: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setKitBusy(line);
    try { setKit(line, "image_url", await uploadPhoto(file)); } catch { setError("Não foi possível carregar a fotografia do kit."); }
    setKitBusy(null);
    e.target.value = "";
  }
  const ver = f.option_kind === "versao";
  const set = (k: keyof typeof f, v: string | number | boolean) => { setSaved(null); setF((o) => ({ ...o, [k]: v })); };

  async function onImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      set("image_url", await uploadPhoto(file));
    } catch {
      setError("Não foi possível carregar a fotografia. Tenta outra vez.");
    }
    setUploading(false);
    e.target.value = "";
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "novo";
    setError(null);
    start(async () => {
      if (colors.some((c) => !c.name.trim())) return setError("Dá um nome a cada cor (ou tira a cor que não usas).");
      const res = await saveProduct({
        ...f, id: product?.id, tag: f.tag || null, stock: Number(f.stock), position: Number(f.position),
        variants: f.quiz ? [] : colors.map((c) => ({ ...c, stock: Number(c.stock) || 0 })),
        lead_days: Number(f.lead_days), backorder_days: Number(f.backorder_days), kits,
      });
      if (res.error) return setError(res.error);
      if (next) {
        // Guardado: o formulário fica vazio para o produto seguinte (mantém a categoria escolhida)
        setF({ ...blank, category: f.category });
        setColors([]);
        setKits(KIT_LINES.map((l) => ({ line: l.line, name: "", description: "", price: "", image_url: null })));
        setSaved(`"${f.name.trim()}" guardado. Já podes criar o próximo produto.`);
        window.scrollTo({ top: 0, behavior: "smooth" });
        if (product) router.push("/painel/produto/novo");
        return;
      }
      setSaved("Guardado");
      if (!product) router.replace(`/painel/produto/${res.id}`);
      router.refresh();
    });
  }

  return (
    <form className="f" onSubmit={onSubmit}>
      <div className="imgpick">
        <div className="th">{f.image_url ? <img src={f.image_url} alt="" /> : "Sem fotografia"}</div>
        <div style={{ display: "grid", gap: 8 }}>
          <label className="btn line small" style={{ cursor: "pointer" }}>
            {uploading ? "A carregar…" : f.image_url ? "Trocar fotografia" : "Escolher fotografia"}
            <input type="file" accept="image/*" onChange={onImage} disabled={uploading} style={{ display: "none" }} />
          </label>
          {f.image_url && <button type="button" className="btn small" style={{ background: "#EEE6DC", color: "var(--p)" }} onClick={() => set("image_url", "")}>Tirar fotografia</button>}
          <span className="hint">Fica melhor uma fotografia quadrada.</span>
        </div>
      </div>
      <label>Nome do produto
        <input required value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex.: Sérum iluminador" />
      </label>
      <label>Descrição curta <span className="hint">Aparece no cartão do produto (opcional)</span>
        <textarea value={f.description} maxLength={400} onChange={(e) => set("description", e.target.value)} placeholder="Porque é que gostam dele, para quem é…" />
      </label>
      <div className="two">
        <label>Categoria
          <select value={f.category} onChange={(e) => set("category", e.target.value)}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Etiqueta
          <select value={f.tag} onChange={(e) => set("tag", e.target.value)}>
            <option value="">Sem etiqueta</option>
            {TAGS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <label>Em que secção da loja aparece?
        <select value={f.section} onChange={(e) => set("section", e.target.value)}>
          <option value="principal">Secção principal{secs[0] ? ` · ${secs[0]}` : ""}</option>
          <option value="extras">Secção adicional{secs[1] ? ` · ${secs[1]}` : ""}</option>
        </select>
        <span className="hint">A secção principal aparece primeiro na loja; a adicional aparece por baixo. Os nomes mudam-se em «A minha loja».</span>
      </label>
      <div className="colorsbox">
        <b>Entrega</b>
        <label className="check">
          <input type="checkbox" checked={f.made_to_order || f.quiz} disabled={f.quiz} onChange={(e) => set("made_to_order", e.target.checked)} /> Produto por encomenda (sem stock: encomendas ao fornecedor depois da compra)
        </label>
        {(f.made_to_order || f.quiz) && (
          <label>Prazo de entrega (dias, aproximado)
            <input type="number" min={1} max={90} inputMode="numeric" value={f.lead_days} onChange={(e) => set("lead_days", e.target.value)} style={{ maxWidth: 160 }} />
            <span className="hint">Aparece na loja, no carrinho, no pagamento e na página de obrigada.</span>
          </label>
        )}
        {!f.made_to_order && !f.quiz && (<>
          <label className="check">
            <input type="checkbox" checked={f.backorder} onChange={(e) => set("backorder", e.target.checked)} /> Quando esgotar, aceitar encomendas (peço à Oriflame depois da compra)
          </label>
          {f.backorder && (
            <label>Prazo quando é por encomenda (dias)
              <input type="number" min={1} max={90} inputMode="numeric" value={f.backorder_days} onChange={(e) => set("backorder_days", e.target.value)} style={{ maxWidth: 160 }} />
              <span className="hint">21 dias aparece na loja como “até 3 semanas”. Desmarca se o produto estiver mesmo esgotado na Oriflame.</span>
            </label>
          )}
        </>)}
        <label className="check">
          <input type="checkbox" checked={f.quiz} onChange={(e) => set("quiz", e.target.checked)} /> Kit com questionário NovAge (a cliente responde e a loja recomenda o kit)
        </label>
      </div>
      {f.quiz && (
        <div className="colorsbox">
          <b>Kits do questionário</b>
          <span className="hint">Um kit por resultado. Quem está na menopausa recebe sempre o kit Restore. A textura dos cremes (de dia e de noite) que a cliente escolher aparece na rotina e na encomenda.</span>
          {KIT_LINES.map((l) => {
            const k = kits.find((x) => x.line === l.line)!;
            return (
              <div key={l.line} className="box" style={{ display: "grid", gap: 10, boxShadow: "none", border: "1.5px solid var(--line)" }}>
                <b>{l.label} <span className="hint">· {l.goal}</span></b>
                <div className="imgpick">
                  <label className="th" style={{ width: 72, height: 72, cursor: "pointer" }}>
                    {k.image_url ? <img src={k.image_url} alt="" /> : <span>{kitBusy === l.line ? "…" : "+ foto"}</span>}
                    <input type="file" accept="image/*" style={{ display: "none" }} disabled={kitBusy !== null} onChange={(e) => onKitImage(l.line, e)} />
                  </label>
                  <div style={{ display: "grid", gap: 8, flex: 1 }}>
                    <input aria-label={`Nome do kit ${l.label}`} placeholder={`Nome (ex.: Kit NovAge+ ${l.label})`} value={k.name} onChange={(e) => setKit(l.line, "name", e.target.value)} />
                    <input aria-label={`Preço do kit ${l.label}`} inputMode="decimal" placeholder="Preço (€)" value={k.price} onChange={(e) => setKit(l.line, "price", e.target.value)} style={{ maxWidth: 160 }} />
                  </div>
                </div>
                <textarea aria-label={`O que inclui o kit ${l.label}`} placeholder={"O que inclui (um produto por linha), ex.:\nGel de limpeza Refresh\nSérum ...\nCreme de olhos ..."} value={k.description} onChange={(e) => setKit(l.line, "description", e.target.value)} />
              </div>
            );
          })}
        </div>
      )}
      <div className="two">
        {!f.quiz && <label>Preço (€)
          <input required inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} placeholder="12,90" />
        </label>}
        {f.quiz || f.made_to_order ? null : colors.length === 0 ? (
          <label>Unidades disponíveis
            <input required type="number" min={0} inputMode="numeric" value={f.stock} onChange={(e) => set("stock", e.target.value)} />
          </label>
        ) : (
          <label>Unidades disponíveis
            <span className="hint" style={{ minHeight: 48, display: "flex", alignItems: "center" }}>{totalColors} no total, contadas por {ver ? "versão" : "cor"} (em baixo)</span>
          </label>
        )}
      </div>
      {!f.quiz && <div className="colorsbox">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <b>{ver ? "Versões" : "Cores"}</b>
          <span className="hint">{ver ? "Ex.: Mulher e Homem. A cliente escolhe a versão; cada uma tem a sua foto e as suas unidades." : "Só se o produto tiver várias cores. Cada cor tem as suas unidades."}</span>
        </div>
        <div className="seg" role="radiogroup" aria-label="Tipo de opções">
          <button type="button" role="radio" aria-checked={!ver} className={!ver ? "on" : ""} onClick={() => set("option_kind", "cor")}>Cores (bolinhas)</button>
          <button type="button" role="radio" aria-checked={ver} className={ver ? "on" : ""} onClick={() => set("option_kind", "versao")}>Versões com nome (ex.: Mulher / Homem)</button>
        </div>
        {colors.map((c, i) => (
          <div className="crow" key={c.id ?? `n${i}`}>
            <label className="th" style={{ cursor: "pointer" }} title="Foto desta cor">
              {c.image_url ? <img src={c.image_url} alt="" /> : <span>{colorBusy === i ? "…" : "+ foto"}</span>}
              <input type="file" accept="image/*" style={{ display: "none" }} disabled={colorBusy !== null} onChange={(e) => onColorImage(i, e)} />
            </label>
            {ver ? <span className="pickc" aria-hidden="true" /> : <input type="color" aria-label="Cor da bolinha" value={c.swatch} onChange={(e) => setColor(i, "swatch", e.target.value)} className="pickc" />}
            <input aria-label={ver ? "Nome da versão" : "Nome da cor"} placeholder={ver ? "Nome da versão (ex.: Mulher)" : "Nome da cor (ex.: Rosa nude)"} value={c.name} onChange={(e) => setColor(i, "name", e.target.value)} />
            <input aria-label="Unidades desta cor" type="number" min={0} inputMode="numeric" value={c.stock} onChange={(e) => setColor(i, "stock", e.target.value)} className="units" />
            <button type="button" className="x" aria-label={`Tirar a cor ${c.name}`} onClick={() => { setSaved(null); setColors((o) => o.filter((_, j) => j !== i)); }}>×</button>
          </div>
        ))}
        <button type="button" className="btn line small" style={{ justifySelf: "start" }} onClick={() => { setSaved(null); setColors((o) => [...o, { name: "", swatch: "#C0562B", image_url: null, stock: 1 }]); }}>{ver ? "+ Adicionar versão" : "+ Adicionar cor"}</button>
      </div>}
      <label>Ordem na loja <span className="hint">Os números mais baixos aparecem primeiro</span>
        <input type="number" inputMode="numeric" value={f.position} onChange={(e) => set("position", e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> Mostrar na loja
      </label>
      {error && <p className="err">{error}</p>}
      {saved && <p className="pill ok" style={{ justifySelf: "start", padding: "6px 14px" }}>{saved}</p>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn grad" value="guardar" disabled={pending || uploading}>{pending ? "A guardar…" : "Guardar"}</button>
          <button className="btn" value="novo" disabled={pending || uploading}>Guardar e criar novo produto</button>
        </div>
        {product && (
          <button type="button" className="btn line" disabled={pending}
            onClick={() => { if (confirm("Apagar este produto de vez? Se só o quiseres tirar da loja, desmarca \"Mostrar na loja\".")) start(() => deleteProduct(product.id)); }}>
            Apagar produto
          </button>
        )}
      </div>
    </form>
  );
}
