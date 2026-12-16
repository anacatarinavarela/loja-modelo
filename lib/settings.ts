import { createAdminClient } from "@/lib/supabase/admin";

// As definições da loja (nome, textos, fotografia, envio e cores), editadas no painel
export type Settings = {
  store_name: string;
  badge: string;
  title: string;
  text: string;
  photo_url: string | null;
  seal: string;
  shipping_cents: number;
  palette: string;
  sec1_label: string;
  sec1_title: string;
  sec1_text: string;
  sec2_label: string;
  sec2_title: string;
  sec2_text: string;
};

export const DEFAULTS: Settings = {
  store_name: "A minha loja",
  badge: "Os meus produtos preferidos",
  title: "Os produtos que eu recomendo de verdade.",
  text: "Skincare, maquilhagem, perfumes e bem-estar que uso e recomendo. Junta tudo no carrinho e paga de uma só vez.",
  photo_url: null,
  seal: "Testado e aprovado por mim",
  shipping_cents: 350,
  palette: "terracota",
  sec1_label: "Os meus essenciais",
  sec1_title: "O meu kit de todos os dias",
  sec1_text: "Os produtos que uso todos os dias e que recomendo a toda a gente.",
  sec2_label: "Extras que adoro",
  sec2_title: "Outros favoritos",
  sec2_text: "Vão aparecendo e vão mudando: os achados de que gosto.",
};

// Cada conjunto de cores: escuro, principal, claro, fundo e linhas
export const PALETTES: Record<string, { name: string; b: string; r: string; l: string; c: string; line: string }> = {
  terracota: { name: "Terracota", b: "#7A2E14", r: "#C0562B", l: "#E8A23A", c: "#FBF5EC", line: "#EADCCB" },
  chiclete: { name: "Chiclete", b: "#8A0049", r: "#D6006F", l: "#FF8CC6", c: "#FFF0F6", line: "#FFD1E5" },
  lavanda: { name: "Lavanda", b: "#3B1F8F", r: "#6B42E0", l: "#B19BFF", c: "#F6F3FF", line: "#DAD0FF" },
  menta: { name: "Menta", b: "#08513A", r: "#0E7F57", l: "#7FD3B0", c: "#F2FBF7", line: "#C3EBD8" },
  oceano: { name: "Oceano", b: "#0A3D4F", r: "#0E6E8C", l: "#5FB0CC", c: "#F1F7FA", line: "#D2E3EA" },
  ameixa: { name: "Ameixa", b: "#4A1A37", r: "#7A2E5C", l: "#B66A97", c: "#F8F2F6", line: "#E7D4E0" },
  grafite: { name: "Grafite", b: "#18181B", r: "#3F3F46", l: "#A1A1AA", c: "#F4F4F5", line: "#E4E4E7" },
};

export function themeCss(palette: string) {
  const p = PALETTES[palette] ?? PALETTES.terracota;
  return `:root{--b:${p.b};--r:${p.r};--l:${p.l};--c:${p.c};--line:${p.line};--g:linear-gradient(120deg, ${p.b} 0%, ${p.r} 55%, ${p.l} 100%)}`;
}

export async function getSettings(): Promise<Settings> {
  try {
    const { data } = await createAdminClient().from("store_settings").select("*").eq("id", 1).maybeSingle();
    return { ...DEFAULTS, ...Object.fromEntries(Object.entries(data ?? {}).filter(([, v]) => v !== null && v !== undefined)) } as Settings;
  } catch {
    return DEFAULTS;
  }
}
