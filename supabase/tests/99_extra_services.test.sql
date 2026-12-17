-- Zusatzleistungen nachbuchen und extra bezahlen (0.74.0)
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

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000099401', 'aushilfe-extra@example.com'),
  ('00000000-0000-0000-0000-000000099402', 'personal-extra@example.com');
update public.profiles set active = true where id = '00000000-0000-0000-0000-000000099402';
update public.profiles set active = true, roles = array['helper'], access_until = now() + interval '1 hour'
where id = '00000000-0000-0000-0000-000000099401';

-- bezahlte Parkos-Buchung (Portal) mit gebuchter Leistung
insert into public.bookings (source, external_ref, customer_name, plate, start_at, end_at, parking_type, payment_status, status)
values ('parkos', 'EXTRA-1', 'Extra Test', 'M-EX 1', now() - interval '3 days', now(), 'outdoor', 'paid', 'stored')
returning id as b1 \gset
select set_config('test.b1', :'b1', false);
select id as laden from public.services where code = 'LADEN' \gset
select id as innen from public.services where code = 'AUF_INNEN' \gset
select set_config('test.laden', :'laden', false);
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099402';
select upsert_booking(jsonb_build_object('id', :'b1', 'services', jsonb_build_array('LADEN')), 'parkos');
reset role;

-- 1) Aushilfe bucht Aufbereitung innen nach (49 €); gebuchte Leistung nicht doppelt
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099401';
select public.add_extra_service(:'b1', :'innen', 49, 'Hundehaare');
do $$
begin
  perform public.add_extra_service(current_setting('test.b1')::uuid, current_setting('test.laden')::uuid, 10, null);
  raise exception 'FEHLER: gebuchte Leistung doppelt nachgebucht';
exception when raise_exception then
  if sqlerrm not like '%schon gebucht%' then raise; end if;
end;
$$;
reset role;
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'b1'), 49.00::numeric, 'offener Betrag');
select pg_temp.assert_eq((select extras_open_amount from public.booking_list where id = :'b1'), 49.00::numeric, 'offener Betrag in der Liste');
select pg_temp.assert_eq((select count(*)::int from public.tasks t join public.booking_services bs on bs.id = t.booking_service_id
  where bs.booking_id = :'b1' and bs.service_id = :'innen' and t.status = 'open'), 1, 'Aufgabe angelegt');

-- 2) Abgleich aus dem Portal (ohne die Zusatzleistung) storniert sie nicht
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099402';
select upsert_booking(jsonb_build_object('id', :'b1', 'services', jsonb_build_array('LADEN')), 'parkos');
reset role;
select pg_temp.assert_eq((select status from public.booking_services where booking_id = :'b1' and service_id = :'innen'), 'active', 'Zusatzleistung bleibt aktiv');

-- 3) Übergabe gesperrt, obwohl Parkos und bezahlt
do $$
begin
  update public.bookings set status = 'completed' where id = current_setting('test.b1')::uuid;
  raise exception 'FEHLER: Zusatzleistung unbezahlt übergeben';
exception when raise_exception then
  if sqlerrm not like 'Zahlung offen:%' then raise; end if;
end;
$$;

-- 4) Zahlung erfassen: offen 0, bezahlte Zusatzleistung lässt sich nicht stornieren
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099401';
select public.record_extra_payment(:'b1', 'cash');
do $$
begin
  perform public.cancel_extra_service((select id from public.booking_services
    where booking_id = current_setting('test.b1')::uuid and is_extra));
  raise exception 'FEHLER: bezahlte Zusatzleistung storniert';
exception when raise_exception then
  if sqlerrm not like '%schon bezahlt%' then raise; end if;
end;
$$;
reset role;
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'b1'), 0.00::numeric, 'nach Zahlung nichts offen');
select pg_temp.assert_eq((select extra_payment_method from public.booking_services where booking_id = :'b1' and is_extra), 'cash', 'Zahlungsart');

-- 5) Zweite Zusatzleistung nachbuchen und wieder stornieren
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099401';
select public.add_extra_service(:'b1', (select id from public.services where code = 'POLITUR'), 120, null) ->> 'id' as pol \gset
reset role;
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'b1'), 120.00::numeric, 'zweite offen');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099401';
select public.cancel_extra_service(:'pol');
reset role;
select pg_temp.assert_eq((select status from public.booking_services where id = :'pol'), 'cancelled', 'storniert');
select pg_temp.assert_eq((select extras_open_amount from public.bookings where id = :'b1'), 0.00::numeric, 'storniert = nichts offen');

-- 6) Jetzt geht die Übergabe
update public.bookings set status = 'completed' where id = :'b1';
select pg_temp.assert_eq((select status from public.bookings where id = :'b1'), 'completed', 'nach Zahlung übergeben');

\o
\echo '  ✓ 99_extra_services'
