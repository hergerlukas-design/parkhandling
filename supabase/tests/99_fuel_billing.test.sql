-- Tanken abrechnen (0.78.0): Tankbeleg beim Abschließen → offener Betrag, zusammen mit Strom kassiert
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

insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000099901', 'tanken@example.com');
update public.profiles set active = true, roles = array['staff'] where id = '00000000-0000-0000-0000-000000099901';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099901';

select public.upsert_booking(jsonb_build_object('external_ref', 'TANK-1', 'customer_name', 'Tank', 'plate', 'M-TK 1',
  'start_at', now() - interval '2 days', 'end_at', now() + interval '1 hour', 'parking_type', 'outdoor',
  'services', jsonb_build_array('TANKEN', 'LADEN')), 'tanktest') ->> 'id' as bid \gset
reset role;
update public.bookings set payment_status = 'paid', status = 'stored' where id = :'bid';
set role authenticated;
select id as fid from public.tasks where booking_id = :'bid' and type = 'fuel' \gset
select id as cid from public.tasks where booking_id = :'bid' and type = 'charge' \gset
select set_config('test.bid', :'bid', false);

-- 1) Tank-Aufgabe mit Beleg abgeschlossen → 58,40 € offen
update public.tasks set status = 'in_progress' where id = :'fid';
update public.tasks set status = 'done', fuel_cost = 58.40 where id = :'fid';
select pg_temp.assert_eq((select fuel_amount from public.bookings where id = :'bid'), 58.40::numeric, 'Tanken offen');
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'bid'), 58.40::numeric, 'zählt zu offen');

-- 2) Strom dazu: beides zusammen offen
update public.tasks set status = 'done', energy_kwh = 10 where id = :'cid';
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'bid'), 65.30::numeric, 'Tanken + Strom');

-- 3) Übergabe gesperrt
do $$
begin
  update public.bookings set status = 'completed' where id = current_setting('test.bid')::uuid;
  raise exception 'FEHLER: Übergabe mit offenem Tanken';
exception when raise_exception then
  if sqlerrm not like 'Zahlung offen:%' then raise; end if;
end;
$$;

-- 4) Beleg korrigiert, dann alles auf einmal kassiert
update public.tasks set fuel_cost = 60 where id = :'fid';
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'bid'), 66.90::numeric, 'Beleg korrigiert');
select pg_temp.assert_eq((public.record_extra_payment(:'bid', 'card_terminal') ->> 'amount')::numeric, 66.90::numeric, 'alles kassiert');
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'bid'), 0::numeric, 'nichts mehr offen');
select pg_temp.assert_eq((select fuel_payment_method from public.bookings where id = :'bid'), 'card_terminal', 'Zahlungsart Tanken');
update public.tasks set fuel_cost = 80 where id = :'fid';
select pg_temp.assert_eq((select fuel_amount from public.bookings where id = :'bid'), 60.00::numeric, 'bezahltes Tanken bleibt');
update public.bookings set status = 'completed' where id = :'bid';

\o
\echo '  ✓ 99_fuel_billing'
