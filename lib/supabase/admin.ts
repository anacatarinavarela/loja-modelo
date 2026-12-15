import { createClient } from "@supabase/supabase-js";

// Cliente com a chave de serviço — só para o servidor (webhook da Stripe). Nunca usar no browser.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
