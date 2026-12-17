-- Schlüssel beim Kunden → keine Aufgaben (0.72.0)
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

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000a7e01', 'schluessel@example.com');
update public.profiles set active = true where id = '00000000-0000-0000-0000-0000000a7e01';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000a7e01';

select public.upsert_booking(jsonb_build_object('external_ref', 'KEY-1', 'customer_name', 'Schlüssel', 'plate', 'M-KY 1',
  'start_at', now(), 'end_at', now() + interval '3 days', 'parking_type', 'outdoor', 'services', jsonb_build_array('AUF_INNEN')), 'schluesseltest') ->> 'id' as bid \gset
select count(*)::int as n_open from public.tasks where booking_id = :'bid' and status = 'open' \gset
select pg_temp.assert_eq(:n_open > 0, true, 'Aufgaben angelegt');

-- Schlüssel mitgenommen: Aufgabe storniert
update public.bookings set key_with_customer = true where id = :'bid';
select pg_temp.assert_eq((select count(*)::int from public.tasks where booking_id = :'bid' and status <> 'cancelled'), 0, 'Aufgabe storniert');

-- Nachgebuchte Leistung erzeugt keine Aufgabe
insert into public.booking_services (booking_id, service_id, price_at_booking)
select :'bid', id, 0 from public.services where code = 'AUF_AUSSEN';
select pg_temp.assert_eq((select count(*)::int from public.tasks where booking_id = :'bid' and status <> 'cancelled'), 0, 'keine neue Aufgabe');

-- Schlüssel wieder da: Aufgaben der aktiven Leistungen kommen zurück
update public.bookings set key_with_customer = false where id = :'bid';
select pg_temp.assert_eq((select count(*)::int from public.tasks where booking_id = :'bid' and status = 'open'), :n_open + 1, 'Aufgaben wieder da (plus nachgebuchte)');
reset role;
