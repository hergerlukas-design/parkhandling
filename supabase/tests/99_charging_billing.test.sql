-- Strom nach kWh abrechnen (0.78.0): erledigte Ladung → offener Betrag, sperrt Übergabe bis bezahlt
\set ON_ERROR_STOP 1
\o /dev/null

create or replace function pg_temp.assert_eq(actual anyelement, expected anyelement, msg text)
returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FEHLER: % (erwartet %, erhalten %)', msg, expected, actual;
  end if;
end;
$$;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000099701', 'strom@example.com');
update public.profiles set active = true, roles = array['staff'] where id = '00000000-0000-0000-0000-000000099701';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099701';

-- bezahlte Parkos-Buchung mit Laden (Pauschale im Preis)
select public.upsert_booking(jsonb_build_object('external_ref', 'STROM-1', 'customer_name', 'Strom', 'plate', 'M-ST 1',
  'start_at', now() - interval '2 days', 'end_at', now() + interval '1 hour', 'parking_type', 'outdoor',
  'services', jsonb_build_array('LADEN')), 'parkos') ->> 'id' as bid \gset
reset role;
update public.bookings set payment_status = 'paid', status = 'stored' where id = :'bid';
set role authenticated;
select id as tid from public.tasks where booking_id = :'bid' and type = 'charge' \gset
select set_config('test.bid', :'bid', false);

-- 1) Vor dem Laden nichts offen
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'bid'), 0::numeric, 'vor dem Laden nichts offen');

-- 2) Ladung erledigt: 23,4 kWh × 0,69 € = 16,15 € offen
update public.tasks set status = 'in_progress' where id = :'tid';
update public.tasks set status = 'done', energy_kwh = 23.4 where id = :'tid';
select pg_temp.assert_eq((select charging_amount from public.bookings where id = :'bid'), 16.15::numeric, 'Strom berechnet');
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'bid'), 16.15::numeric, 'Strom offen');

-- 3) Übergabe gesperrt, auch bei Parkos
do $$
begin
  update public.bookings set status = 'completed' where id = current_setting('test.bid')::uuid;
  raise exception 'FEHLER: Übergabe mit offenem Strom';
exception when raise_exception then
  if sqlerrm not like 'Zahlung offen:%' then raise; end if;
end;
$$;

-- 4) Aufgabe wieder geöffnet → kein Strom offen; erneut erledigt mit Korrektur
update public.tasks set status = 'in_progress' where id = :'tid';
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'bid'), 0::numeric, 'wieder geöffnet: nichts offen');
update public.tasks set status = 'done', energy_kwh = 30 where id = :'tid';
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'bid'), 20.70::numeric, 'korrigierte kWh');

-- 5) Kassieren: Strom bezahlt, Übergabe möglich, Betrag bleibt fest
select pg_temp.assert_eq((public.record_extra_payment(:'bid', 'cash') ->> 'charging')::numeric, 20.70::numeric, 'Strom kassiert');
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'bid'), 0::numeric, 'nach Zahlung nichts offen');
select pg_temp.assert_eq((select charging_payment_method from public.bookings where id = :'bid'), 'cash', 'Zahlungsart');
update public.tasks set energy_kwh = 40 where id = :'tid';
select pg_temp.assert_eq((select charging_amount from public.bookings where id = :'bid'), 20.70::numeric, 'bezahlter Strom unverändert');
do $$
begin
  perform public.record_extra_payment(current_setting('test.bid')::uuid, 'cash');
  raise exception 'FEHLER: doppelt kassiert';
exception when raise_exception then
  if sqlerrm not like 'Nichts offen%' then raise; end if;
end;
$$;
update public.bookings set status = 'completed' where id = :'bid';
select pg_temp.assert_eq((select status from public.bookings where id = :'bid'), 'completed', 'Übergabe nach Zahlung');

\o
\echo '  ✓ 99_charging_billing'
