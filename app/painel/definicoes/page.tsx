import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin";
import { getSettings, PALETTES } from "@/lib/settings";
import Shell from "../Shell";
import { countToShip } from "../data";
import SettingsForm from "./SettingsForm";

export const dynamic = "force-dynamic";

export default async function Definicoes() {
  if (!(await currentAdmin())) redirect("/painel/entrar?motivo=sem-acesso");
  const [s, toShip] = await Promise.all([getSettings(), countToShip()]);
  const palettes = Object.entries(PALETTES).map(([id, p]) => ({ id, ...p }));
  return (
    <Shell tab="definicoes" toShip={toShip} title="A minha loja">
      <SettingsForm settings={s} palettes={palettes} />
    </Shell>
  );
}
