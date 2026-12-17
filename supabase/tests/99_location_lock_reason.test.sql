-- Grund für die Sperre (0.62.0)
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

insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000099201', 'personal-grund@example.com');
update public.profiles set active = true, roles = array['staff'] where id = '00000000-0000-0000-0000-000000099201';

insert into public.locations (code, area, rack, rack_column, level, has_cover, qr_code, sort_order)
values ('GRUND-1', 'hall', 98, 1, 1, true, 'PF-LOC:GRUND-1', 981)
returning id as loc \gset

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099201';

-- mit Grund (Leerzeichen werden entfernt)
select pg_temp.assert_eq(public.set_location_locked(:'loc', true, '  Wasserschaden ') ->> 'reason', 'Wasserschaden', 'Grund zurück');
select pg_temp.assert_eq((select locked_reason from public.location_board where id = :'loc'), 'Wasserschaden', 'Board zeigt Grund');

-- Freigeben löscht den Grund
select public.set_location_locked(:'loc', false, 'egal');
select pg_temp.assert_eq((select locked_reason from public.location_board where id = :'loc'), null::text, 'Grund gelöscht');

-- ohne Grund (leer bzw. alte Form mit zwei Argumenten)
select public.set_location_locked(:'loc', true, '   ');
select pg_temp.assert_eq((select locked_reason from public.location_board where id = :'loc'), null::text, 'leerer Grund = kein Grund');
select public.set_location_locked(:'loc', false);
select public.set_location_locked(:'loc', true);
select pg_temp.assert_eq((select locked from public.location_board where id = :'loc'), true, 'alte Form sperrt');
select pg_temp.assert_eq((select locked_reason from public.location_board where id = :'loc'), null::text, 'alte Form ohne Grund');
select public.set_location_locked(:'loc', false);
reset role;
update public.locations set active = false where id = :'loc';

\o
\echo '  ✓ 99_location_lock_reason'
