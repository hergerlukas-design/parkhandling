-- Demo-Daten: Plausibilität (läuft als Superuser, nach den anderen Tests)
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

\ir ../demo.sql
-- zweimal ausführbar (idempotent)
\ir ../demo.sql

select pg_temp.assert_eq((select count(*)::int from public.bookings where source = 'demo'), 52, '52 Demo-Buchungen');
select pg_temp.assert_eq((select count(*)::int from public.bookings where source = 'demo' and current_location_id is not null),
  43, '43 auf dem Gelände oder unterwegs');
-- alle Buchungsstatus, Rückgabearten und Zahlungsstatus kommen vor
select pg_temp.assert_eq((select count(distinct status)::int from public.bookings where source = 'demo'), 8, 'alle 8 Status');
select pg_temp.assert_eq((select count(distinct return_mode)::int from public.bookings where source = 'demo'), 3, 'alle Rückgabearten');
select pg_temp.assert_eq((select count(distinct payment_status)::int from public.bookings where source = 'demo'), 4, 'alle Zahlungsstatus');
select pg_temp.assert_eq((select count(*)::int from public.bookings where source = 'demo' and status not in ('completed', 'cancelled')
  and (end_at at time zone 'Europe/Berlin')::date = (now() at time zone 'Europe/Berlin')::date) >= 4, true, 'mehrere Abholungen heute');
select pg_temp.assert_eq((select count(*)::int from public.protocols p join public.bookings b on b.id = p.booking_id
  where b.source = 'demo' and p.type = 'handover' and p.status = 'final'), 2, 'Rückgabeprotokolle der abgeschlossenen');
select pg_temp.assert_eq((select count(*)::int from public.bookings where source = 'demo'
  and end_at > now() + interval '15 days'), 0, 'Abholungen innerhalb von 14 Tagen');
select pg_temp.assert_eq((select count(*)::int from public.bookings where source = 'demo' and fuel_type = 'electric') > 0,
  true, 'E-Fahrzeuge vorhanden');
select pg_temp.assert_eq((select count(distinct parking_type)::int from public.bookings where source = 'demo'), 3,
  'Indoor, Außen mit und ohne Plane');
select pg_temp.assert_eq((select count(*)::int from public.bookings where source = 'demo' and status = 'ready') > 0,
  true, 'einige Fahrzeuge bereit');
-- Kennzeichenformat M-AB 1234
select pg_temp.assert_eq((select count(*)::int from public.bookings where source = 'demo'
  and plate !~ '^M-[A-Z]{2} [0-9]{4}$'), 0, 'Kennzeichenformat');
-- Keine Überbelegung
select pg_temp.assert_eq((select count(*)::int from public.locations l
  where public.location_occupancy(l.id) > l.capacity), 0, 'keine Überbelegung');
-- Halle 2: korrekte Spalten sortiert, R4 bewusst falsch
select pg_temp.assert_eq((
  select count(*)::int from public.locations lo
  join public.bookings bl on bl.current_location_id = lo.id
  join public.locations hi on hi.area = 'hall' and hi.rack = lo.rack and hi.level = lo.level + 1
  join public.bookings bh on bh.current_location_id = hi.id
  where lo.area = 'hall' and bl.end_at > bh.end_at), 1, 'genau ein Reihenfolge-Konflikt (R4)');
select pg_temp.assert_eq((select count(*)::int from public.location_board where area = 'hall'), 12,
  'Halle 2: 4 Regale × 2 Ebenen + 4 Bodenplätze');
select pg_temp.assert_eq((select count(*)::int from public.location_board where area = 'hall' and rack between 5 and 8
  and level = 1 and booking_id is not null), 4, 'Bodenplätze R5–R8 belegt');

-- Listen-View: Filterzahlen und Chips
select pg_temp.assert_eq((select count(*)::int from public.booking_list where source = 'demo'), 52, 'View liefert alle Buchungen');
select pg_temp.assert_eq((select count(*)::int from public.booking_list where source = 'demo' and open_charge_fuel_count > 0) > 0,
  true, 'Laden/Tanken offen vorhanden');
select pg_temp.assert_eq((select jsonb_array_length(task_chips) from public.booking_list where external_ref = 'DEMO-0012') >= 1,
  true, 'Leistungs-Chips vorhanden');
select pg_temp.assert_eq((select task_chips -> 0 ->> 'title' from public.booking_list where external_ref = 'DEMO-0012'),
  'Grundreinigung', 'Grundreinigung zuerst');
-- jedes angenommene Demo-Fahrzeug hat ein abgeschlossenes Annahmeprotokoll (0.78.0)
select pg_temp.assert_eq((select count(*)::int from public.bookings b where b.source = 'demo'
  and b.status not in ('booked', 'cancelled')
  and not exists (select 1 from public.protocols p where p.booking_id = b.id and p.type = 'intake' and p.status = 'final')), 0,
  'Annahmeprotokoll für alle angenommenen Demo-Fahrzeuge');

\o
\echo '  ✓ 30_demo'
