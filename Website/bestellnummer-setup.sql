-- ============================================================
-- Tinkertraum — Bestellnummern im Format TT<Jahr><laufende Nr.> (TT = Tinkertraum; M2M bleibt für made2meant/B2B)
-- Beispiel: TT202601, TT202602 … TT2026100. Jedes Jahr beginnt wieder bei 01.
-- Die Nummer wird beim Anlegen der Bestellung automatisch vergeben.
-- ============================================================
alter table public.orders add column if not exists order_number text;
create unique index if not exists orders_order_number_key on public.orders (order_number);

create table if not exists public.order_counters (year int primary key, last int not null default 0);
alter table public.order_counters enable row level security;   -- kein Zugriff von außen; nur der Trigger (security definer)

create or replace function public.assign_order_number() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare y int; n int;
begin
  if new.order_number is not null then return new; end if;
  y := extract(year from (coalesce(new.created_at, now()) at time zone 'Europe/Vienna'))::int;
  insert into order_counters (year, last) values (y, 1)
    on conflict (year) do update set last = order_counters.last + 1
    returning last into n;
  new.order_number := 'TT' || y || lpad(n::text, 2, '0');
  return new;
end $$;

drop trigger if exists orders_assign_number on public.orders;
create trigger orders_assign_number before insert on public.orders
  for each row execute function public.assign_order_number();

-- Bestehende Bestellungen nachnummerieren (älteste zuerst)
do $$
declare r record; y int; n int;
begin
  for r in select id, created_at from orders where order_number is null order by created_at loop
    y := extract(year from (r.created_at at time zone 'Europe/Vienna'))::int;
    insert into order_counters (year, last) values (y, 1)
      on conflict (year) do update set last = order_counters.last + 1 returning last into n;
    update orders set order_number = 'TT' || y || lpad(n::text, 2, '0') where id = r.id;
  end loop;
end $$;

-- Bestellübersicht für die Danke-Seite: Nummer mitliefern
create or replace function public.get_order_summary(p_id uuid) returns jsonb
language sql security definer set search_path to 'public' as $$
  SELECT jsonb_build_object(
    'id', o.id, 'order_number', o.order_number, 'status', o.status, 'notes', o.notes, 'email', o.email,
    'first_name', o.first_name, 'last_name', o.last_name, 'address', o.address,
    'zip', o.zip, 'city', o.city, 'country', o.country,
    'subtotal', o.subtotal, 'shipping', o.shipping, 'discount_code', o.discount_code,
    'discount_amount', o.discount_amount, 'total', o.total, 'created_at', o.created_at,
    'tracking_number', o.tracking_number, 'tracking_link', o.tracking_link,
    'shipping_carrier', o.shipping_carrier,
    'order_items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'name', it.name, 'price', it.price, 'quantity', it.quantity, 'options', it.options,
        'image', p.image_url))
      FROM order_items it
      LEFT JOIN products p ON p.id = it.product_id
      WHERE it.order_id = o.id), '[]'::jsonb)
  )
  FROM orders o
  WHERE o.id = p_id;
$$;
