-- =============================================================================
-- Version 0.62.0: Grund für die Sperre eines Platzes (optional)
--   locations.locked_reason: Freitext beim Sperren, z. B. „Wasserschaden“ oder „Reserviert für Firma X“.
--   Beim Freigeben wird der Grund gelöscht. Das Board zeigt ihn (Spalte hinten angehängt).
--   set_location_locked(uuid, boolean, text) ist neu; die alte Form (uuid, boolean) bleibt für
--   ältere App-Stände erhalten und sperrt ohne Grund.
-- =============================================================================

alter table public.locations add column if not exists locked_reason text;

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
  l.locked,
  l.locked_reason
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

-- Sperren mit optionalem Grund (ohne Default, damit der Aufruf mit zwei Argumenten eindeutig bleibt)
create or replace function public.set_location_locked(p_location_id uuid, p_locked boolean, p_reason text)
returns jsonb
language plpgsql
-- definer: ändert locations; Zugriff nur für festes Personal (unten geprüft)
security definer
set search_path = public
as $$
declare
  loc public.locations;
  v_reason text := nullif(btrim(p_reason), '');
begin
  if not public.is_personnel() then
    raise exception 'Nur Admins und Personal können Plätze sperren' using errcode = '42501';
  end if;
  if p_locked is null then
    raise exception 'Sperren oder entsperren?' using errcode = '22023';
  end if;
  if length(v_reason) > 200 then
    raise exception 'Grund ist zu lang (höchstens 200 Zeichen)' using errcode = '22001';
  end if;
  select * into loc from public.locations where id = p_location_id and active for update;
  if not found then
    raise exception 'Platz nicht gefunden' using errcode = 'P0002';
  end if;

  update public.locations
  set locked = p_locked,
      locked_at = case when p_locked then now() end,
      locked_by = case when p_locked then auth.uid() end,
      locked_reason = case when p_locked then v_reason end
  where id = loc.id;
  perform public.refresh_location_status(loc.id);

  return jsonb_build_object('code', loc.code, 'locked', p_locked, 'reason', case when p_locked then v_reason end);
end;
$$;

-- Alte Form: ohne Grund
create or replace function public.set_location_locked(p_location_id uuid, p_locked boolean)
returns jsonb
language sql
security invoker
set search_path = public
as $$
  select public.set_location_locked(p_location_id, p_locked, null::text);
$$;

revoke execute on function public.set_location_locked(uuid, boolean, text) from public, anon;
grant execute on function public.set_location_locked(uuid, boolean, text) to authenticated;
revoke execute on function public.set_location_locked(uuid, boolean) from public, anon;
grant execute on function public.set_location_locked(uuid, boolean) to authenticated;

comment on function public.set_location_locked(uuid, boolean, text) is
  'Admin/Personal: Platz von Hand sperren (optional mit Grund) oder wieder freigeben. Gesperrte Plätze werden nicht vorgeschlagen und lassen sich nicht belegen.';
