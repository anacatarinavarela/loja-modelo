// Corre uma vez por dia no Netlify e visita a loja, para a base de dados gratuita não ser pausada por falta de atividade
export default async () => {
  const site = process.env.URL;
  if (site) await fetch(`${site}/api/ping`).catch(() => null);
  return new Response("ok");
};

export const config = { schedule: "@daily" };
