-- =============================================================================
-- Version 0.58.0: Plätze sperren (Longpress auf einen Platz in „Parkplätze“)
--   locations.locked: von Hand gesperrt, z. B. defekt oder zugestellt. Ein gesperrter Platz
--   bekommt den Status 'blocked', sobald er frei ist; damit zählt er nicht zur freien Kapazität
--   (indoor_full, area_full) und wird nicht vorgeschlagen. Ein Fahrzeug, das schon dort steht,
--   bleibt stehen; neu einparken lehnt der Trigger unten ab, egal über welchen Weg.
--   Sperren und Entsperren dürfen Admins und festes Personal (is_personnel), keine Aushilfen.
-- =============================================================================

alter table public.locations add column if not exists locked boolean not null default false;
alter table public.locations add column if not exists locked_at timestamptz;
alter table public.locations add column if not exists locked_by uuid references auth.users (id) on delete set null;

-- Ortsstatus: gesperrt wie „nur mit Umparken“ ('blocked'), solange kein Fahrzeug dort steht
create or replace function public.refresh_location_status(p_location_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  loc public.locations;
  occupied integer;
  lower_occupied boolean := false;
  next_status text;
begin
  if p_location_id is null then
    return;
  end if;

  select * into loc from public.locations where id = p_location_id for update;
  if not found then
    return;
  end if;

  occupied := public.location_occupancy(loc.id);

  if loc.area = 'hall' then
    select exists (
      select 1
      from public.locations l
      where l.area = 'hall'
        and l.rack = loc.rack
        and l.rack_column = loc.rack_column
        and l.level < loc.level
        and public.location_occupancy(l.id) > 0
    ) into lower_occupied;
  end if;

  next_status := case
    when occupied >= loc.capacity then 'occupied'
    when loc.locked then 'blocked'
    when lower_occupied then 'blocked'
    when loc.status = 'reserved' then 'reserved'
    else 'free'
  end;

  if next_status is distinct from loc.status then
    update public.locations set status = next_status where id = loc.id;
  end if;
end;
$$;

-- Board mit Sperr-Flag (Spalte hinten angehängt)
create or replace view public.location_board
with (security_invoker = true)
as
select
  l.id, l.code, l.name, l.area, l.rack, l.rack_column, l.level, l."row", l.number, l.has_cover,
  l.capacity, l.status, l.qr_code, l.active, l.sort_order,
  occ.cnt as occupancy,
  b.id as booking_id, b.plate, b.vehicle_model, b.end_at, b.status as booking_status,
  b.return_mode, b.fuel_type,
  coalesce(t.open_count, 0) as open_task_count,
  l.locked
from public.locations l
left join lateral (
  select count(*)::int as cnt from public.bookings x
  where x.current_location_id = l.id and x.status not in ('completed', 'cancelled')
) occ on true
left join lateral (
  select x.* from public.bookings x
  where x.current_location_id = l.id and x.status not in ('completed', 'cancelled')
  order by x.updated_at desc
  limit 1
) b on true
left join lateral (
  select count(*) filter (where tk.status in ('open', 'in_progress') and tk.type <> 'relocate') as open_count
  from public.tasks tk where tk.booking_id = b.id
) t on true
where l.active;

grant select on public.location_board to authenticated;
revoke all on public.location_board from anon;

-- Hallenvorschlag: gesperrte Plätze nie vorschlagen
create or replace function public.suggest_hall_location(p_booking_id uuid)
returns table (
  location_id uuid,
  code text,
  kind text,
  reason text,
  moves integer,
  score numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_end timestamptz;
begin
  select end_at into v_end from public.bookings where id = p_booking_id;
  if v_end is null then
    raise exception 'Buchung % nicht gefunden', p_booking_id using errcode = 'P0002';
  end if;

  return query
  with hall as (
    select l.id, l.code, l.rack, l.rack_column, l.level, l.status, l.locked,
           b.id as booking_id, b.plate, b.end_at
    from public.locations l
    left join public.bookings b
      on b.current_location_id = l.id and b.status not in ('completed', 'cancelled') and b.id <> p_booking_id
    where l.area = 'hall' and l.active
  ),
  candidates as (
    select h.*,
      (select count(*)::int from hall x where x.rack = h.rack and x.rack_column = h.rack_column
         and x.level < h.level and x.booking_id is not null) as below_occupied,
      (select count(*)::int from hall x where x.rack = h.rack and x.rack_column = h.rack_column
         and x.booking_id is not null) as column_occupied,
      (select min(x.end_at) from hall x where x.rack = h.rack and x.rack_column = h.rack_column
         and x.level > h.level and x.booking_id is not null) as above_min_end,
      (select x.plate || ' (' || to_char(x.end_at at time zone 'Europe/Berlin', 'DD.MM.') || ')'
         from hall x where x.rack = h.rack and x.rack_column = h.rack_column and x.level > h.level
           and x.booking_id is not null and x.end_at < v_end order by x.end_at limit 1) as above_conflict
    from hall h
    where h.booking_id is null and h.status <> 'reserved' and not h.locked
  )
  select c.id, c.code,
    case
      when c.below_occupied > 0 then 'relocate'
      when c.above_conflict is not null then 'conflict'
      else 'fits'
    end,
    case
      when c.below_occupied > 0 then
        format('Darunter stehen %s Fahrzeug(e). Einlagern kostet %s Bewegungen.', c.below_occupied, 2 * c.below_occupied)
      when c.above_conflict is not null then
        format('Darüber steht %s mit früherer Abholung. Dieses Fahrzeug würde es blockieren.', c.above_conflict)
      when c.column_occupied = 0 then
        'Leere Spalte. Ebenen darunter bleiben für frühere Abholungen frei.'
      else
        format('Reihenfolge passt: darüber wird erst am %s abgeholt.', to_char(c.above_min_end at time zone 'Europe/Berlin', 'DD.MM.'))
    end,
    case when c.below_occupied > 0 then 2 * c.below_occupied else 0 end,
    case
      when c.below_occupied > 0 then 100000 + c.below_occupied * 1000
      when c.above_conflict is not null then 50000
      -- teilbelegte Spalte: je enger die Reihenfolge, desto besser
      -- (bei gleichem Abstand höhere Ebene bevorzugen, damit unten Platz für frühere Abholungen bleibt)
      when c.column_occupied > 0 then round(extract(epoch from (c.above_min_end - v_end)) / 3600, 1) + (3 - c.level) * 0.1
      -- leere Spalte: oberste Ebene zuerst; spätere Abholungen bevorzugen leere Spalten
      else 5000 - round(extract(epoch from (v_end - now())) / 3600, 1) + (3 - c.level) * 100
    end
  from candidates c
  order by 6, c.code;

  -- Pufferplatz immer als Ausweichmöglichkeit anbieten
  return query
  select l.id, l.code, 'buffer'::text, 'Pufferzone: kurzfristig abstellen und später einlagern.'::text, 0, 200000::numeric
  from public.locations l
  where l.area = 'buffer' and l.active and l.status = 'free'
  order by l.sort_order
  limit 1;
end;
$$;

-- Kein Fahrzeug auf einen gesperrten Platz stellen (Einchecken, Umsetzen, Import)
create or replace function public.before_booking_locked_location()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if new.current_location_id is null
     or (tg_op = 'UPDATE' and new.current_location_id is not distinct from old.current_location_id) then
    return new;
  end if;
  select code into v_code from public.locations where id = new.current_location_id and locked;
  if v_code is not null then
    raise exception 'Platz % ist gesperrt', v_code using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists before_booking_locked_location on public.bookings;
create trigger before_booking_locked_location
  before insert or update of current_location_id on public.bookings
  for each row execute function public.before_booking_locked_location();

-- Platz sperren oder entsperren
create or replace function public.set_location_locked(p_location_id uuid, p_locked boolean)
returns jsonb
language plpgsql
-- definer: ändert locations; Zugriff nur für festes Personal (unten geprüft)
security definer
set search_path = public
as $$
declare
  loc public.locations;
begin
  if not public.is_personnel() then
    raise exception 'Nur Admins und Personal können Plätze sperren' using errcode = '42501';
  end if;
  if p_locked is null then
    raise exception 'Sperren oder entsperren?' using errcode = '22023';
  end if;
  select * into loc from public.locations where id = p_location_id and active for update;
  if not found then
    raise exception 'Platz nicht gefunden' using errcode = 'P0002';
  end if;

  update public.locations
  set locked = p_locked,
      locked_at = case when p_locked then now() end,
      locked_by = case when p_locked then auth.uid() end
  where id = loc.id;
  perform public.refresh_location_status(loc.id);

  return jsonb_build_object('code', loc.code, 'locked', p_locked);
end;
$$;

revoke execute on function public.set_location_locked(uuid, boolean) from public, anon;
grant execute on function public.set_location_locked(uuid, boolean) to authenticated;
revoke execute on function public.before_booking_locked_location() from public, anon;

comment on function public.set_location_locked(uuid, boolean) is
  'Admin/Personal: Platz von Hand sperren (z. B. defekt) oder wieder freigeben. Gesperrte Plätze werden nicht vorgeschlagen und lassen sich nicht belegen.';
