-- =============================================================================
-- Zusatzleistungen nachbuchen (0.76.0)
--  * booking_services.is_extra: Leistung wurde nachträglich in der App nachgebucht (Karte
--    „Zusatzleistungen“ in der Buchung) und wird extra bezahlt, auch bei bezahlten oder
--    Parkos-Buchungen. Zahlung je Zusatzleistung: extra_paid_at, extra_payment_method.
--  * bookings.extras_open_amount: Summe der aktiven, unbezahlten Zusatzleistungen (per Trigger
--    gepflegt). > 0 heißt: Buchung gilt nicht als bezahlt (Übersicht, Fahrzeugliste) und die
--    Übergabe ist gesperrt – auch bei Parkos – bis bezahlt oder ein Admin freigibt.
--  * Abgleich aus Portal/Rechner (upsert_booking, sync) storniert Zusatzleistungen nicht mehr:
--    stornieren nur über cancel_extra_service, und nur solange unbezahlt.
-- =============================================================================

alter table public.booking_services
  add column if not exists is_extra boolean not null default false,
  add column if not exists extra_paid_at timestamptz,
  add column if not exists extra_payment_method text,
  add column if not exists added_by uuid references auth.users (id) on delete set null;

comment on column public.booking_services.is_extra is
  'In der App nachgebuchte Zusatzleistung: wird extra bezahlt (extra_paid_at), unabhängig vom Zahlstatus der Buchung';

alter table public.bookings
  add column if not exists extras_open_amount numeric(10, 2) not null default 0;

comment on column public.bookings.extras_open_amount is
  'Summe der aktiven, noch nicht bezahlten Zusatzleistungen (per Trigger aus booking_services)';

-- Offener Betrag je Buchung neu berechnen
create or replace function public.refresh_extras_open_amount(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amount numeric(10, 2);
begin
  select coalesce(sum(price_at_booking), 0) into v_amount
  from public.booking_services
  where booking_id = p_booking_id and is_extra and status = 'active'
    and extra_paid_at is null and coalesce(price_at_booking, 0) > 0;
  update public.bookings set extras_open_amount = v_amount
  where id = p_booking_id and extras_open_amount is distinct from v_amount;
end;
$$;

create or replace function public.after_booking_service_extras()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_extras_open_amount(old.booking_id);
    return null;
  end if;
  if new.is_extra or (tg_op = 'UPDATE' and old.is_extra) then
    perform public.refresh_extras_open_amount(new.booking_id);
  end if;
  return null;
end;
$$;

drop trigger if exists booking_services_extras_amount on public.booking_services;
create trigger booking_services_extras_amount
  after insert or update or delete on public.booking_services
  for each row execute function public.after_booking_service_extras();

-- Zusatzleistungen schützen: Abgleich darf sie nicht stornieren, bezahlte nicht ändern
create or replace function public.before_booking_service_extra_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.is_extra and new.status = 'cancelled' and old.status = 'active'
     and coalesce(current_setting('app.extra_service_cancel', true), '') <> 'on' then
    -- z. B. upsert_booking aus Parkos/Rechner: Zusatzleistung bleibt aktiv
    new.status := 'active';
    new.cancelled_at := null;
  end if;
  if old.is_extra and old.extra_paid_at is not null then
    new.price_at_booking := old.price_at_booking;
    new.extra_paid_at := old.extra_paid_at;
    new.extra_payment_method := old.extra_payment_method;
  end if;
  return new;
end;
$$;

drop trigger if exists booking_services_extra_guard on public.booking_services;
-- läuft nach booking_services_cancelled_at (alphabetisch) und setzt cancelled_at beim Zurückhalten wieder auf null
create trigger booking_services_extra_guard
  before update on public.booking_services
  for each row execute function public.before_booking_service_extra_guard();

-- Zusatzleistung nachbuchen (Personal und Aushilfen)
create or replace function public.add_extra_service(
  p_booking_id uuid, p_service_id uuid, p_price numeric, p_description text default null
)
returns jsonb
language plpgsql
-- definer: Aushilfen dürfen booking_services sonst nicht schreiben; Zugriff unten geprüft
security definer
set search_path = public
as $$
declare
  b public.bookings;
  svc public.services;
  existing public.booking_services;
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_id uuid;
begin
  if not public.is_staff() then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  if p_price is null or p_price < 0 or p_price > 10000 then
    raise exception 'Bitte einen Preis eingeben' using errcode = '22023';
  end if;
  if v_desc is not null and length(v_desc) > 300 then
    raise exception 'Beschreibung zu lang (höchstens 300 Zeichen)' using errcode = '22023';
  end if;
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null then
    raise exception 'Buchung nicht gefunden' using errcode = 'P0002';
  end if;
  if b.status in ('completed', 'cancelled') then
    raise exception 'Buchung ist abgeschlossen oder storniert' using errcode = 'P0001';
  end if;
  select * into svc from public.services where id = p_service_id and active;
  if svc.id is null then
    raise exception 'Leistung nicht gefunden' using errcode = 'P0002';
  end if;

  select * into existing from public.booking_services
  where booking_id = b.id and service_id = svc.id;

  if existing.id is not null and existing.status = 'active' then
    raise exception '% ist schon gebucht', svc.name using errcode = 'P0001';
  end if;

  if existing.id is not null then
    -- stornierte Leistung wird als Zusatzleistung wieder aktiv
    update public.booking_services set
      is_extra = true,
      price_at_booking = round(p_price, 2),
      description = v_desc,
      extra_paid_at = null,
      extra_payment_method = null,
      added_by = auth.uid()
    where id = existing.id;
    update public.booking_services set status = 'active' where id = existing.id;
    v_id := existing.id;
  else
    insert into public.booking_services (booking_id, service_id, price_at_booking, description, is_extra, added_by)
    values (b.id, svc.id, round(p_price, 2), v_desc, true, auth.uid())
    returning id into v_id;
  end if;

  return jsonb_build_object('id', v_id);
end;
$$;

-- Zusatzleistung stornieren (nur unbezahlt)
create or replace function public.cancel_extra_service(p_booking_service_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  bs public.booking_services;
begin
  if not public.is_staff() then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  select * into bs from public.booking_services where id = p_booking_service_id for update;
  if bs.id is null or not bs.is_extra then
    raise exception 'Zusatzleistung nicht gefunden' using errcode = 'P0002';
  end if;
  if bs.extra_paid_at is not null then
    raise exception 'Zusatzleistung ist schon bezahlt' using errcode = 'P0001';
  end if;
  if bs.status = 'cancelled' then
    return;
  end if;
  perform set_config('app.extra_service_cancel', 'on', true);
  update public.booking_services set status = 'cancelled' where id = bs.id;
  perform set_config('app.extra_service_cancel', '', true);
end;
$$;

-- Offene Zusatzleistungen einer Buchung als bezahlt erfassen (Personal und Aushilfen)
create or replace function public.record_extra_payment(p_booking_id uuid, p_method text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amount numeric(10, 2);
  v_count integer;
begin
  if not public.is_staff() then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  if p_method is null or p_method not in ('cash', 'card_terminal', 'paypal', 'transfer') then
    raise exception 'Zahlungsart fehlt' using errcode = '22023';
  end if;
  perform 1 from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Buchung nicht gefunden' using errcode = 'P0002';
  end if;

  select coalesce(sum(price_at_booking), 0), count(*) into v_amount, v_count
  from public.booking_services
  where booking_id = p_booking_id and is_extra and status = 'active' and extra_paid_at is null;
  if v_count = 0 then
    raise exception 'Keine offenen Zusatzleistungen' using errcode = 'P0001';
  end if;

  update public.booking_services
  set extra_paid_at = now(), extra_payment_method = p_method
  where booking_id = p_booking_id and is_extra and status = 'active' and extra_paid_at is null;

  perform public.log_booking_change(
    p_booking_id,
    jsonb_build_object('extras_paid', jsonb_build_object('amount', v_amount, 'method', p_method))
  );
  return jsonb_build_object('amount', v_amount, 'count', v_count);
end;
$$;

-- Übergabe gesperrt: zusätzlich offene Zusatzleistungen (gilt auch für Parkos)
create or replace function public.handover_payment_blocked(b public.bookings)
returns boolean
language sql
stable
set search_path = public
as $$
  select b.payment_override_at is null
     and (
       (b.payment_status in ('open', 'partial') and coalesce(b.source, '') <> 'parkos')
       or coalesce(b.extras_open_amount, 0) > 0
     )
$$;

revoke execute on function public.refresh_extras_open_amount(uuid) from public, anon, authenticated;
revoke execute on function public.after_booking_service_extras() from public, anon, authenticated;
revoke execute on function public.before_booking_service_extra_guard() from public, anon, authenticated;
revoke execute on function public.add_extra_service(uuid, uuid, numeric, text) from public, anon;
grant execute on function public.add_extra_service(uuid, uuid, numeric, text) to authenticated;
revoke execute on function public.cancel_extra_service(uuid) from public, anon;
grant execute on function public.cancel_extra_service(uuid) to authenticated;
revoke execute on function public.record_extra_payment(uuid, text) from public, anon;
grant execute on function public.record_extra_payment(uuid, text) to authenticated;

-- =============================================================================
-- Fahrzeugliste: offener Betrag der Zusatzleistungen (Spalte am Ende anhängen)
-- =============================================================================
create or replace view public.booking_list
with (security_invoker = true)
as
select
  b.id, b.source, b.external_ref, b.received_at, b.customer_name, b.company, b.customer_email,
  b.customer_phone, b.plate, b.plate_normalized, b.vehicle_model, b.fuel_type, b.persons,
  b.start_at, b.end_at, b.parking_type, b.return_mode, b.status, b.current_location_id,
  b.price_total, b.payment_status, b.portal_token, b.notes, b.created_at, b.updated_at,
  l.code as location_code,
  l.area as location_area,
  l.level as location_level,
  coalesce(t.open_count, 0) as open_task_count,
  coalesce(t.open_charge_fuel_count, 0) as open_charge_fuel_count,
  coalesce(t.chips, '[]'::jsonb) as task_chips,
  b.flight_out, b.flight_return, b.return_flight_at, b.customer_language, b.transfer_note,
  b.portal_payout, b.import_flags,
  b.key_with_customer,
  b.portal_ref,
  b.extras_open_amount
from public.bookings b
left join public.locations l on l.id = b.current_location_id
left join lateral (
  select
    count(*) filter (where tk.status in ('open', 'in_progress')) as open_count,
    count(*) filter (where tk.status in ('open', 'in_progress') and tk.type in ('charge', 'fuel')) as open_charge_fuel_count,
    jsonb_agg(
      jsonb_build_object('title', tk.title, 'status', tk.status, 'type', tk.type, 'is_default', coalesce(s.is_default, false))
      order by coalesce(s.sort_order, 999), tk.created_at
    ) as chips
  from public.tasks tk
  left join public.services s on s.id = tk.service_id
  where tk.booking_id = b.id and tk.status <> 'cancelled' and tk.type <> 'relocate'
) t on true;
