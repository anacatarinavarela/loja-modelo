import Stripe from "stripe";

// Chave secreta da conta Stripe da loja (variável STRIPE_SECRET_KEY na Vercel).
// Criada só quando é precisa, para a publicação funcionar mesmo antes de a chave estar posta.
let client: Stripe | null = null;
export function getStripe() {
  if (!client) client = new Stripe(process.env.STRIPE_SECRET_KEY!);
  return client;
}
