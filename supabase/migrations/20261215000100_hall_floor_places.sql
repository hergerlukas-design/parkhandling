-- =============================================================================
-- Version 0.57.0: Bodenplätze in der Halle
--   Halle 2 hat links Regale mit Ebenen und rechts Stellplätze ohne Ebene.
--   set_hall_layout bekommt dafür p_floor: Bodenplätze schließen an die Regale an
--   (bei 4 Regalen × 2 Ebenen + 4 Bodenplätzen: R1–R4 mit E1–E2, dazu R5-E1 … R8-E1).
--   Ein Bodenplatz ist also ein Regal mit nur einer Ebene: Codes, QR, Schlüsselfach,
--   Regal-Logik (nichts darunter, nichts darüber) und Vorschläge funktionieren unverändert.
--   Plätze werden weiterhin nie gelöscht, nur (de)aktiviert.
-- =============================================================================

drop function if exists public.set_hall_layout(integer, integer);

create or replace function public.set_hall_layout(p_racks integer, p_levels integer, p_floor integer default 0)
returns jsonb
language plpgsql
-- definer: legt Orte an und ändert active; Zugriff nur für Admins (unten geprüft)
security definer
set search_path = public
as $$
declare
  v_blockers text;
  v_created integer;
  v_activated integer;
  v_deactivated integer;
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Nur Admins können die Halle umstellen' using errcode = '42501';
  end if;
  if p_racks is null or p_racks not between 0 and 30 then
    raise exception 'Regale: 0 bis 30 erlaubt' using errcode = '22023';
  end if;
  if p_levels is null or p_levels not between 1 and 5 then
    raise exception 'Ebenen: 1 bis 5 erlaubt' using errcode = '22023';
  end if;
  if p_floor is null or p_floor not between 0 and 30 then
    raise exception 'Bodenplätze: 0 bis 30 erlaubt' using errcode = '22023';
  end if;
  if p_racks + p_floor not between 1 and 30 then
    raise exception 'Regale und Bodenplätze zusammen: 1 bis 30' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('set_hall_layout'));

  -- Zielbild: (Regal ≤ p_racks und Ebene ≤ p_levels) oder (Bodenplatz: Regal danach, nur E1)
  create temporary table if not exists _hall_target (rack integer, level integer) on commit drop;
  truncate _hall_target;
  insert into _hall_target
  select r, e from generate_series(1, p_racks) r, generate_series(1, p_levels) e
  union all
  select r, 1 from generate_series(p_racks + 1, p_racks + p_floor) r;

  select string_agg(format('%s (%s)', l.code, coalesce(b.plate, 'reserviert')), ', ' order by l.sort_order)
  into v_blockers
  from public.locations l
  left join public.bookings b
    on b.current_location_id = l.id and b.status not in ('completed', 'cancelled')
  where l.area = 'hall' and l.active
    and not exists (select 1 from _hall_target t where t.rack = l.rack and t.level = l.level)
    and (b.id is not null or l.status = 'reserved');
  if v_blockers is not null then
    raise exception 'Erst umsetzen bzw. freigeben: %', v_blockers using errcode = 'P0001';
  end if;

  with created as (
    insert into public.locations (code, area, rack, rack_column, level, has_cover, qr_code, sort_order)
    select format('R%s-E%s', t.rack, t.level), 'hall', t.rack, 1, t.level, true,
           format('PF-LOC:R%s-E%s', t.rack, t.level), t.rack * 10 + t.level
    from _hall_target t
    on conflict do nothing
    returning 1
  )
  select count(*)::int into v_created from created;

  with changed as (
    update public.locations l
    set active = true
    where l.area = 'hall' and not l.active
      and exists (select 1 from _hall_target t where t.rack = l.rack and t.level = l.level)
    returning 1
  )
  select count(*)::int into v_activated from changed;

  with changed as (
    update public.locations l
    set active = false
    where l.area = 'hall' and l.active
      and not exists (select 1 from _hall_target t where t.rack = l.rack and t.level = l.level)
    returning 1
  )
  select count(*)::int into v_deactivated from changed;

  for v_id in select id from public.locations where area = 'hall' and active loop
    perform public.refresh_location_status(v_id);
  end loop;

  return jsonb_build_object(
    'racks', p_racks,
    'levels', p_levels,
    'floor', p_floor,
    'created', v_created,
    'activated', v_activated,
    'deactivated', v_deactivated
  );
end;
$$;

revoke execute on function public.set_hall_layout(integer, integer, integer) from public, anon;
grant execute on function public.set_hall_layout(integer, integer, integer) to authenticated;

comment on function public.set_hall_layout(integer, integer, integer) is
  'Admin: Halle auf Regale × Ebenen plus Bodenplätze (je eine Ebene) umstellen. Legt fehlende Plätze an, (de)aktiviert die übrigen.';
