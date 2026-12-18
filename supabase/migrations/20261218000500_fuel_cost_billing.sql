-- =============================================================================
-- Tanken abrechnen (0.78.0)
--   Wie beim Laden: Eine Pauschale fürs Tanken steckt (falls vereinbart) als Preis der Leistung
--   „Tanken“ im Buchungspreis. Den Sprit zahlt der Kunde bei der Rückgabe: Beim Abschließen der
--   Tank-Aufgabe trägt das Personal den Betrag laut Tankbeleg ein (tasks.fuel_cost). Die Summe der
--   erledigten Tank-Aufgaben steht als bookings.fuel_amount offen, zählt zu extras_open_amount und
--   sperrt damit Übergabe und Rückgabeprotokoll, bis sie kassiert ist (record_extra_payment).
-- =============================================================================

alter table public.tasks
  add column if not exists fuel_cost numeric(10, 2);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tasks_fuel_cost_check') then
    alter table public.tasks
      add constraint tasks_fuel_cost_check check (fuel_cost is null or (fuel_cost >= 0 and fuel_cost <= 2000));
  end if;
end;
$$;
comment on column public.tasks.fuel_cost is 'Tank-Aufgabe: Betrag laut Tankbeleg in Euro (beim Abschließen erfasst)';

alter table public.bookings
  add column if not exists fuel_amount numeric(10, 2),
  add column if not exists fuel_paid_at timestamptz,
  add column if not exists fuel_payment_method text;
comment on column public.bookings.fuel_amount is
  'Tanken zum Kassieren bei Rückgabe: Summe der Tankbelege erledigter Tank-Aufgaben (null = nicht getankt)';

-- Offener Betrag je Buchung: unbezahlte Zusatzleistungen + Strom + Tanken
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
    select case when charging_paid_at is null then coalesce(charging_amount, 0) else 0 end
         + case when fuel_paid_at is null then coalesce(fuel_amount, 0) else 0 end
    from public.bookings where id = p_booking_id
  ), 0);
  update public.bookings set extras_open_amount = v_amount
  where id = p_booking_id and extras_open_amount is distinct from v_amount;
end;
$$;

-- Tanken aus den erledigten Tank-Aufgaben neu berechnen (bezahltes Tanken bleibt, wie es ist)
create or replace function public.refresh_fuel_amount(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amount numeric(10, 2);
begin
  select sum(fuel_cost) into v_amount
  from public.tasks
  where booking_id = p_booking_id and type = 'fuel' and status = 'done' and fuel_cost is not null;

  update public.bookings set fuel_amount = v_amount
  where id = p_booking_id and fuel_paid_at is null and fuel_amount is distinct from v_amount;
  perform public.refresh_extras_open_amount(p_booking_id);
end;
$$;

create or replace function public.after_fuel_task_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_fuel_amount(old.booking_id);
  else
    perform public.refresh_fuel_amount(new.booking_id);
  end if;
  return null;
end;
$$;

drop trigger if exists tasks_fuel_amount on public.tasks;
create trigger tasks_fuel_amount
  after update of status, fuel_cost on public.tasks
  for each row
  when (new.type = 'fuel' and (old.status is distinct from new.status or old.fuel_cost is distinct from new.fuel_cost))
  execute function public.after_fuel_task_change();
drop trigger if exists tasks_fuel_amount_delete on public.tasks;
create trigger tasks_fuel_amount_delete
  after delete on public.tasks
  for each row
  when (old.type = 'fuel' and old.status = 'done')
  execute function public.after_fuel_task_change();

-- Zahlung erfassen: offene Zusatzleistungen, Strom und Tanken auf einmal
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
  v_fuel numeric(10, 2) := 0;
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
  if b.fuel_paid_at is null and coalesce(b.fuel_amount, 0) > 0 then
    v_fuel := b.fuel_amount;
  end if;
  if v_count = 0 and v_charging = 0 and v_fuel = 0 then
    raise exception 'Nichts offen: keine Zusatzleistungen, Strom oder Tanken zu kassieren' using errcode = 'P0001';
  end if;

  update public.booking_services
  set extra_paid_at = now(), extra_payment_method = p_method
  where booking_id = p_booking_id and is_extra and status = 'active' and extra_paid_at is null;
  update public.bookings
  set charging_paid_at = case when v_charging > 0 then now() else charging_paid_at end,
      charging_payment_method = case when v_charging > 0 then p_method else charging_payment_method end,
      fuel_paid_at = case when v_fuel > 0 then now() else fuel_paid_at end,
      fuel_payment_method = case when v_fuel > 0 then p_method else fuel_payment_method end
  where id = p_booking_id and (v_charging > 0 or v_fuel > 0);
  perform public.refresh_extras_open_amount(p_booking_id);

  perform public.log_booking_change(
    p_booking_id,
    jsonb_build_object('extras_paid', jsonb_build_object(
      'amount', v_amount + v_charging + v_fuel, 'method', p_method,
      'charging', nullif(v_charging, 0), 'fuel', nullif(v_fuel, 0)))
  );
  return jsonb_build_object('amount', v_amount + v_charging + v_fuel,
    'count', v_count + (v_charging > 0)::int + (v_fuel > 0)::int,
    'charging', v_charging, 'fuel', v_fuel);
end;
$$;

revoke execute on function public.refresh_fuel_amount(uuid) from public, anon, authenticated;
revoke execute on function public.after_fuel_task_change() from public, anon, authenticated;
revoke execute on function public.refresh_extras_open_amount(uuid) from public, anon, authenticated;
revoke execute on function public.record_extra_payment(uuid, text) from public, anon;
grant execute on function public.record_extra_payment(uuid, text) to authenticated;
