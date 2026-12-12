-- Parkos-Buchungen über den Rechner: keine Doppel, Zahlung aus der Notiz (0.55.0)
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

select pg_temp.assert_eq(public.parkos_ref_from_text('Parkos #d8543gb · überdacht'), 'D8543GB', 'Parkos-Nummer aus der Notiz');
select pg_temp.assert_eq(public.parkos_ref_from_text('Kindersitz bitte'), null::text, 'ohne Parkos-Nummer');
select pg_temp.assert_eq(public.paid_via_portal('on_arrival', 'Parkos #X · Bei Parkos vorausbezahlt'), true, 'vorausbezahlt');
select pg_temp.assert_eq(public.paid_via_portal('on_arrival', 'Parkos #X · Bei Ankunft kassieren: 270 €'), false, 'vor Ort kassieren');

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000c7a1', 'parkos-rechner@example.com');
update public.profiles set active = true where id = '00000000-0000-0000-0000-00000000c7a1';

-- A) Erst Parkos-Mail, dann Rechner → die Mail-Buchung wird zur Rechner-Buchung, kein Doppel
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000c7a1';
create temp table mail as select jsonb_build_object(
  'source', 'parkos', 'mail_type', 'new', 'raw_text', 'x', 'external_ref', 'PKA1', 'flags', '[]'::jsonb,
  'portal_payout', 48.5,
  'booking', jsonb_build_object('external_ref', 'PKA1', 'customer_name', 'Parkos Erst', 'plate', 'M-PA 1',
    'start_at', '2030-12-01T09:00:00+01:00', 'end_at', '2030-12-05T19:00:00+01:00',
    'parking_type', 'outdoor', 'return_mode', 'shuttle')) as p;
grant select on mail to service_role;
select (public.import_booking_mail((select p from mail)) ->> 'booking_id') as pa \gset
reset role;

set role service_role;
set request.jwt.claim.role = 'service_role';
select public.sync_external_booking(jsonb_build_object(
  'source', 'carhandling', 'external_ref', 'PH301201-OEC-SH-009', 'event', 'change', 'tariff_code', 'economy',
  'raw', '{}'::jsonb,
  'booking', jsonb_build_object('customer_name', 'Parkos Erst', 'plate', 'M PA 1',
    'start_at', '2030-12-01T08:00:00Z', 'end_at', '2030-12-05T18:00:00Z', 'price_total', 55,
    'notes', E'Parkos #pka1 · nicht überdacht\nÜbernommen aus dem CarHandling-Buchungsbackend'),
  'payment', jsonb_build_object('payment_method', 'parkos', 'paid_amount', 55,
    'staff_note', 'Parkos #PKA1 · Bei Parkos vorausbezahlt'))) as ra \gset
select pg_temp.assert_eq((:'ra'::jsonb) ->> 'booking_id', :'pa', 'gleiche Buchung wie aus der Mail');
select pg_temp.assert_eq((:'ra'::jsonb) ->> 'status', 'updated', 'als Änderung protokolliert');
select pg_temp.assert_eq((select count(*)::int from public.bookings where customer_name = 'Parkos Erst'), 1, 'kein Doppel');
select pg_temp.assert_eq((select source || '|' || external_ref || '|' || portal_ref from public.bookings where id = :'pa'),
  'carhandling|PH301201-OEC-SH-009|PKA1', 'Quelle, Buchungsnummer und Parkos-Nummer');
select pg_temp.assert_eq((select payment_status::text from public.bookings where id = :'pa'), 'paid', 'bei Parkos vorausbezahlt');
select pg_temp.assert_eq((select portal_payout from public.bookings where id = :'pa'), 48.50::numeric, 'Auszahlung bleibt');
select pg_temp.assert_eq((select notes from public.bookings where id = :'pa') like 'Parkos #pka1%', true, 'Notiz aus dem Rechner');

-- Wiederholter Sync → unverändert, weiterhin eine Buchung
select pg_temp.assert_eq((public.sync_external_booking(jsonb_build_object(
  'source', 'carhandling', 'external_ref', 'PH301201-OEC-SH-009', 'event', 'change', 'tariff_code', 'economy',
  'raw', '{}'::jsonb,
  'booking', jsonb_build_object('customer_name', 'Parkos Erst', 'plate', 'M PA 1',
    'start_at', '2030-12-01T08:00:00Z', 'end_at', '2030-12-05T18:00:00Z', 'price_total', 55,
    'notes', E'Parkos #pka1 · nicht überdacht\nÜbernommen aus dem CarHandling-Buchungsbackend'),
  'payment', jsonb_build_object('payment_method', 'parkos', 'paid_amount', 55,
    'staff_note', 'Parkos #PKA1 · Bei Parkos vorausbezahlt')))) ->> 'status', 'unchanged', 'Wiederholung unverändert');

-- B) Erst Rechner (vor Ort kassieren), dann Parkos-Mail → keine zweite Buchung
select public.sync_external_booking(jsonb_build_object(
  'source', 'carhandling', 'external_ref', 'PH301210-IB-SH-001', 'event', 'change', 'tariff_code', 'business',
  'raw', '{}'::jsonb,
  'booking', jsonb_build_object('customer_name', 'Rechner Erst', 'plate', 'FT SN 1',
    'start_at', '2030-12-10T08:00:00Z', 'end_at', '2030-12-20T18:00:00Z', 'price_total', 270,
    'notes', 'Parkos #PKB2 · überdacht'),
  'payment', jsonb_build_object('payment_method', 'on_arrival',
    'staff_note', 'Parkos #PKB2 · Bei Ankunft kassieren: 270 €'))) as rb \gset
select (:'rb'::jsonb) ->> 'booking_id' as cb \gset
select pg_temp.assert_eq((select payment_status::text from public.bookings where id = :'cb'), 'open', 'vor Ort kassieren bleibt offen');
select pg_temp.assert_eq((select portal_ref from public.bookings where id = :'cb'), 'PKB2', 'Parkos-Nummer gemerkt');
reset role;
reset request.jwt.claim.role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000c7a1';
select public.import_booking_mail(jsonb_set(jsonb_set(jsonb_set((select p from mail), '{external_ref}', '"PKB2"'),
  '{booking,external_ref}', '"pkb2"'), '{portal_payout}', '230')) as mb \gset
select pg_temp.assert_eq((:'mb'::jsonb) ->> 'status', 'unchanged', 'Mail legt nichts an');
select pg_temp.assert_eq((:'mb'::jsonb) ->> 'booking_id', :'cb', 'Mail an der Rechner-Buchung');
select pg_temp.assert_eq((select count(*)::int from public.bookings where source = 'parkos' and upper(external_ref) = 'PKB2'), 0, 'kein Doppel');
select pg_temp.assert_eq((select portal_payout from public.bookings where id = :'cb'), 230.00::numeric, 'Auszahlung aus der Mail');

-- Stornomail zu einer Rechner-Buchung → zur Prüfung an der Rechner-Buchung
select public.import_booking_mail(jsonb_set(jsonb_set(jsonb_set((select p from mail), '{external_ref}', '"PKB2"'),
  '{booking,external_ref}', '"PKB2"'), '{mail_type}', '"cancel"')) as mc \gset
select pg_temp.assert_eq((:'mc'::jsonb) ->> 'status', 'needs_review', 'Storno zur Prüfung');
select pg_temp.assert_eq((:'mc'::jsonb) ->> 'booking_id', :'cb', 'Storno an der Rechner-Buchung');
select pg_temp.assert_eq((:'mc'::jsonb) ->> 'error' like '%PH301210-IB-SH-001%', true, 'Buchungsnummer genannt');

reset role;
reset request.jwt.claim.sub;
\o
\echo '  ✓ 99_parkos_via_rechner'
