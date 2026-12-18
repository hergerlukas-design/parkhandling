-- =============================================================================
-- Strom nach kWh abrechnen (0.78.0)
--   Laden kostet Ladepauschale (im Buchungspreis) + Strom je kWh, der erst nach dem Laden
--   feststeht. Bisher wurde die geladene Energie nur an der Aufgabe erfasst und nie kassiert:
--   Die Übergabe lief ohne Hinweis durch.
--   Jetzt: Ist eine Lade-Aufgabe erledigt, steht Strom = kWh × charging_kwh_price als offener
--   Betrag an der Buchung (bookings.charging_amount). Er zählt zu extras_open_amount, sperrt also
--   wie eine offene Zusatzleistung Übergabe und Rückgabeprotokoll (auch bei Parkos), bis er mit
--   „Zahlung erfassen“ kassiert ist oder ein Admin freigibt.
-- =============================================================================

alter table public.bookings
  add column if not exists charging_kwh numeric(10, 3),
  add column if not exists charging_amount numeric(10, 2),
  add column if not exists charging_paid_at timestamptz,
  add column if not exists charging_payment_method text;

comment on column public.bookings.charging_kwh is
  'Geladene Energie (Summe der erledigten Lade-Aufgaben); Grundlage für charging_amount';
comment on column public.bookings.charging_amount is
  'Strom zum Kassieren bei Rückgabe: charging_kwh × charging_kwh_price (null = nichts geladen)';

insert into public.settings (key, value, description)
values ('charging_kwh_price', '0.69'::jsonb, 'Strompreis je kWh beim Laden (Abrechnung bei Rückgabe)')
on conflict (key) do nothing;

-- Offener Betrag je Buchung: unbezahlte Zusatzleistungen + unbezahlter Strom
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
  v_amount := v_amount + coalesce((
    select charging_amount from public.bookings
    where id = p_booking_id and charging_paid_at is null and coalesce(charging_amount, 0) > 0
  ), 0);
  update public.bookings set extras_open_amount = v_amount
  where id = p_booking_id and extras_open_amount is distinct from v_amount;
end;
$$;

-- Strom aus den erledigten Lade-Aufgaben neu berechnen (bezahlter Strom bleibt, wie er ist)
create or replace function public.refresh_charging_amount(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kwh numeric(10, 3);
  v_price numeric := coalesce((public.get_setting('charging_kwh_price') #>> '{}')::numeric, 0.69);
begin
  select sum(energy_kwh) into v_kwh
  from public.tasks
  where booking_id = p_booking_id and type = 'charge' and status = 'done' and energy_kwh is not null;

  update public.bookings
  set charging_kwh = v_kwh,
      charging_amount = case when v_kwh is null then null else round(v_kwh * v_price, 2) end
  where id = p_booking_id
    and charging_paid_at is null
    and (charging_kwh is distinct from v_kwh
         or charging_amount is distinct from case when v_kwh is null then null else round(v_kwh * v_price, 2) end);
  perform public.refresh_extras_open_amount(p_booking_id);
end;
$$;

create or replace function public.after_charge_task_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_charging_amount(old.booking_id);
  else
    perform public.refresh_charging_amount(new.booking_id);
  end if;
  return null;
end;
$$;

drop trigger if exists tasks_charging_amount on public.tasks;
create trigger tasks_charging_amount
  after update of status, energy_kwh on public.tasks
  for each row
  when (new.type = 'charge' and (old.status is distinct from new.status or old.energy_kwh is distinct from new.energy_kwh))
  execute function public.after_charge_task_change();
drop trigger if exists tasks_charging_amount_delete on public.tasks;
create trigger tasks_charging_amount_delete
  after delete on public.tasks
  for each row
  when (old.type = 'charge' and old.status = 'done')
  execute function public.after_charge_task_change();

-- Zahlung erfassen: offene Zusatzleistungen und Strom auf einmal
create or replace function public.record_extra_payment(p_booking_id uuid, p_method text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.bookings;
  v_amount numeric(10, 2);
  v_count integer;
  v_charging numeric(10, 2) := 0;
begin
  if not public.is_staff() then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  if p_method is null or p_method not in ('cash', 'card_terminal', 'paypal', 'transfer') then
    raise exception 'Zahlungsart fehlt' using errcode = '22023';
  end if;
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null then
    raise exception 'Buchung nicht gefunden' using errcode = 'P0002';
  end if;

  select coalesce(sum(price_at_booking), 0), count(*) into v_amount, v_count
  from public.booking_services
  where booking_id = p_booking_id and is_extra and status = 'active' and extra_paid_at is null;
  if b.charging_paid_at is null and coalesce(b.charging_amount, 0) > 0 then
    v_charging := b.charging_amount;
  end if;
  if v_count = 0 and v_charging = 0 then
    raise exception 'Nichts offen: keine Zusatzleistungen oder Strom zu kassieren' using errcode = 'P0001';
  end if;

  update public.booking_services
  set extra_paid_at = now(), extra_payment_method = p_method
  where booking_id = p_booking_id and is_extra and status = 'active' and extra_paid_at is null;
  if v_charging > 0 then
    update public.bookings set charging_paid_at = now(), charging_payment_method = p_method where id = p_booking_id;
    perform public.refresh_extras_open_amount(p_booking_id);
  end if;

  perform public.log_booking_change(
    p_booking_id,
    jsonb_build_object('extras_paid', jsonb_build_object(
      'amount', v_amount + v_charging, 'method', p_method, 'charging', nullif(v_charging, 0)))
  );
  return jsonb_build_object('amount', v_amount + v_charging, 'count', v_count + (v_charging > 0)::int,
    'charging', v_charging);
end;
$$;

revoke execute on function public.refresh_charging_amount(uuid) from public, anon, authenticated;
revoke execute on function public.after_charge_task_change() from public, anon, authenticated;
revoke execute on function public.refresh_extras_open_amount(uuid) from public, anon, authenticated;
revoke execute on function public.record_extra_payment(uuid, text) from public, anon;
grant execute on function public.record_extra_payment(uuid, text) to authenticated;

-- Bestehende Ladungen an laufenden Buchungen nachtragen (abgeschlossene bleiben unberührt)
do $$
declare r record;
begin
  for r in
    select distinct t.booking_id from public.tasks t
    join public.bookings b on b.id = t.booking_id
    where t.type = 'charge' and t.status = 'done' and t.energy_kwh is not null
      and b.status not in ('completed', 'cancelled')
  loop
    perform public.refresh_charging_amount(r.booking_id);
  end loop;
end;
$$;
