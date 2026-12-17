-- Halle und Außenfläche umstellen (0.21.0, Bodenplätze 0.57.0): set_hall_layout/set_outdoor_layout legen Plätze an,
-- (de)aktivieren sie und schützen belegte bzw. reservierte Plätze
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

-- Liefert die Fehlermeldung eines Aufrufs (null, wenn er durchläuft)
create or replace function pg_temp.error_of(p_sql text)
returns text language plpgsql as $$
begin
  execute p_sql;
  return null;
exception when others then
  return sqlerrm;
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 'halle-admin@example.com'),
  ('00000000-0000-0000-0000-0000000000a8', 'halle-personal@example.com');
update public.profiles set active = true, role = 'admin' where id = '00000000-0000-0000-0000-0000000000a7';
update public.profiles set active = true, role = 'staff' where id = '00000000-0000-0000-0000-0000000000a8';
set role authenticated;

-- Personal darf nicht umstellen
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a8';
select pg_temp.assert_eq(pg_temp.error_of('select public.set_hall_layout(4, 2)'), 'Nur Admins können die Halle umstellen',
  'Personal darf die Halle nicht umstellen');

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a7';
select pg_temp.assert_eq(pg_temp.error_of('select public.set_hall_layout(4, 9)'), 'Ebenen: 1 bis 5 erlaubt', 'Ebenen begrenzt');

-- Belegte Bodenplätze (Demo-Daten R5–R8) verhindern das Weglassen der Bodenplätze, nichts wird geändert
select pg_temp.assert_eq(pg_temp.error_of('select public.set_hall_layout(4, 2)') like 'Erst umsetzen bzw. freigeben: %', true,
  'belegte Plätze sperren die Umstellung');
select pg_temp.assert_eq((select count(*)::int from public.location_board where area = 'hall'), 12, 'Halle unverändert 4 × 2 + 4');
select pg_temp.assert_eq(pg_temp.error_of('select public.set_hall_layout(0, 2, 0)'), 'Regale und Bodenplätze zusammen: 1 bis 30',
  'leere Halle abgelehnt');

-- Vergrößern auf 9 × 4 (Bodenplätze werden Regale): 24 neue Plätze, alle aktiv und im Lageplan
select pg_temp.assert_eq(public.set_hall_layout(9, 4) ->> 'created', '24', '24 Plätze angelegt');
select pg_temp.assert_eq((select count(*)::int from public.location_board where area = 'hall'), 36, 'Halle 9 × 4');
select pg_temp.assert_eq((select qr_code from public.locations where code = 'R9-E4'), 'PF-LOC:R9-E4', 'QR-Code für neuen Platz');

-- Zurück auf 4 × 2 + 4 Boden: neue Plätze werden deaktiviert, nicht gelöscht
select pg_temp.assert_eq(public.set_hall_layout(4, 2, 4) ->> 'deactivated', '24', '24 Plätze deaktiviert');
select pg_temp.assert_eq((select count(*)::int from public.locations where area = 'hall' and rack <= 9), 36, 'Plätze bleiben gespeichert');
select pg_temp.assert_eq((select count(*)::int from public.location_board where area = 'hall'), 12, 'Lageplan zeigt 4 × 2 + 4');
-- Buchung mit abgeschlossenem Annahmeprotokoll, damit die Platzprüfung greift (0.45.0)
select public.upsert_booking(jsonb_build_object('external_ref', 'L-1', 'customer_name', 'Layout', 'plate', 'M-LY 1',
  'start_at', now(), 'end_at', now() + interval '3 days', 'parking_type', 'indoor'), 'layouttest') ->> 'id' as lyb \gset
insert into public.protocols (booking_id, type, status) values (:'lyb', 'intake', 'final');
select pg_temp.assert_eq(pg_temp.error_of(
  format('select public.move_vehicle(%L, ''R9-E1'')', :'lyb')),
  'Platz R9-E1 ist deaktiviert', 'deaktivierter Platz nicht belegbar');

-- Erneut vergrößern aktiviert die vorhandenen Plätze wieder
select pg_temp.assert_eq(public.set_hall_layout(9, 4) - 'racks' - 'levels' - 'floor', '{"created": 0, "activated": 24, "deactivated": 0}'::jsonb,
  'vorhandene Plätze reaktiviert');
select public.set_hall_layout(4, 2, 4);

-- Bodenplätze dazu: R9-E1 gibt es schon (reaktiviert), R10-E1 ist neu; nur Ebene 1
select pg_temp.assert_eq(public.set_hall_layout(4, 2, 6) - 'racks' - 'levels' - 'floor', '{"created": 1, "activated": 1, "deactivated": 0}'::jsonb,
  'zwei Bodenplätze dazu');
select pg_temp.assert_eq((select string_agg(code, ',' order by rack) from public.location_board where area = 'hall' and rack > 8), 'R9-E1,R10-E1',
  'Bodenplätze nur mit Ebene 1');
select public.set_hall_layout(4, 2, 4);

-- ---------------------------------------------------------------------------
-- Außenfläche
-- ---------------------------------------------------------------------------
select pg_temp.assert_eq(pg_temp.error_of('select public.set_outdoor_layout(''hall'', 2, 24)'), 'Unbekannter Außenbereich hall',
  'nur Außen A/B');
select pg_temp.assert_eq(pg_temp.error_of('select public.set_outdoor_layout(''outdoor_b'', 10, 24)'), 'Reihen: 1 bis 9 erlaubt',
  'Reihen begrenzt');

-- Vergrößern: Reihe B3 mit 30 Plätzen, B1/B2 je 6 Plätze mehr
select pg_temp.assert_eq(public.set_outdoor_layout('outdoor_b', 3, 30) ->> 'created', '42', '42 Außenplätze angelegt');
select pg_temp.assert_eq((select count(*)::int from public.location_board where area = 'outdoor_b'), 90, 'Außen B 3 × 30');
select pg_temp.assert_eq((select has_cover::text || ' ' || qr_code from public.locations where code = 'N3-30'), 'false PF-LOC:N3-30',
  'neuer Platz ohne Plane mit QR-Code');
select pg_temp.assert_eq((select has_cover from public.locations where code = 'H1-01'), true, 'Außen A unverändert mit Plane');

-- Reservierter Platz sperrt das Verkleinern
reset role;
update public.locations set status = 'reserved' where code = 'N3-30';
set role authenticated;
select pg_temp.assert_eq(pg_temp.error_of('select public.set_outdoor_layout(''outdoor_b'', 2, 24)') like '%N3-30 (reserviert)%', true,
  'reservierter Platz sperrt die Umstellung');
reset role;
update public.locations set status = 'free' where code = 'N3-30';
set role authenticated;

select pg_temp.assert_eq(public.set_outdoor_layout('outdoor_b', 2, 24) ->> 'deactivated', '42', '42 Außenplätze deaktiviert');
select pg_temp.assert_eq((select count(*)::int from public.location_board where area = 'outdoor_b'), 48, 'Außen B wieder 2 × 24');

reset role;
\o
\echo '  ✓ 70_site_layout'
