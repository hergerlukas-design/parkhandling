-- Zahlung, Bestätigungsmail und Notizen aus dem Rechner (0.54.0)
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

set role service_role;
set request.jwt.claim.role = 'service_role';

create temp table p1 as select jsonb_build_object(
  'source', 'carhandling', 'external_ref', 'PH301201-OEC-SH-001', 'event', 'change', 'tariff_code', 'economy',
  'raw', jsonb_build_object('booking_ref', 'PH301201-OEC-SH-001'),
  'booking', jsonb_build_object('customer_name', 'Zahl Test', 'plate', 'M-ZT 1',
    'start_at', '2030-12-01T09:00:00Z', 'end_at', '2030-12-07T11:00:00Z', 'price_total', 64,
    'payment_status', 'paid', 'notes', 'Kindersitz bitte'),
  'payment', jsonb_build_object('payment_method', 'card', 'paid_amount', 64, 'paid_at', '2030-11-20T10:00:00Z',
    'confirmation_sent_at', null, 'staff_note', null)) as p;

-- 1) Neu: Zahlungsfelder und Notiz übernommen
select public.sync_external_booking((select p from p1)) as r1 \gset
select (:'r1'::jsonb) ->> 'booking_id' as bid \gset
select pg_temp.assert_eq((select payment_method from public.bookings where id = :'bid'), 'card', 'Zahlungsart');
select pg_temp.assert_eq((select paid_amount from public.bookings where id = :'bid'), 64.00::numeric, 'Betrag');
select pg_temp.assert_eq((select paid_at from public.bookings where id = :'bid'), '2030-11-20T10:00:00Z'::timestamptz, 'Zahlungsdatum');
select pg_temp.assert_eq((select notes from public.bookings where id = :'bid'), 'Kindersitz bitte', 'Notiz');
select pg_temp.assert_eq((select external_notes from public.bookings where id = :'bid'), 'Kindersitz bitte', 'Notiz aus dem Rechner gemerkt');

-- 2) Gleicher Aufruf: unverändert
select pg_temp.assert_eq((public.sync_external_booking((select p from p1))) ->> 'status', 'unchanged', 'Wiederholung unverändert');

-- 3) Nur Mail gesendet und interne Notiz geändert → aktualisiert
update p1 set p = jsonb_set(jsonb_set(p, '{payment,confirmation_sent_at}', '"2030-11-20T10:01:00Z"'), '{payment,staff_note}', '"Fach 12"');
select pg_temp.assert_eq((public.sync_external_booking((select p from p1))) ->> 'status', 'updated', 'Mailstatus zählt als Änderung');
select pg_temp.assert_eq((select confirmation_sent_at from public.bookings where id = :'bid'), '2030-11-20T10:01:00Z'::timestamptz, 'Mail gesendet');
select pg_temp.assert_eq((select carhandling_note from public.bookings where id = :'bid'), 'Fach 12', 'interne Notiz');

-- 4) Kunde ändert Wunsch im Rechner, Team hat Notiz nicht angefasst → wird übernommen
update p1 set p = jsonb_set(p, '{booking,notes}', '"Zwei Kindersitze"');
select public.sync_external_booking((select p from p1));
select pg_temp.assert_eq((select notes from public.bookings where id = :'bid'), 'Zwei Kindersitze', 'unveränderte Notiz folgt dem Rechner');

-- 5) Team ändert die Notiz → nächster Sync überschreibt sie nicht mehr
update public.bookings set notes = 'Zwei Kindersitze. Kunde ruft vorher an.' where id = :'bid';
update p1 set p = jsonb_set(p, '{booking,notes}', '"Zwei Kindersitze, Dachbox"');
select public.sync_external_booking((select p from p1));
select pg_temp.assert_eq((select notes from public.bookings where id = :'bid'), 'Zwei Kindersitze. Kunde ruft vorher an.', 'Team-Notiz bleibt');
select pg_temp.assert_eq((select external_notes from public.bookings where id = :'bid'), 'Zwei Kindersitze, Dachbox', 'Rechner-Text trotzdem sichtbar');

-- 6) Ohne payment-Block bleiben die Felder unverändert
select public.sync_external_booking((select p - 'payment' from p1));
select pg_temp.assert_eq((select payment_method from public.bookings where id = :'bid'), 'card', 'Zahlungsart bleibt');

-- 7) Von Hand erfasste Zahlung (PayPal) wird von leeren Rechner-Feldern nicht gelöscht
update public.bookings set payment_method = 'paypal' where id = :'bid';
update p1 set p = jsonb_set(jsonb_set(p, '{payment,payment_method}', 'null'), '{payment,paid_amount}', 'null');
select public.sync_external_booking((select p from p1));
select pg_temp.assert_eq((select payment_method from public.bookings where id = :'bid'), 'paypal', 'PayPal von Hand bleibt');
select pg_temp.assert_eq((select paid_amount from public.bookings where id = :'bid'), 64.00::numeric, 'Betrag bleibt');

reset role;
reset request.jwt.claim.role;
\o
\echo '  ✓ 99_payment_notes'
