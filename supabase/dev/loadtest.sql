-- =============================================================================
-- Testdaten-Generator der Dev-Umgebung (seit 0.78.0)
--
--   select devtools.generate_load('normal');   -- 75 % Belegung, 1 Jahr Verlauf (~4.300 Buchungen)
--   select devtools.generate_load('ferien');   -- Gelände voll, Spitzentage, 1 Jahr Verlauf (~5.700)
--   select devtools.generate_load('stress');   -- voll, 3 Jahre Verlauf (~17.000), 50 Ankünfte/Tag
--   select devtools.clear_load();              -- alle generierten Buchungen entfernen
--
-- Größen nach Businessplan 2027: mittlere Standdauer 7 Tage, ~4.257 Außenbuchungen im Jahr (75 %),
-- ~5.657 bei Vollauslastung. Halle = Monatsplätze (lange Standzeiten).
-- Alle Buchungen haben source = 'loadtest' (Demo-Daten mit source = 'demo' bleiben unberührt).
-- Keine Fotos, keine Protokoll-PDFs: belastet weder Speicher noch Datenverkehr.
--
-- Wird bei jeder Auslieferung nach Dev eingespielt (deploy-dev.yml) und läuft nur in einer
-- Datenbank mit settings.environment = "dev". NIE gegen Live ausführen.
-- =============================================================================

do $$
begin
  if not exists (select 1 from public.settings where key = 'environment' and value = '"dev"'::jsonb) then
    raise exception 'supabase/dev/loadtest.sql: keine Dev-Datenbank (settings.environment) – Abbruch';
  end if;
end $$;

create schema if not exists devtools;
revoke all on schema devtools from public, anon, authenticated;

-- Guard für alle Funktionen
create or replace function devtools.assert_dev()
returns void
language plpgsql
as $$
begin
  if not exists (select 1 from public.settings where key = 'environment' and value = '"dev"'::jsonb) then
    raise exception 'Testdaten nur in der Dev-Datenbank' using errcode = '42501';
  end if;
end;
$$;

create or replace function devtools.clear_load()
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  n integer;
  l uuid;
begin
  perform devtools.assert_dev();
  perform set_config('app.change_source', 'loadtest', true);
  with d as (delete from public.bookings where source = 'loadtest' returning 1) select count(*) into n from d;
  for l in select id from public.locations loop
    perform public.refresh_location_status(l);
  end loop;
  return jsonb_build_object('geloescht', n);
end;
$$;

create or replace function devtools.generate_load(p_level text default 'normal', p_seed double precision default 0.42)
returns jsonb
language plpgsql
set search_path = public
set statement_timeout = '15min'
as $$
declare
  cfg record;
  t0 timestamptz := clock_timestamp();
  today date := (now() at time zone 'Europe/Berlin')::date;
  firsts text[] := array['Anna','Ben','Clara','David','Emma','Felix','Greta','Hannes','Ida','Jonas','Klara','Lukas',
    'Mia','Noah','Olga','Paul','Rosa','Sven','Tilda','Uwe','Vera','Wim','Xenia','Yannik','Zoe','Aylin','Mehmet',
    'Sofia','Luca','Elif','Marco','Petra','Stefan','Sabine','Thomas','Andrea','Michael','Julia','Tobias','Laura'];
  lasts text[] := array['Albrecht','Brandl','Czerny','Danner','Eberl','Fuchs','Gruber','Huber','Imhof','Jäger','Kraus',
    'Lindner','Moser','Neumaier','Obermaier','Pichler','Riedl','Steiner','Thaler','Unger','Vogt','Weber','Yilmaz',
    'Zimmermann','Schmid','Maier','Hofmann','Wagner','Becker','Schulz','Koch','Richter','Wolf','Schröder','Neumann'];
  models text[] := array['VW Golf|combustion','BMW 320d|combustion','Tesla Model 3|electric','Audi A4|combustion',
    'Mercedes C 200|combustion','Hyundai Ioniq 5|electric','Skoda Octavia|combustion','VW ID.4|electric',
    'BMW iX3|electric','Toyota Corolla|hybrid','Porsche Taycan|electric','Opel Astra|combustion','Mini Cooper|combustion',
    'Volvo XC60|hybrid','Ford Kuga|combustion','Seat Leon|combustion','Kia Sportage|hybrid','Renault Clio|combustion',
    'Audi Q4 e-tron|electric','Mercedes GLC|hybrid','BMW X1|combustion','VW Passat|combustion','Cupra Born|electric'];
  letters text[] := array['AB','KL','MP','RS','TW','EV','HN','GL','BR','DS','FX','LU','NO','PQ','ZT','FS','ED','DAH','PAF','LA'];
  n_hist integer;
  n_now integer;
  n_future integer;
  n_cancel integer;
  free_out integer;
  free_hall integer;
begin
  perform devtools.assert_dev();
  perform setseed(p_seed);

  -- Stufen: Verlauf in Tagen, Ankünfte/Tag im Verlauf, Belegung jetzt, Zukunft in Tagen, Ankünfte/Tag künftig
  select * into cfg from (values
    ('normal', 365,  11.7, 0.75, 14, 12.0),
    ('ferien', 365,  15.5, 1.00, 14, 16.0),
    ('stress', 1095, 15.5, 1.00, 30, 50.0)
  ) v(level, hist_days, hist_per_day, occupancy, future_days, future_per_day)
  where v.level = p_level;
  if cfg.level is null then
    raise exception 'Unbekannte Stufe „%“ (normal, ferien, stress)', p_level;
  end if;

  perform devtools.clear_load();
  perform set_config('app.change_source', 'loadtest', true);

  -- Gemeinsame Zufallswerte je Buchung: Name, Kennzeichen, Modell, Stellplatzart, Rückgabe
  create temporary table lt_new (
    nr integer primary key,
    kind text not null,              -- hist | now | future
    start_at timestamptz not null,
    end_at timestamptz not null,
    parking_type text not null,
    fuel text not null,
    model text not null,
    return_mode text not null,
    payment text not null,
    cancelled boolean not null default false,
    booking_id uuid
  ) on commit drop;

  -- 1) Verlauf: abgeschlossene Buchungen, Ankünfte je Tag schwankend, am Wochenende und im Sommer mehr
  insert into lt_new (nr, kind, start_at, end_at, parking_type, fuel, model, return_mode, payment, cancelled)
  select row_number() over (), 'hist', s, s + stay, pt, split_part(m, '|', 2), split_part(m, '|', 1), rm,
         case when c then 'refunded' else 'paid' end, c
  from (
    select ((d + (4 + floor(random() * 16))::int * interval '1 hour') at time zone 'Europe/Berlin')
             + floor(random() * 60) * interval '1 minute' as s,
           case when pt0 = 'indoor' then (7 + floor(random() * 38))::int else (2 + floor(random() * 11) + floor(random() * random() * 10))::int end
             * interval '1 day' + floor(random() * 10) * interval '1 hour' as stay,
           pt0 as pt, models[1 + floor(random() * array_length(models, 1))::int] as m,
           (array['shuttle','shuttle','shuttle','shuttle','shuttle','shuttle','shuttle','pickup_delivery','pickup_delivery','self'])[1 + floor(random() * 10)::int] as rm,
           random() < 0.03 as c
    from (
      select (today - g)::timestamp as d,
             greatest(0, round(cfg.hist_per_day
               * (case when extract(isodow from today - g) in (5, 6) then 1.35 else 0.9 end)
               * (case when extract(month from today - g) in (7, 8) then 1.3 when extract(month from today - g) in (1, 2, 11) then 0.75 else 1 end)
               * (0.7 + random() * 0.6)))::int as n
      from generate_series(cfg.hist_days, 15, -1) g
    ) days
    cross join lateral generate_series(1, days.n) i
    cross join lateral (select (array['outdoor','outdoor','outdoor','outdoor_cover','outdoor_cover','indoor'])[1 + floor(random() * 6)::int] as pt0) p
  ) x;
  get diagnostics n_hist = row_count;

  -- 2) Jetzt auf dem Gelände: so viele, wie die Belegung vorgibt (nur freie, aktive, nicht gesperrte Plätze)
  select count(*) filter (where area in ('outdoor_a', 'outdoor_b')),
         count(*) filter (where area = 'hall')
  into free_out, free_hall
  from public.locations l
  where l.active and not coalesce(l.locked, false) and l.area in ('outdoor_a', 'outdoor_b', 'hall')
    and not exists (select 1 from public.bookings b where b.current_location_id = l.id);

  insert into lt_new (nr, kind, start_at, end_at, parking_type, fuel, model, return_mode, payment)
  select n_hist + row_number() over (), 'now', now() - before, now() + after, pt, split_part(m, '|', 2), split_part(m, '|', 1), rm,
         (array['paid','paid','paid','paid','paid','paid','open','open','open','partial'])[1 + floor(random() * 10)::int]
  from (
    select pt,
           case when pt = 'indoor' then (1 + floor(random() * 30))::int else (1 + floor(random() * 8))::int end * interval '1 day'
             + floor(random() * 20) * interval '1 hour' as before,
           -- Abholungen verteilt über die nächsten Tage, ein Teil heute
           case when pt = 'indoor' then (floor(random() * 30))::int else (floor(random() * random() * 12))::int end * interval '1 day'
             + (1 + floor(random() * 14)) * interval '1 hour' as after,
           models[1 + floor(random() * array_length(models, 1))::int] as m,
           (array['shuttle','shuttle','shuttle','shuttle','shuttle','shuttle','shuttle','pickup_delivery','pickup_delivery','self'])[1 + floor(random() * 10)::int] as rm
    from (
      select case when g <= round(free_out * cfg.occupancy) * 0.55 then 'outdoor_cover' else 'outdoor' end as pt
      from generate_series(1, round(free_out * cfg.occupancy)::int) g
      union all
      select 'indoor' from generate_series(1, round(free_hall * cfg.occupancy)::int)
    ) slots
  ) x;
  get diagnostics n_now = row_count;

  -- 3) Künftige Ankünfte, an Spitzentagen (Fr/Sa, Ferienbeginn) deutlich mehr
  insert into lt_new (nr, kind, start_at, end_at, parking_type, fuel, model, return_mode, payment, cancelled)
  select n_hist + n_now + row_number() over (), 'future', s, s + stay, pt, split_part(m, '|', 2), split_part(m, '|', 1), rm,
         case when c then (array['open','refunded'])[1 + floor(random() * 2)::int]
              else (array['paid','paid','paid','open','open','partial'])[1 + floor(random() * 6)::int] end, c
  from (
    select ((d + (4 + floor(random() * 16))::int * interval '1 hour') at time zone 'Europe/Berlin')
             + floor(random() * 60) * interval '1 minute' as s,
           case when pt0 = 'indoor' then (7 + floor(random() * 38))::int else (2 + floor(random() * 11) + floor(random() * random() * 10))::int end
             * interval '1 day' + floor(random() * 10) * interval '1 hour' as stay,
           pt0 as pt, models[1 + floor(random() * array_length(models, 1))::int] as m,
           (array['shuttle','shuttle','shuttle','shuttle','shuttle','shuttle','shuttle','pickup_delivery','pickup_delivery','self'])[1 + floor(random() * 10)::int] as rm,
           random() < 0.05 as c
    from (
      select (today + g)::timestamp as d,
             greatest(1, round(cfg.future_per_day
               * (case when extract(isodow from today + g) in (5, 6) then 1.6 else 0.85 end)
               * (0.7 + random() * 0.6)))::int as n
      from generate_series(0, cfg.future_days) g
    ) days
    cross join lateral generate_series(1, days.n) i
    cross join lateral (select (array['outdoor','outdoor','outdoor','outdoor_cover','outdoor_cover','indoor'])[1 + floor(random() * 6)::int] as pt0) p
  ) x
  -- heutige Ankünfte nur, wenn sie noch bevorstehen
  where s > now();
  get diagnostics n_future = row_count;

  -- Buchungen anlegen (Trigger legen Grundreinigung, Aufgaben und Shuttle-Fahrten an)
  with ins as (
    insert into public.bookings (
      source, external_ref, received_at, customer_name, company, customer_email, customer_phone, plate,
      vehicle_model, fuel_type, persons, start_at, end_at, parking_type, return_mode, price_total, payment_status
    )
    select 'loadtest', format('LT-%s', lpad(n.nr::text, 6, '0')),
           n.start_at - (3 + floor(random() * 40)) * interval '1 day',
           fn || ' ' || ln,
           case when random() < 0.06 then 'Muster Logistik GmbH' end,
           lower(fn) || '.' || lower(replace(replace(replace(ln, 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue')) || n.nr || '@example.com',
           format('+49 1%s %s', 50 + floor(random() * 30)::int, lpad(floor(random() * 9999999)::int::text, 7, '0')),
           format('%s-%s %s', (array['M','M','M','M','FS','ED','DAH','PAF','LA','RO','A','N','S'])[1 + floor(random() * 13)::int],
                  substr(letters[1 + floor(random() * array_length(letters, 1))::int], 1, 2), 1000 + floor(random() * 9000)::int),
           n.model, n.fuel, 1 + floor(random() * 4)::int, n.start_at, n.end_at, n.parking_type, n.return_mode,
           round((case n.parking_type when 'indoor' then 12.5 when 'outdoor_cover' then 9.5 else 7.5 end
                  * greatest(1, extract(epoch from n.end_at - n.start_at) / 86400) + 29)::numeric, 2),
           n.payment
    from lt_new n
    cross join lateral (select firsts[1 + floor(random() * array_length(firsts, 1))::int] as fn,
                               lasts[1 + floor(random() * array_length(lasts, 1))::int] as ln) nm
    order by n.nr
    returning id, external_ref
  )
  update lt_new n set booking_id = ins.id from ins where ins.external_ref = format('LT-%s', lpad(n.nr::text, 6, '0'));

  -- Zusatzleistungen
  insert into public.booking_services (booking_id, service_id, price_at_booking)
  select n.booking_id, s.id, s.price
  from lt_new n
  join public.services s on s.active and (
       (s.code = 'LADEN' and n.fuel = 'electric' and random() < 0.7)
    or (s.code = 'TANKEN' and n.fuel <> 'electric' and random() < 0.1)
    or (s.code = 'AUF_INNEN' and random() < 0.25)
    or (s.code = 'AUF_AUSSEN' and random() < 0.2)
    or (s.code = 'POLITUR' and random() < 0.04))
  on conflict do nothing;

  -- Verlauf: Aufgaben erledigt, Buchung abgeschlossen bzw. storniert
  update public.tasks t set status = 'done', done_at = n.start_at + interval '5 hours',
    checklist = (select coalesce(jsonb_agg(c || '{"done": true}'), '[]') from jsonb_array_elements(t.checklist) c)
  from lt_new n where n.kind = 'hist' and not n.cancelled and t.booking_id = n.booking_id;
  update public.bookings b set status = case when n.cancelled then 'cancelled' else 'completed' end
  from lt_new n where n.kind = 'hist' and b.id = n.booking_id;

  -- Künftige Stornos
  update public.bookings b set status = 'cancelled'
  from lt_new n where n.kind = 'future' and n.cancelled and b.id = n.booking_id;

  -- Jetzt auf dem Gelände: Plätze zuweisen. Halle: je Regal früheste Abholung unten (Ebene 1),
  -- nur in komplett freien Regalen, damit keine Konflikte mit vorhandenen Fahrzeugen entstehen.
  create temporary table lt_place (booking_id uuid, location_id uuid) on commit drop;

  insert into lt_place
  select b.booking_id, l.id
  from (select booking_id, row_number() over (order by end_at) rn from lt_new where kind = 'now' and parking_type = 'indoor') b
  join (
    select l.id, row_number() over (order by l.rack, l.level nulls first, l.code) rn
    from public.locations l
    where l.area = 'hall' and l.active and not coalesce(l.locked, false)
      and not exists (select 1 from public.locations o join public.bookings ob on ob.current_location_id = o.id
                      where o.area = 'hall' and o.rack is not distinct from l.rack and (l.level is not null or o.id = l.id))
  ) l on l.rn = b.rn;

  insert into lt_place
  select b.booking_id, l.id
  from (select booking_id, parking_type, row_number() over (partition by parking_type order by random()) rn
        from lt_new where kind = 'now' and parking_type <> 'indoor') b
  join (
    select l.id, case when l.area = 'outdoor_a' then 'outdoor_cover' else 'outdoor' end as pt,
           row_number() over (partition by l.area order by l.sort_order, l.code) rn
    from public.locations l
    where l.area in ('outdoor_a', 'outdoor_b') and l.active and not coalesce(l.locked, false)
      and not exists (select 1 from public.bookings ob where ob.current_location_id = l.id)
  ) l on l.pt = b.parking_type and l.rn = b.rn;

  -- Wer keinen Platz bekommen hat (Halle voll, Regale belegt), wird künftige Ankunft
  update public.bookings b set start_at = now() + interval '1 day', end_at = now() + interval '1 day' + (b.end_at - b.start_at)
  from lt_new n where n.kind = 'now' and b.id = n.booking_id
    and not exists (select 1 from lt_place p where p.booking_id = n.booking_id);

  update public.bookings b set status = 'stored' from lt_place p where b.id = p.booking_id;
  -- Annahmeprotokoll wie in echt (ohne Annahme kein Einparken)
  insert into public.protocols (booking_id, type, status, mileage, fuel_level, charge_level, inspector_name,
                                location_text, finalized_at, remarks)
  select b.id, 'intake', 'final', 10000 + (abs(hashtext(b.external_ref)) % 150000),
         case when b.fuel_type = 'electric' then null else 2 + abs(hashtext(b.plate)) % 7 end,
         case when b.fuel_type in ('electric', 'hybrid') then 15 + abs(hashtext(b.plate)) % 70 end,
         'Testdaten', 'Annahme Gelände', b.start_at + interval '30 minutes', null
  from lt_place p join public.bookings b on b.id = p.booking_id;
  insert into public.vehicle_movements (booking_id, to_location_id, moved_at, reason)
  select p.booking_id, p.location_id, b.start_at + interval '40 minutes', 'Testdaten'
  from lt_place p join public.bookings b on b.id = p.booking_id;

  -- Fortschritt der Aufgaben: 45 % fertig (bereit), 15 % in Arbeit
  update public.tasks t set status = 'done', done_at = now() - interval '2 hours',
    checklist = (select coalesce(jsonb_agg(c || '{"done": true}'), '[]') from jsonb_array_elements(t.checklist) c)
  from lt_place p where t.booking_id = p.booking_id and t.type <> 'relocate'
    and abs(hashtext(p.booking_id::text)) % 100 < 45;
  update public.tasks t set status = 'in_progress'
  from lt_place p where t.booking_id = p.booking_id and t.type = 'service' and t.status = 'open'
    and abs(hashtext(p.booking_id::text)) % 100 between 45 and 59;

  select count(*) into n_cancel from lt_new where cancelled;

  return jsonb_build_object(
    'stufe', p_level,
    'verlauf', n_hist,
    'auf_dem_gelaende', (select count(*) from lt_place),
    'kuenftig', n_future + (n_now - (select count(*) from lt_place)),
    'storniert', n_cancel,
    'gesamt', (select count(*) from public.bookings where source = 'loadtest'),
    'aufgaben', (select count(*) from public.tasks t join public.bookings b on b.id = t.booking_id where b.source = 'loadtest'),
    'sekunden', round(extract(epoch from clock_timestamp() - t0)::numeric, 1)
  );
end;
$$;

revoke all on all functions in schema devtools from public, anon, authenticated;
