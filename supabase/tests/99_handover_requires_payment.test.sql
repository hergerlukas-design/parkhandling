-- Übergabe nur bezahlt (0.63.0)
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
  ('00000000-0000-0000-0000-000000099301', 'admin-zahlung@example.com'),
  ('00000000-0000-0000-0000-000000099302', 'aushilfe-zahlung@example.com');
update public.profiles set active = true, roles = array['admin'] where id = '00000000-0000-0000-0000-000000099301';
update public.profiles set active = true, roles = array['helper'], access_until = now() + interval '1 hour'
where id = '00000000-0000-0000-0000-000000099302';

insert into public.bookings (source, external_ref, customer_name, plate, start_at, end_at, parking_type, payment_status, status)
values ('manual', 'PAY-1', 'Zahl Test', 'M-PY 1', now() - interval '3 days', now(), 'outdoor', 'open', 'stored')
returning id as b1 \gset
insert into public.bookings (source, external_ref, customer_name, plate, start_at, end_at, parking_type, payment_status, status)
values ('manual', 'PAY-2', 'Zahl Test 2', 'M-PY 2', now() - interval '3 days', now(), 'outdoor', 'partial', 'stored')
returning id as b2 \gset
insert into public.bookings (source, external_ref, customer_name, plate, start_at, end_at, parking_type, payment_status, status)
values ('parkos', 'PAY-3', 'Zahl Test 3', 'M-PY 3', now() - interval '3 days', now(), 'outdoor', 'open', 'stored')
returning id as b3 \gset
select set_config('test.b1', :'b1', false);
select set_config('test.b2', :'b2', false);

-- 1) Offen: Buchung lässt sich nicht abschließen
do $$
begin
  update public.bookings set status = 'completed' where id = current_setting('test.b1')::uuid;
  raise exception 'FEHLER: unbezahlt abgeschlossen';
exception when raise_exception then
  if sqlerrm not like 'Zahlung offen:%' then raise; end if;
end;
$$;

-- 2) Offen: Rückgabeprotokoll lässt sich nicht abschließen
insert into public.protocols (booking_id, type, inspector_name, location_text, condition_recorded)
values (:'b1', 'handover', 'Test', 'Hof', false) returning id as p1 \gset
select set_config('test.p1', :'p1', false);
do $$
begin
  update public.protocols set status = 'final' where id = current_setting('test.p1')::uuid;
  raise exception 'FEHLER: Rückgabe unbezahlt abgeschlossen';
exception when raise_exception then
  if sqlerrm not like 'Zahlung offen:%' then raise; end if;
end;
$$;

-- 3) Parkos ausgenommen
update public.bookings set status = 'completed' where id = :'b3';
select pg_temp.assert_eq((select status from public.bookings where id = :'b3'), 'completed', 'Parkos ohne Sperre');

-- 4) Aushilfe erfasst die Zahlung, danach geht der Abschluss
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099302';
select public.record_booking_payment(:'b1', 'cash', 64.00);
do $$
begin
  perform public.allow_unpaid_handover(current_setting('test.b2')::uuid, 'Rechnung');
  raise exception 'FEHLER: Aushilfe darf nicht freigeben';
exception when insufficient_privilege then null;
end;
$$;
reset role;
select pg_temp.assert_eq((select payment_status || '/' || payment_method || '/' || paid_amount from public.bookings where id = :'b1'),
  'paid/cash/64.00', 'Zahlung erfasst');
update public.protocols set status = 'final' where id = :'p1';
update public.bookings set status = 'completed' where id = :'b1';
select pg_temp.assert_eq((select status from public.bookings where id = :'b1'), 'completed', 'bezahlt abgeschlossen');

-- 5) Teilweise: Admin gibt mit Begründung frei
do $$
begin
  update public.bookings set status = 'completed' where id = current_setting('test.b2')::uuid;
  raise exception 'FEHLER: teilweise bezahlt abgeschlossen';
exception when raise_exception then
  if sqlerrm not like 'Zahlung offen:%' then raise; end if;
end;
$$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000099301';
do $$
begin
  perform public.allow_unpaid_handover(current_setting('test.b2')::uuid, '  ');
  raise exception 'FEHLER: Freigabe ohne Begründung';
exception when invalid_parameter_value then null;
end;
$$;
select public.allow_unpaid_handover(:'b2', 'Firmenkunde zahlt per Rechnung');
reset role;
select pg_temp.assert_eq((select payment_override_reason from public.bookings where id = :'b2'), 'Firmenkunde zahlt per Rechnung', 'Begründung gespeichert');
update public.bookings set status = 'completed' where id = :'b2';
select pg_temp.assert_eq((select status from public.bookings where id = :'b2'), 'completed', 'mit Freigabe abgeschlossen');

\o
\echo '  ✓ 99_handover_requires_payment'
