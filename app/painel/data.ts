import { createAdminClient } from "@/lib/supabase/admin";

export async function countToShip() {
  const { count } = await createAdminClient().from("orders").select("id", { count: "exact", head: true }).eq("status", "paid");
  return count ?? 0;
}
