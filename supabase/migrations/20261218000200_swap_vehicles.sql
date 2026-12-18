-- Umparken mit Tausch (0.78.0)
--   Steht auf dem Zielplatz schon ein Fahrzeug, wird es in derselben Aktion mit umgeparkt:
--   standardmäßig auf den Platz, den das erste Fahrzeug frei macht (Tausch), sonst auf einen
--   anderen freien Platz. Beide Bewegungen werden gemeinsam gespeichert – entweder beide oder keine.
--   Typischer Fall: E1 steht mit späterer Abholung unter E2 → Tauschen statt drei Einzelschritte
--   über einen Zwischenplatz. Die Hallenregeln (von unten auslagern, von oben einlagern) gelten
--   nur gegenüber anderen Fahrzeugen; die Reihenfolge zwischen den beiden getauschten Fahrzeugen
--   regelt das Personal vor Ort.

create or replace function public.swap_vehicles(
  p_booking_id uuid,
  p_other_booking_id uuid,
  p_other_to_code text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
-- definer wie move_vehicle: nutzt interne Helfer; Zugriff wird unten geprüft
security definer
set search_path = public
as $$
declare
  a public.bookings;
  b public.bookings;
  src public.locations;   -- Platz von a (wird frei)
  dst public.locations;   -- Platz von b (Ziel von a)
  oth public.locations;   -- Ziel von b
  loc public.locations;
  v_blockers text;
  v_warnings text[] := '{}';
  v_reason text := coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Umparken (Tausch)');
  v_status text;
  c record;
begin
  if not public.is_staff() then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;
  if p_booking_id is null or p_other_booking_id is null or p_booking_id = p_other_booking_id then
    raise exception 'Zum Tauschen zwei verschiedene Fahrzeuge wählen' using errcode = 'P0001';
  end if;

  -- feste Sperrreihenfolge gegen Verklemmungen bei gleichzeitigem Tausch
  perform 1 from public.bookings where id in (p_booking_id, p_other_booking_id) order by id for update;
  select * into a from public.bookings where id = p_booking_id;
  select * into b from public.bookings where id = p_other_booking_id;
  if a.id is null or b.id is null then
    raise exception 'Buchung nicht gefunden' using errcode = 'P0002';
  end if;
  if a.status in ('completed', 'cancelled') then
    raise exception 'Buchung % ist % – keine Bewegung möglich', a.plate, a.status using errcode = 'P0001';
  end if;
  if b.status in ('completed', 'cancelled') then
    raise exception 'Buchung % ist % – keine Bewegung möglich', b.plate, b.status using errcode = 'P0001';
  end if;

  select * into src from public.locations where id = a.current_location_id;
  select * into dst from public.locations where id = b.current_location_id;
  if dst.id is null then
    raise exception '% steht auf keinem Platz – nichts zu tauschen', b.plate using errcode = 'P0001';
  end if;
  if dst.area not in ('hall', 'outdoor_a', 'outdoor_b', 'work', 'buffer') then
    raise exception '% ist kein Parkplatz', dst.code using errcode = 'P0001';
  end if;
  if dst.id = src.id then
    raise exception '% und % stehen auf demselben Platz', a.plate, b.plate using errcode = 'P0001';
  end if;

  -- Einchecken (a steht noch nirgends) nur mit abgeschlossenem Annahmeprotokoll
  if src.id is null and not exists (
    select 1 from public.protocols pr
    where pr.booking_id = a.id and pr.type = 'intake' and pr.status = 'final'
  ) then
    raise exception 'Parken von % erst nach abgeschlossenem Annahmeprotokoll', a.plate using errcode = 'P0001';
  end if;

  -- Ziel für b: angegebener Platz oder der Platz, den a frei macht
  if nullif(btrim(coalesce(p_other_to_code, '')), '') is null then
    if src.id is null then
      raise exception 'Neuen Platz für % wählen', b.plate using errcode = 'P0001';
    end if;
    oth := src;
  else
    select * into oth from public.locations
    where code = upper(btrim(p_other_to_code)) or qr_code = btrim(p_other_to_code);
    if oth.id is null then
      raise exception 'Platz „%“ unbekannt', p_other_to_code using errcode = 'P0002';
    end if;
    if oth.id = dst.id then
      raise exception '% steht bereits auf %', b.plate, dst.code using errcode = 'P0001';
    end if;
    if oth.area = 'transit' then
      raise exception '„Unterwegs“ ist kein Parkplatz' using errcode = 'P0001';
    end if;
    if oth.id is distinct from src.id and public.location_occupancy(oth.id) >= oth.capacity then
      raise exception 'Platz % ist belegt', oth.code using errcode = 'P0001';
    end if;
  end if;
  if not dst.active then
    raise exception 'Platz % ist deaktiviert', dst.code using errcode = 'P0001';
  end if;
  if not oth.active then
    raise exception 'Platz % ist deaktiviert', oth.code using errcode = 'P0001';
  end if;

  -- Hallenregeln gegenüber allen anderen Fahrzeugen: unter keinem der drei Plätze darf ein
  -- fremdes Fahrzeug stehen (sonst kommt man weder heraus noch hinein)
  foreach loc in array array[src, dst, oth] loop
    continue when loc.id is null or loc.area <> 'hall';
    select string_agg(x.plate || ' (E' || l.level || ')', ', ' order by l.level) into v_blockers
    from public.locations l
    join public.bookings x on x.current_location_id = l.id and x.status not in ('completed', 'cancelled')
    where l.area = 'hall' and l.rack = loc.rack and l.rack_column = loc.rack_column and l.level < loc.level
      and x.id not in (a.id, b.id);
    if v_blockers is not null then
      raise exception 'Tausch über % nicht möglich: darunter steht %. Zuerst umsetzen.', loc.code, v_blockers
        using errcode = 'P0001';
    end if;
  end loop;

  -- Beide Bewegungen gemeinsam (Ortsstatus, Schlüsselfach und Umsetz-Aufgaben ziehen die Trigger nach)
  insert into public.vehicle_movements (booking_id, from_location_id, to_location_id, reason)
  values (b.id, dst.id, oth.id, v_reason),
         (a.id, src.id, dst.id, v_reason);

  -- Status-Flow wie move_vehicle
  for c in select * from (values (a.id, a.status, dst.area), (b.id, b.status, oth.area)) v(id, status, area) loop
    v_status := case
      when c.area in ('hall', 'outdoor_a', 'outdoor_b') and c.status in ('booked', 'arrived', 'in_transit') then 'stored'
      when c.area in ('work', 'buffer') and c.status in ('booked', 'in_transit') then 'arrived'
      else c.status
    end;
    if v_status is distinct from c.status then
      update public.bookings set status = v_status where id = c.id;
      perform public.refresh_booking_readiness(c.id);
    end if;
  end loop;

  -- Reihenfolge danach noch falsch? (Umsetz-Aufgabe legt der Trigger an)
  for c in
    select distinct l.rack, l.rack_column from public.locations l
    where l.id in (dst.id, oth.id) and l.area = 'hall'
  loop
    if exists (
      select 1 from public.check_column(c.rack, c.rack_column) k
      where k.blocker_booking_id in (a.id, b.id) or k.blocked_booking_id in (a.id, b.id)
    ) then
      v_warnings := v_warnings || format('Reihenfolge in Spalte R%s verletzt – Umsetz-Aufgabe wird angelegt.', c.rack);
    end if;
  end loop;

  return jsonb_build_object(
    'from', src.code,
    'to', dst.code,
    'status', (select status from public.bookings where id = a.id),
    'warnings', to_jsonb(v_warnings),
    'other', jsonb_build_object(
      'booking_id', b.id,
      'plate', b.plate,
      'from', dst.code,
      'to', oth.code,
      'status', (select status from public.bookings where id = b.id)
    )
  );
end;
$$;

revoke execute on function public.swap_vehicles(uuid, uuid, text, text) from public, anon;
grant execute on function public.swap_vehicles(uuid, uuid, text, text) to authenticated;

comment on function public.swap_vehicles(uuid, uuid, text, text) is
  'Umparken mit Tausch: Fahrzeug 1 auf den Platz von Fahrzeug 2, Fahrzeug 2 auf p_other_to_code (Standard: frei gewordener Platz). Beide Bewegungen atomar.';
