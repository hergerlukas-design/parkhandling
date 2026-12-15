-- Plätze von Hand sperren (0.58.0)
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
  ('00000000-0000-0000-0000-000000099101', 'personal-lock@example.com'),
  ('00000000-0000-0000-0000-000000099102', 'fahrer-lock@example.com');
update public.profiles set active = true, roles = array['staff'] where id = '00000000-0000-0000-0000-000000099101';
update public.profiles set active = true, roles = array['driver'] where id = '00000000-0000-0000-0000-000000099102';

-- eigener leerer Hallenplatz R27-E1 (frühere Tests lassen die Halle voll stehen)
insert into public.locations (code, area, rack, rack_column, level, has_cover, qr_code, sort_order)
values ('R27-E1', 'hall', 27, 1, 1, true, 'PF-LOC:R27-E1', 271)
returning id as loc, code as loc_code \gset
select id as out_loc from public.locations
where area = 'outdoor_a' and active and status = 'free' order by sort_order limit 1 \gset
select set_config('test.loc_code', :'loc_code', false);

insert into public.bookings (source, external_ref, customer_name, plate, start_at, end_at, parking_type)
values ('manual', 'LOCK-1', 'Sperr Test', 'M-LK 1', now(), now() + interval '5 days', 'indoor')
returning id as b1 \gset

-- 1) Fahrer darf nicht sperren
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099102';
select set_config('test.loc', :'loc', false);
do $$
begin
  perform public.set_location_locked(current_setting('test.loc')::uuid, true);
  raise exception 'FEHLER: Fahrer darf nicht sperren';
exception when insufficient_privilege then null;
end;
$$;

-- 2) Personal sperrt den Hallenplatz
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099101';
select pg_temp.assert_eq((public.set_location_locked(:'loc', true) ->> 'locked')::boolean, true, 'gesperrt');
select pg_temp.assert_eq((select locked from public.location_board where id = :'loc'), true, 'Board zeigt gesperrt');
select pg_temp.assert_eq((select status from public.location_board where id = :'loc'), 'blocked', 'Status blocked');
reset role;

select pg_temp.assert_eq((select count(*)::int from public.suggest_hall_location(:'b1') where code = :'loc_code'), 0, 'kein Vorschlag auf gesperrtem Platz');

-- 3) Einparken auf gesperrtem Platz wird abgelehnt
select set_config('test.b1', :'b1', false);
do $$
begin
  update public.bookings set current_location_id = current_setting('test.loc')::uuid where id = current_setting('test.b1')::uuid;
  raise exception 'FEHLER: Einparken auf gesperrtem Platz';
exception when raise_exception then
  if sqlerrm <> format('Platz %s ist gesperrt', current_setting('test.loc_code')) then raise; end if;
end;
$$;

-- 4) Belegter Platz bleibt belegt, wenn er gesperrt wird; nach dem Auslagern gesperrt
update public.bookings set current_location_id = :'out_loc' where id = :'b1';
select public.set_location_locked(:'out_loc', true);
select pg_temp.assert_eq((select status from public.locations where id = :'out_loc'), 'occupied', 'belegt trotz Sperre');
update public.bookings set current_location_id = null where id = :'b1';
select pg_temp.assert_eq((select status from public.locations where id = :'out_loc'), 'blocked', 'nach Auslagern gesperrt');

-- 5) Entsperren gibt die Plätze wieder frei
select public.set_location_locked(:'loc', false);
select public.set_location_locked(:'out_loc', false);
select pg_temp.assert_eq((select status from public.locations where id = :'loc'), 'free', 'Hallenplatz wieder frei');
select pg_temp.assert_eq((select status from public.locations where id = :'out_loc'), 'free', 'Außenplatz wieder frei');
select pg_temp.assert_eq((select locked_by from public.locations where id = :'loc'), null::uuid, 'locked_by geleert');

-- Aufräumen
delete from public.bookings where id = :'b1';
update public.locations set active = false where id = :'loc';
\o
\echo '  ✓ 99_location_lock'
