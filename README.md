# Loja online com carrinho e pagamentos (modelo)

Uma loja com carrinho, pagamentos pela Stripe e painel de administradora, para correr de graça no Netlify e na Supabase.

## O que a loja tem
- Montra com categorias, carrinho e pagamento de todos os produtos de uma vez (Stripe).
- Painel em `/painel`: produtos com fotografia, preço, cores, stock ou «por encomenda» com prazo, encomendas e métricas.
- Separador «A minha loja» no painel: nome, textos, fotografia do topo, valor do envio e cores.
- Uma visita automática por dia, para a base de dados gratuita não ser pausada.

## O que é preciso (tudo gratuito)
GitHub · Supabase · Stripe · Netlify. A Stripe cobra uma comissão por cada pagamento.

## Instalação, em resumo
1. **GitHub**: no topo desta página carrega em «Fork» → «Create fork». Fica uma cópia na tua conta.
2. **Supabase**: novo projeto → SQL Editor → cola o ficheiro `supabase/setup.sql` inteiro → Run. Em Authentication → Users → Add user, cria a tua conta (email e palavra-passe, com «Auto Confirm User»).
3. **Stripe**: cria a conta e ativa os pagamentos. Em Developers → API keys fica a «Secret key».
4. **Netlify**: Add new site → Import an existing project → GitHub → escolhe a tua cópia, junta as variáveis abaixo e publica.
5. **Stripe → Webhooks**: endpoint `https://O-TEU-SITE.netlify.app/api/stripe/webhook` com os eventos `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` e `checkout.session.expired`. Copia o «Signing secret» para o Netlify e volta a publicar.
6. Entra em `/painel`, preenche «A minha loja» e junta os produtos.

## Variáveis no Netlify (Site configuration → Environment variables)
| Nome | Onde está |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → API → anon public |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → API → service_role (secreta) |
| `STRIPE_SECRET_KEY` | Stripe → Developers → API keys → Secret key |
| `STRIPE_WEBHOOK_SECRET` | Stripe → Webhooks → o teu endpoint → Signing secret |
| `ADMIN_EMAILS` | O email com que entras no painel |

Nunca partilhes as chaves secretas com ninguém, nem as coles numa conversa.
