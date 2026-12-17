-- =============================================================================
-- Schlüssel beim Kunden → keine Aufgaben (0.72.0)
--  * ensure_service_task legt für Buchungen mit key_with_customer keine Aufgabe an
--  * Schlüssel mitgenommen (key_with_customer false → true): offene und begonnene Aufgaben der
--    Buchung (Leistung, Laden, Tanken) werden storniert
--  * Schlüssel wieder da (true → false): Aufgaben der aktiven Leistungen werden neu angelegt
--  Shuttle-Fahrten (transport_jobs) sind keine Aufgaben und bleiben unberührt.
-- =============================================================================

create or replace function public.ensure_service_task(p_booking_service_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  rec record;
  lead_minutes integer;
begin
  select bs.id, bs.booking_id, bs.service_id, s.name, s.category, s.steps, b.end_at, b.status as booking_status, b.key_with_customer
  into rec
  from public.booking_services bs
  join public.services s on s.id = bs.service_id
  join public.bookings b on b.id = bs.booking_id
  where bs.id = p_booking_service_id and bs.status = 'active';

  -- Schlüssel beim Kunden: kein Zugriff aufs Fahrzeug, keine Aufgaben (seit 0.72.0)
  if not found or rec.booking_status in ('completed', 'cancelled') or rec.key_with_customer then
    return;
  end if;

  if exists (
    select 1 from public.tasks
    where booking_service_id = rec.id and status <> 'cancelled'
  ) then
    return;
  end if;

  lead_minutes := coalesce((public.get_setting('task_due_before_pickup_minutes') #>> '{}')::integer, 120);

  insert into public.tasks (booking_id, type, service_id, booking_service_id, title, due_at, checklist)
  values (
    rec.booking_id,
    public.task_type_for_category(rec.category),
    rec.service_id,
    rec.id,
    rec.name,
    rec.end_at - make_interval(mins => lead_minutes),
    coalesce(
      (select jsonb_agg(jsonb_build_object('label', step, 'done', false))
       from jsonb_array_elements_text(rec.steps) step),
      '[]'::jsonb
    )
  );
end;
$$;

create or replace function public.after_booking_key_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  bs record;
begin
  if new.key_with_customer and not old.key_with_customer then
    update public.tasks
    set status = 'cancelled'
    where booking_id = new.id
      and type in ('service', 'charge', 'fuel')
      and status in ('open', 'in_progress');
  elsif old.key_with_customer and not new.key_with_customer then
    for bs in select id from public.booking_services where booking_id = new.id and status = 'active' loop
      perform public.ensure_service_task(bs.id);
    end loop;
  end if;
  return null;
end;
$$;

revoke execute on function public.after_booking_key_change() from public, anon, authenticated;

drop trigger if exists bookings_key_tasks on public.bookings;
create trigger bookings_key_tasks
  after update of key_with_customer on public.bookings
  for each row execute function public.after_booking_key_change();
