import { leadText } from "@/lib/shop";
import { getStripe } from "@/lib/stripe";
import ClearCart from "./ClearCart";

export const dynamic = "force-dynamic";

export default async function Obrigada({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams;
  let name: string | null = null;
  let waiting = false;
  let lead = 0;
  if (session_id?.startsWith("cs_")) {
    try {
      const s = await getStripe().checkout.sessions.retrieve(session_id);
      name = (s.customer_details?.name || "").split(" ")[0] || null;
      waiting = s.payment_status === "unpaid";
      lead = Number(s.metadata?.por_encomenda || 0);
    } catch {}
  }
  return (
    <main className="center">
      <ClearCart />
      <div className="card">
        <span className="cat">Encomenda recebida</span>
        <h1>Obrigada{name ? `, ${name}` : ""}!</h1>
        {waiting ? (
          <p>Assim que o pagamento for confirmado, preparamos a tua encomenda. Vais receber os dados de pagamento no teu email.</p>
        ) : (
          <p>O pagamento foi confirmado. Vamos preparar a tua encomenda com todo o carinho e enviá-la para a morada que indicaste.</p>
        )}
        {lead > 0 && <p className="mtonote">A tua encomenda inclui produtos <b>por encomenda</b>: vamos pedi-los ao fornecedor e chegam a tua casa em até <b>{leadText(lead)}</b>.</p>}
        <p className="muted">Recebes o recibo da Stripe no teu email.</p>
        <a className="btn" href="/" style={{ marginTop: 8 }}>Voltar à loja</a>
      </div>
    </main>
  );
}
