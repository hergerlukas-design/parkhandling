-- =============================================================================
-- Außenplätze umbenennen (0.71.0): Hof (outdoor_a) A1-07 → H1-07, Parkplatz Nord (outdoor_b)
-- B1-07 → N1-07. Code, Reihe und QR-Inhalt; alle Verweise laufen über die Platz-ID.
-- Gedruckte Schilder/Anhänger mit A/B erkennt die App beim Scannen weiterhin (parseScan).
-- set_outdoor_layout legt neue Plätze mit H/N an.
-- =============================================================================

update public.locations
set code = 'H' || substr(code, 2),
    "row" = case when "row" is null then null else 'H' || substr("row", 2) end,
    qr_code = case when qr_code is null then null else 'PF-LOC:H' || substr(code, 2) end
where area = 'outdoor_a' and code ~ '^A[0-9]';

update public.locations
set code = 'N' || substr(code, 2),
    "row" = case when "row" is null then null else 'N' || substr("row", 2) end,
    qr_code = case when qr_code is null then null else 'PF-LOC:N' || substr(code, 2) end
where area = 'outdoor_b' and code ~ '^B[0-9]';

create or replace function public.set_outdoor_layout(p_area text, p_rows integer, p_places integer)
returns jsonb
language plpgsql
-- definer: legt Orte an und ändert active; Zugriff nur für Admins (unten geprüft)
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_base integer;
  v_blockers text;
  v_created integer;
  v_activated integer;
  v_deactivated integer;
begin
  if not public.is_admin() then
    raise exception 'Nur Admins können die Außenfläche umstellen' using errcode = '42501';
  end if;
  case p_area
    when 'outdoor_a' then v_prefix := 'H'; v_base := 1000;
    when 'outdoor_b' then v_prefix := 'N'; v_base := 2000;
    else raise exception 'Unbekannter Außenbereich %', p_area using errcode = '22023';
  end case;
  if p_rows is null or p_rows not between 1 and 9 then
    raise exception 'Reihen: 1 bis 9 erlaubt' using errcode = '22023';
  end if;
  if p_places is null or p_places not between 1 and 99 then
    raise exception 'Plätze je Reihe: 1 bis 99 erlaubt' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('set_outdoor_layout:' || p_area));

  -- Reihe „H2“ → 2
  select string_agg(format('%s (%s)', l.code, coalesce(b.plate, 'reserviert')), ', ' order by l.sort_order)
  into v_blockers
  from public.locations l
  left join public.bookings b
    on b.current_location_id = l.id and b.status not in ('completed', 'cancelled')
  where l.area = p_area and l.active
    and (substr(l."row", 2)::integer > p_rows or l.number > p_places)
    and (b.id is not null or l.status = 'reserved');
  if v_blockers is not null then
    raise exception 'Erst umsetzen bzw. freigeben: %', v_blockers using errcode = 'P0001';
  end if;

  with created as (
    insert into public.locations (code, area, "row", number, has_cover, qr_code, sort_order)
    select format('%s%s-%s', v_prefix, rw, lpad(n::text, 2, '0')), p_area, format('%s%s', v_prefix, rw), n,
      p_area = 'outdoor_a', format('PF-LOC:%s%s-%s', v_prefix, rw, lpad(n::text, 2, '0')), v_base + rw * 100 + n
    from generate_series(1, p_rows) rw, generate_series(1, p_places) n
    on conflict do nothing
    returning 1
  )
  select count(*)::int into v_created from created;

  with changed as (
    update public.locations
    set active = true
    where area = p_area and not active and substr("row", 2)::integer <= p_rows and number <= p_places
    returning 1
  )
  select count(*)::int into v_activated from changed;

  with changed as (
    update public.locations
    set active = false
    where area = p_area and active and (substr("row", 2)::integer > p_rows or number > p_places)
    returning 1
  )
  select count(*)::int into v_deactivated from changed;

  return jsonb_build_object(
    'rows', p_rows,
    'places', p_places,
    'created', v_created,
    'activated', v_activated,
    'deactivated', v_deactivated
  );
end;
$$;

comment on function public.set_outdoor_layout(text, integer, integer) is
  'Admin: Hof (H) / Parkplatz Nord (N) auf Reihen × Plätze je Reihe umstellen. Legt fehlende Plätze an, (de)aktiviert die übrigen.';
