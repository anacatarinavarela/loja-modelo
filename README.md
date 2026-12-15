# Loja · Catarina & Cris

Loja online com carrinho, pagamento na Stripe e painel de administradora.

- Loja: `/` · Painel: `/painel` (entra com o email em `ADMIN_EMAILS`)
- Portes, categorias e etiquetas: `lib/shop.ts`
- Base de dados: correr `supabase/001_loja.sql` no SQL Editor da Supabase

## Variáveis na Vercel
| Nome | O que é |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL da Supabase |
| `SUPABASE_ANON_KEY` | chave anon (passa ao browser pelo next.config.ts) |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service_role / secret |
| `STRIPE_SECRET_KEY` | chave secreta da conta Stripe da loja |
| `STRIPE_WEBHOOK_SECRET` | segredo do webhook (whsec_…) |
| `ADMIN_EMAILS` | emails com acesso ao painel |
| `NEXT_PUBLIC_SITE_URL` | https://loja.catarinavarela.com |

## Webhook da Stripe
Endereço: `https://loja.catarinavarela.com/api/stripe/webhook`
Eventos: `checkout.session.completed`, `checkout.session.expired`,
`checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`
