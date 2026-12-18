-- Umparken mit Tausch (0.78.0): swap_vehicles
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

-- eigenes leeres Regal R25 mit drei Ebenen und ein freier Außenplatz
insert into public.locations (code, area, rack, rack_column, level, has_cover, qr_code, sort_order)
select format('R25-E%s', e), 'hall', 25, 1, e, true, format('PF-LOC:R25-E%s', e), 250 + e
from generate_series(1, 3) e;
select code as free_out from public.locations
where area = 'outdoor_b' and active and not locked and status = 'free' order by sort_order limit 1 \gset

insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000099601', 'tausch@example.com');
update public.profiles set active = true, roles = array['staff'] where id = '00000000-0000-0000-0000-000000099601';

-- X: Abholung in 2 Tagen, Y: in 6 Tagen, Z: in 4 Tagen (noch nicht geparkt)
insert into public.bookings (source, external_ref, customer_name, plate, start_at, end_at, parking_type)
values ('manual', 'SWAP-X', 'Tausch X', 'M-SW 1', now(), now() + interval '2 days', 'indoor'),
       ('manual', 'SWAP-Y', 'Tausch Y', 'M-SW 2', now(), now() + interval '6 days', 'indoor'),
       ('manual', 'SWAP-Z', 'Tausch Z', 'M-SW 3', now(), now() + interval '4 days', 'indoor');
select id as bx from public.bookings where external_ref = 'SWAP-X' \gset
select id as by from public.bookings where external_ref = 'SWAP-Y' \gset
select id as bz from public.bookings where external_ref = 'SWAP-Z' \gset
insert into public.protocols (booking_id, type, status)
select id, 'intake', 'final' from public.bookings where external_ref in ('SWAP-X', 'SWAP-Y');
select set_config('test.bx', :'bx', false), set_config('test.by', :'by', false), set_config('test.bz', :'bz', false);

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099601';

-- Falsch herum eingelagert: X (früher) oben auf E2, Y (später) unten auf E1 → Konflikt
select public.move_vehicle(:'bx', 'R25-E2');
select public.move_vehicle(:'by', 'R25-E1');
select pg_temp.assert_eq((select count(*)::int from public.check_column(25, 1)), 1, 'Konflikt vor dem Tausch');
select pg_temp.assert_eq((select count(*)::int from public.tasks where type = 'relocate' and status = 'open'
  and booking_id = :'by'), 1, 'Umsetz-Aufgabe vor dem Tausch');

-- 1) Einfacher Tausch: X auf E1, Y auf E2 – ein Aufruf, keine Zwischenschritte
select public.swap_vehicles(:'bx', :'by') as r \gset
select pg_temp.assert_eq((select code from public.locations l join public.bookings b on b.current_location_id = l.id
  where b.id = :'bx'), 'R25-E1', 'X steht auf E1');
select pg_temp.assert_eq((select code from public.locations l join public.bookings b on b.current_location_id = l.id
  where b.id = :'by'), 'R25-E2', 'Y steht auf E2');
select pg_temp.assert_eq((:'r'::jsonb ->> 'from') || '→' || (:'r'::jsonb ->> 'to'), 'R25-E2→R25-E1', 'Ergebnis X');
select pg_temp.assert_eq((:'r'::jsonb -> 'other' ->> 'from') || '→' || (:'r'::jsonb -> 'other' ->> 'to'), 'R25-E1→R25-E2', 'Ergebnis Y');
select pg_temp.assert_eq(jsonb_array_length(:'r'::jsonb -> 'warnings'), 0, 'keine Warnung nach dem Tausch');
select pg_temp.assert_eq((select count(*)::int from public.check_column(25, 1)), 0, 'Konflikt aufgelöst');
select pg_temp.assert_eq((select count(*)::int from public.tasks where type = 'relocate' and status = 'open'
  and booking_id = :'by'), 0, 'Umsetz-Aufgabe erledigt');
select pg_temp.assert_eq((select count(*)::int from public.vehicle_movements where booking_id in (:'bx', :'by')), 4,
  'je zwei Bewegungen (Einlagern + Tausch)');
select pg_temp.assert_eq((select status from public.locations where code = 'R25-E1'), 'occupied', 'E1 belegt');
select pg_temp.assert_eq((select status from public.locations where code = 'R25-E2'), 'occupied', 'E2 belegt');

-- 2) Zurücktauschen ergibt eine Warnung (Reihenfolge wieder falsch)
select pg_temp.assert_eq(jsonb_array_length(public.swap_vehicles(:'by', :'bx') -> 'warnings'), 1, 'Warnung bei falscher Reihenfolge');
select public.swap_vehicles(:'bx', :'by');

-- 3) Verdrängtes Fahrzeug auf einen anderen Platz: Y (E2) nach außen, X von E1 auf E2
select set_config('test.free_out', :'free_out', false);
select public.swap_vehicles(:'bx', :'by', :'free_out');
select pg_temp.assert_eq((select code from public.locations l join public.bookings b on b.current_location_id = l.id
  where b.id = :'by'), :'free_out', 'Y auf freiem Außenplatz');
select pg_temp.assert_eq((select status from public.locations where code = 'R25-E1'), 'free', 'E1 frei geworden');

-- 4) Ziel des verdrängten Fahrzeugs belegt → nichts passiert
do $$
begin
  -- X steht auf E2, Y außen; Z ist nicht geparkt. Tausch X↔Y mit Ziel E2 (belegt von X selbst) geht; Ziel R4-E1 (Demo) ist belegt
  perform public.swap_vehicles(current_setting('test.bx')::uuid, current_setting('test.by')::uuid, 'R4-E1');
  raise exception 'FEHLER: belegter Zielplatz erlaubt';
exception when raise_exception then
  if sqlerrm not like 'Platz R4-E1 ist belegt%' then raise; end if;
end;
$$;
select pg_temp.assert_eq((select code from public.locations l join public.bookings b on b.current_location_id = l.id
  where b.id = :'bx'), 'R25-E2', 'X unverändert nach Fehler');

-- 5) Einchecken auf belegten Platz: ohne Annahmeprotokoll abgelehnt, ohne Ziel für den anderen abgelehnt
do $$
begin
  perform public.swap_vehicles(current_setting('test.bz')::uuid, current_setting('test.by')::uuid, 'R25-E1');
  raise exception 'FEHLER: Einchecken ohne Annahmeprotokoll';
exception when raise_exception then
  if sqlerrm not like 'Parken von M-SW 3 erst nach%' then raise; end if;
end;
$$;
reset role;
insert into public.protocols (booking_id, type, status) values (:'bz', 'intake', 'final');
set role authenticated;
do $$
begin
  perform public.swap_vehicles(current_setting('test.bz')::uuid, current_setting('test.by')::uuid);
  raise exception 'FEHLER: Tausch ohne Platz für das verdrängte Fahrzeug';
exception when raise_exception then
  if sqlerrm <> 'Neuen Platz für M-SW 2 wählen' then raise; end if;
end;
$$;
-- Z kommt auf den Außenplatz von Y, Y wandert auf R25-E1 unter X (6 Tage unter 2 Tagen → Warnung)
select pg_temp.assert_eq(jsonb_array_length(public.swap_vehicles(:'bz', :'by', 'R25-E1') -> 'warnings'), 1, 'Einchecken mit Tausch');
select pg_temp.assert_eq((select status from public.bookings where id = :'bz'), 'stored', 'Z eingelagert');
select pg_temp.assert_eq((select code from public.locations l join public.bookings b on b.current_location_id = l.id
  where b.id = :'bz'), :'free_out', 'Z auf dem Außenplatz');

-- 6) Fremdes Fahrzeug darunter blockiert den Tausch: Y (E1) unter X (E2); Tausch X↔Z würde X über Y herausholen
do $$
begin
  perform public.swap_vehicles(current_setting('test.bx')::uuid, current_setting('test.bz')::uuid);
  raise exception 'FEHLER: Tausch über blockierter Ebene erlaubt';
exception when raise_exception then
  if sqlerrm not like 'Tausch über R25-E2 nicht möglich: darunter steht M-SW 2%' then raise; end if;
end;
$$;

-- 7) Gleiche Buchung zweimal → Fehler
do $$
begin
  perform public.swap_vehicles(current_setting('test.bx')::uuid, current_setting('test.bx')::uuid);
  raise exception 'FEHLER: Tausch mit sich selbst';
exception when raise_exception then
  if sqlerrm <> 'Zum Tauschen zwei verschiedene Fahrzeuge wählen' then raise; end if;
end;
$$;

-- Aufräumen
reset role;
delete from public.bookings where external_ref in ('SWAP-X', 'SWAP-Y', 'SWAP-Z');
update public.locations set active = false where code like 'R25-E%';
\o
\echo '  ✓ 99_swap_vehicles'
