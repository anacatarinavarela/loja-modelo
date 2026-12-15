import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Uma leitura pequena por dia mantém o projeto gratuito da Supabase ativo
export const dynamic = "force-dynamic";

export async function GET() {
  const { count, error } = await createAdminClient().from("products").select("id", { count: "exact", head: true });
  return NextResponse.json({ ok: !error, produtos: count ?? 0 });
}
