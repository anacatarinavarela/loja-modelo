// Definições da loja: mudar aqui e publicar para alterar.


export const CATEGORIES = ["Skincare", "Maquilhagem", "Perfumes", "Wellness", "Corpo", "Cabelo", "Homem"] as const;

export const TAGS = ["Favorito", "Bestseller", "Novidade", "Uso diário", "Promoção", "Últimas unidades"] as const;

// Tempo que a encomenda fica com as unidades reservadas enquanto a cliente paga
export const CHECKOUT_MINUTES = 30;

export type Variant = {
  id: string;
  name: string;
  swatch: string;
  image_url: string | null;
  stock: number;
  position: number;
};

export type Product = {
  id: string;
  name: string;
  description: string;
  category: string;
  tag: string | null;
  section?: "principal" | "extras";
  option_kind?: "cor" | "versao";
  price_cents: number;
  stock: number;
  image_url: string | null;
  active: boolean;
  position: number;
  variants?: Variant[];
  made_to_order?: boolean;
  lead_days?: number;
  backorder?: boolean;
  backorder_days?: number;
  quiz?: boolean;
  kits?: KitOption[];
};

export type KitOption = {
  id: string;
  line: KitLine;
  name: string;
  description: string;
  price_cents: number;
  image_url: string | null;
  sold_out?: boolean;
};

// Questionário de rotina ------------------------------------------------------------
export type KitLine = "blemish" | "bright" | "wrinkle" | "lift" | "restore";
export const KIT_LINES: { line: KitLine; label: string; goal: string }[] = [
  { line: "blemish", label: "Blemish + Age Defy", goal: "Prevenir rugas e minimizar o acne pontual" },
  { line: "bright", label: "Bright Intense", goal: "Prevenir rugas e a sensibilidade da pele" },
  { line: "wrinkle", label: "Wrinkle Smooth", goal: "Prevenir e tratar rugas que já existem" },
  { line: "lift", label: "Lift + Firm", goal: "Prevenir rugas e tratar rugas e perda de firmeza" },
  { line: "restore", label: "Restore", goal: "Pele na menopausa" },
];
export const SKIN = ["Oleosa", "Mista", "Seca", "Normal"] as const;
export const TEXTURE = { light: "Ligeiro", rich: "Rico" } as const;
export type Texture = keyof typeof TEXTURE;

export type KitAnswers = { skin: string; meno: boolean; line: KitLine; day: Texture; night: Texture };

// As respostas viajam dentro da chave do carrinho: produto|linha|dia|noite|pele|menopausa
export function kitKey(pid: string, a: KitAnswers) {
  return [pid, a.line, a.day, a.night, a.skin, a.meno ? "1" : "0"].join("|");
}
export function parseKitKey(key: string): (KitAnswers & { pid: string }) | null {
  const [pid, line, day, night, skin, meno] = key.split("|");
  if (!pid || !KIT_LINES.some((l) => l.line === line) || !(day in TEXTURE) || !(night in TEXTURE) || !(SKIN as readonly string[]).includes(skin)) return null;
  return { pid, line: line as KitLine, day: day as Texture, night: night as Texture, skin, meno: meno === "1" };
}
// "21" dias → "3 semanas"; "10" → "10 dias"
export function leadText(days: number) {
  return days >= 14 && days % 7 === 0 ? `${days / 7} semanas` : `${days} dias`;
}

export function kitSummary(a: KitAnswers) {
  // A rotina Restore tem cremes próprios: não há escolha de textura
  if (a.line === "restore") return `Pele ${a.skin.toLowerCase()} · Menopausa: ${a.meno ? "sim" : "não"}`;
  return `Pele ${a.skin.toLowerCase()} · Menopausa: ${a.meno ? "sim" : "não"} · Creme de dia ${a.day === "rich" ? "rico" : "ligeiro"} · Creme de noite ${a.night === "rich" ? "rico" : "ligeiro"}`;
}

export function euros(cents: number) {
  return (cents / 100).toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || "http://localhost:3000").replace(/\/$/, "");
}
