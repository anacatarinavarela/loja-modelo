// Envia uma métrica para a loja sem atrasar a página
export function track(kind: "visita" | "categoria" | "adicionar" | "carrinho" | "pagamento", data: Record<string, string | undefined> = {}) {
  try {
    const body = JSON.stringify({ kind, ...data });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
    else fetch("/api/track", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } });
  } catch {}
}
