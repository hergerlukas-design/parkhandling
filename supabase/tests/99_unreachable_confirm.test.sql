-- Nicht erreichbare Hallenplätze mit Bestätigung (0.78.0)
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

insert into public.locations (code, area, rack, rack_column, level, has_cover, qr_code, sort_order)
select format('R24-E%s', e), 'hall', 24, 1, e, true, format('PF-LOC:R24-E%s', e), 240 + e
from generate_series(1, 2) e;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000099801', 'bestaetigt@example.com');
update public.profiles set active = true, roles = array['staff'] where id = '00000000-0000-0000-0000-000000099801';

insert into public.bookings (source, external_ref, customer_name, plate, start_at, end_at, parking_type)
values ('manual', 'CONF-1', 'Unten', 'M-CF 1', now(), now() + interval '5 days', 'indoor'),
       ('manual', 'CONF-2', 'Oben', 'M-CF 2', now(), now() + interval '2 days', 'indoor');
select id as b1 from public.bookings where external_ref = 'CONF-1' \gset
select id as b2 from public.bookings where external_ref = 'CONF-2' \gset
insert into public.protocols (booking_id, type, status) select id, 'intake', 'final' from public.bookings where external_ref like 'CONF-%';
select set_config('test.b2', :'b2', false);

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099801';

select public.move_vehicle(:'b1', 'R24-E1');

-- 1) Ohne Bestätigung: abgelehnt, mit Hinweis „confirm“ für die App
do $$
declare v_hint text;
begin
  perform public.move_vehicle(current_setting('test.b2')::uuid, 'R24-E2');
  raise exception 'FEHLER: ohne Bestätigung erlaubt';
exception when raise_exception then
  get stacked diagnostics v_hint = pg_exception_hint;
  if sqlerrm not like '%nur mit Umsetzen erreichbar%' or v_hint <> 'confirm' then raise; end if;
end;
$$;

-- 2) Mit Bestätigung: geparkt, Warnung
select public.move_vehicle(:'b2', 'R24-E2', 'Einlagern', null, true) as r \gset
select pg_temp.assert_eq((select code from public.locations l join public.bookings b on b.current_location_id = l.id where b.id = :'b2'), 'R24-E2', 'oben geparkt');
select pg_temp.assert_eq((:'r'::jsonb -> 'warnings' ->> 0) like 'Auf R24-E2 geparkt, obwohl darunter M-CF 1%', true, 'Warnung');

-- 3) Auslagern von oben ebenso nur mit Bestätigung
do $$
declare v_hint text;
begin
  perform public.move_vehicle(current_setting('test.b2')::uuid, 'W-UEB');
  raise exception 'FEHLER: Auslagern ohne Bestätigung';
exception when raise_exception then
  get stacked diagnostics v_hint = pg_exception_hint;
  if sqlerrm not like 'Auslagern von R24-E2 nicht möglich%' or v_hint <> 'confirm' then raise; end if;
end;
$$;
select public.move_vehicle(:'b2', 'W-UEB', 'Übergabe vorbereiten', null, true);
select pg_temp.assert_eq((select code from public.locations l join public.bookings b on b.current_location_id = l.id where b.id = :'b2'), 'W-UEB', 'ausgelagert');

-- 4) Alter Aufruf mit drei Argumenten funktioniert weiter
select public.move_vehicle(:'b2', 'R24-E2', 'Einlagern', null, true);
select public.move_vehicle(:'b1', 'W-UEB', 'Übergabe vorbereiten');
select pg_temp.assert_eq((select code from public.locations l join public.bookings b on b.current_location_id = l.id where b.id = :'b1'), 'W-UEB', 'drei Argumente');

reset role;
delete from public.bookings where external_ref like 'CONF-%';
update public.locations set active = false where code like 'R24-E%';
\o
\echo '  ✓ 99_unreachable_confirm'
