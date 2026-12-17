-- Loja: tudo o que a base de dados precisa, de uma só vez.
-- Cola este ficheiro inteiro no SQL Editor da Supabase e carrega em Run.

-- ===== 001_loja.sql =====
-- Base de dados da loja
-- Correr uma vez no SQL Editor da Supabase (New query → colar → Run).

-- Produtos ----------------------------------------------------------------
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  category text not null default 'Skincare',
  tag text,                                  -- Favorito, Best seller, Novidade… (ou vazio)
  price_cents integer not null check (price_cents >= 0),
  stock integer not null default 0 check (stock >= 0),   -- unidades disponíveis neste momento
  image_url text,
  active boolean not null default true,      -- visível na loja
  position integer not null default 0,       -- ordem na loja (menor aparece primeiro)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Encomendas ----------------------------------------------------------------
-- status: pending (no pagamento, unidades reservadas) · awaiting (pagamento por referência à espera)
--         paid (paga, por enviar) · shipped (enviada) · expired (não pagou, unidades devolvidas)
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pending',
  items jsonb not null,                      -- [{id, name, price_cents, qty}]
  subtotal_cents integer not null,
  shipping_cents integer not null,
  total_cents integer not null,
  stripe_session_id text unique,
  customer_name text,
  email text,
  phone text,
  address jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  shipped_at timestamptz
);
create index if not exists orders_status_idx on orders (status, created_at desc);

-- Só a leitura dos produtos visíveis é pública; tudo o resto passa pelo servidor.
alter table products enable row level security;
alter table orders enable row level security;
drop policy if exists "produtos visiveis" on products;
create policy "produtos visiveis" on products for select using (active);

-- Reserva as unidades de uma encomenda de uma só vez (ou nenhuma, se faltar alguma).
create or replace function reserve_items(p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb; n int;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    update products set stock = stock - (it->>'qty')::int, updated_at = now()
      where id = (it->>'id')::uuid and active and stock >= (it->>'qty')::int;
    get diagnostics n = row_count;
    if n = 0 then
      raise exception 'ESGOTADO:%', it->>'id';
    end if;
  end loop;
end $$;

-- Devolve ao stock as unidades de uma encomenda que não foi paga.
create or replace function release_items(p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    update products set stock = stock + (it->>'qty')::int, updated_at = now()
      where id = (it->>'id')::uuid;
  end loop;
end $$;

revoke all on function reserve_items(jsonb) from public, anon, authenticated;
revoke all on function release_items(jsonb) from public, anon, authenticated;
grant execute on function reserve_items(jsonb) to service_role;
grant execute on function release_items(jsonb) to service_role;

-- Fotografias dos produtos (pasta pública) ------------------------------------
insert into storage.buckets (id, name, public)
values ('produtos', 'produtos', true)
on conflict (id) do update set public = true;


-- ===== 002_metricas.sql =====
-- Métricas da loja: visitas, cliques e vendas.
-- Não guarda dados pessoais: cada pessoa é um código anónimo que muda todos os dias (sem cookies).
create table if not exists events (
  id           bigserial primary key,
  at           timestamptz not null default now(),
  kind         text not null check (kind in ('visita', 'categoria', 'adicionar', 'carrinho', 'pagamento')),
  product_id   uuid,
  product_name text,
  target       text,        -- categoria clicada
  visitor      text,        -- código anónimo diário
  source       text,        -- instagram | facebook | tiktok | whatsapp | google | plataforma | direto | outro
  device       text,        -- telemóvel | tablet | computador
  country      text
);
create index if not exists events_at on events (at desc);
create index if not exists events_kind_at on events (kind, at desc);
alter table events enable row level security;

-- Resumo para o painel, para um período (de/até)
create or replace function loja_stats(p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  with e as (select * from events where at >= p_from and at < p_to),
       o as (select * from orders where status in ('paid', 'shipped') and coalesce(paid_at, created_at) >= p_from and coalesce(paid_at, created_at) < p_to),
       vendidos as (select it->>'name' as k, sum((it->>'qty')::int) as n, sum((it->>'qty')::int * (it->>'price_cents')::int) as cents
                    from o, jsonb_array_elements(o.items) it group by 1),
       pessoas as (select kind, count(distinct (visitor, (at at time zone 'Europe/Lisbon')::date)) as n from e group by kind)
  select jsonb_build_object(
    'visitas',      (select count(*) from e where kind = 'visita'),
    'pessoas',      coalesce((select n from pessoas where kind = 'visita'), 0),
    'adicionaram',  coalesce((select n from pessoas where kind = 'adicionar'), 0),
    'pagamento',    coalesce((select n from pessoas where kind = 'pagamento'), 0),
    'encomendas',   (select count(*) from o),
    'unidades',     coalesce((select sum(n) from vendidos), 0),
    'faturacao',    coalesce((select sum(total_cents) from o), 0),
    'vendidos',     (select coalesce(jsonb_agg(x order by x.n desc, x.cents desc), '[]'::jsonb) from (select * from vendidos order by n desc limit 10) x),
    'adicionados',  (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select product_name as k, count(*) as n from e where kind = 'adicionar' group by 1 order by 2 desc limit 10) x),
    'categorias',   (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select target as k, count(*) as n from e where kind = 'categoria' group by 1) x),
    'origem',       (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select coalesce(source, 'direto') as k, count(*) as n from e where kind = 'visita' group by 1) x),
    'dispositivo',  (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select coalesce(device, 'outro') as k, count(*) as n from e where kind = 'visita' group by 1) x),
    'meses',        (select coalesce(jsonb_agg(x order by x.m), '[]'::jsonb) from (
                       select to_char(date_trunc('month', at at time zone 'Europe/Lisbon'), 'YYYY-MM') as m, count(*) as v
                       from events
                       where kind = 'visita' and at >= (date_trunc('month', now() at time zone 'Europe/Lisbon') - interval '11 months') at time zone 'Europe/Lisbon'
                       group by 1) x)
  );
$$;
revoke all on function loja_stats(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function loja_stats(timestamptz, timestamptz) to service_role;


-- ===== 003_cores.sql =====
-- Cores dos produtos: cada cor tem nome, bolinha de cor, foto própria (opcional) e unidades.
-- Num produto com cores, o stock do produto é sempre a soma das unidades das cores.
create table if not exists product_variants (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  name       text not null,
  swatch     text not null default '#CE0F4D',
  image_url  text,
  stock      integer not null default 0 check (stock >= 0),
  position   integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_variants_product on product_variants (product_id, position);
alter table product_variants enable row level security;
drop policy if exists "cores visiveis" on product_variants;
create policy "cores visiveis" on product_variants for select
  using (exists (select 1 from products p where p.id = product_id and p.active));

-- Reserva: cada linha pode ter variant_id (cor). Tudo ou nada.
create or replace function reserve_items(p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb; n int; q int;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it->>'qty')::int;
    if coalesce(it->>'variant_id', '') <> '' then
      update product_variants v set stock = v.stock - q
        where v.id = (it->>'variant_id')::uuid and v.product_id = (it->>'id')::uuid and v.stock >= q
          and exists (select 1 from products p where p.id = v.product_id and p.active);
      get diagnostics n = row_count;
      if n = 0 then raise exception 'ESGOTADO:%', it->>'variant_id'; end if;
      update products set stock = greatest(stock - q, 0), updated_at = now() where id = (it->>'id')::uuid;
    else
      update products set stock = stock - q, updated_at = now()
        where id = (it->>'id')::uuid and active and stock >= q
          and not exists (select 1 from product_variants v where v.product_id = products.id);
      get diagnostics n = row_count;
      if n = 0 then raise exception 'ESGOTADO:%', it->>'id'; end if;
    end if;
  end loop;
end $$;

create or replace function release_items(p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb; q int;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it->>'qty')::int;
    if coalesce(it->>'variant_id', '') <> '' then
      update product_variants set stock = stock + q where id = (it->>'variant_id')::uuid;
    end if;
    update products set stock = stock + q, updated_at = now() where id = (it->>'id')::uuid;
  end loop;
end $$;

revoke all on function reserve_items(jsonb) from public, anon, authenticated;
revoke all on function release_items(jsonb) from public, anon, authenticated;
grant execute on function reserve_items(jsonb) to service_role;
grant execute on function release_items(jsonb) to service_role;


-- ===== 004_kit_questionario.sql =====
-- Produtos por encomenda e kit com questionário (ex.: kit de rotina personalizado)
alter table products add column if not exists made_to_order boolean not null default false; -- sem stock: encomenda-se ao fornecedor
alter table products add column if not exists lead_days integer not null default 10;        -- dias até chegar a casa
alter table products add column if not exists quiz boolean not null default false;          -- tem questionário de rotina

-- Um kit por linha: blemish (juventude + acne), wrinkle (rugas), lift (flacidez), restore (menopausa)
create table if not exists kit_options (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products(id) on delete cascade,
  line        text not null check (line in ('blemish', 'wrinkle', 'lift', 'restore')),
  name        text not null,
  description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  image_url   text,
  unique (product_id, line)
);
alter table kit_options enable row level security;
drop policy if exists "kits visiveis" on kit_options;
create policy "kits visiveis" on kit_options for select
  using (exists (select 1 from products p where p.id = product_id and p.active));

-- Reserva: produtos por encomenda não têm stock, por isso não se reservam
create or replace function reserve_items(p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb; n int; q int;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it->>'qty')::int;
    if exists (select 1 from products where id = (it->>'id')::uuid and made_to_order and active) then
      continue;
    end if;
    if coalesce(it->>'variant_id', '') <> '' then
      update product_variants v set stock = v.stock - q
        where v.id = (it->>'variant_id')::uuid and v.product_id = (it->>'id')::uuid and v.stock >= q
          and exists (select 1 from products p where p.id = v.product_id and p.active);
      get diagnostics n = row_count;
      if n = 0 then raise exception 'ESGOTADO:%', it->>'variant_id'; end if;
      update products set stock = greatest(stock - q, 0), updated_at = now() where id = (it->>'id')::uuid;
    else
      update products set stock = stock - q, updated_at = now()
        where id = (it->>'id')::uuid and active and stock >= q
          and not exists (select 1 from product_variants v where v.product_id = products.id);
      get diagnostics n = row_count;
      if n = 0 then raise exception 'ESGOTADO:%', it->>'id'; end if;
    end if;
  end loop;
end $$;

create or replace function release_items(p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb; q int;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it->>'qty')::int;
    if exists (select 1 from products where id = (it->>'id')::uuid and made_to_order) then
      continue;
    end if;
    if coalesce(it->>'variant_id', '') <> '' then
      update product_variants set stock = stock + q where id = (it->>'variant_id')::uuid;
    end if;
    update products set stock = stock + q, updated_at = now() where id = (it->>'id')::uuid;
  end loop;
end $$;

revoke all on function reserve_items(jsonb) from public, anon, authenticated;
revoke all on function release_items(jsonb) from public, anon, authenticated;
grant execute on function reserve_items(jsonb) to service_role;
grant execute on function release_items(jsonb) to service_role;


-- ===== 005_kit_bright.sql =====
-- Nova rotina: pele sensível que quer manter-se jovem (Bright Intense)
alter table kit_options drop constraint if exists kit_options_line_check;
alter table kit_options add constraint kit_options_line_check check (line in ('blemish', 'bright', 'wrinkle', 'lift', 'restore'));


-- ===== 006_kit_esgotado.sql =====
-- Uma rotina pode ficar esgotada sem esconder o kit
alter table kit_options add column if not exists sold_out boolean not null default false;


-- ===== 007_encomenda_quando_esgotado.sql =====
-- Produtos esgotados que se podem encomendar à marca
alter table products add column if not exists backorder boolean not null default true;
alter table products add column if not exists backorder_days integer not null default 21;


-- ===== Definições da loja (editadas no painel) =====
create table if not exists store_settings (
  id             int primary key default 1 check (id = 1),
  store_name     text,
  badge          text,
  title          text,
  text           text,
  photo_url      text,
  seal           text,
  shipping_cents int,
  palette        text,
  updated_at     timestamptz not null default now()
);
-- As duas secções da loja (nomes e textos editados no painel)
alter table store_settings add column if not exists sec1_label text;
alter table store_settings add column if not exists sec1_title text;
alter table store_settings add column if not exists sec1_text  text;
alter table store_settings add column if not exists sec2_label text;
alter table store_settings add column if not exists sec2_title text;
alter table store_settings add column if not exists sec2_text  text;
-- Em que secção aparece cada produto: 'principal' (a primeira) ou 'extras' (a segunda)
-- Opções de cada produto: 'cor' (bolinhas de cor) ou 'versao' (nomes, ex.: Mulher / Homem)
alter table products add column if not exists option_kind text not null default 'cor' check (option_kind in ('cor','versao'));
alter table products add column if not exists section text not null default 'principal' check (section in ('principal','extras'));
insert into store_settings (id) values (1) on conflict (id) do nothing;
alter table store_settings enable row level security;
drop policy if exists "definicoes visiveis" on store_settings;
create policy "definicoes visiveis" on store_settings for select using (true);
