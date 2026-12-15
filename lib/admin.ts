import { createClient } from "@/lib/supabase/server";

// Emails que podem entrar no painel (variável ADMIN_EMAILS na Vercel, separados por vírgulas)
export function adminEmails() {
  return (process.env.ADMIN_EMAILS || "")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export async function currentAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email || !adminEmails().includes(user.email.toLowerCase())) return null;
  return user;
}

// Para as ações do painel: falha se quem chama não for administradora
export async function requireAdmin() {
  const user = await currentAdmin();
  if (!user) throw new Error("Sem permissão");
  return user;
}
