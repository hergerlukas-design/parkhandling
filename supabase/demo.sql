-- =============================================================================
-- Demo-Daten Phase 1: 40 fiktive Buchungen über die nächsten 14 Tage (relativ zu heute)
-- Wiederholbar: vorhandene Demo-Buchungen (source = 'demo') werden vorher entfernt.
-- Nur Testdaten – Namen, Kennzeichen und Adressen sind erfunden.
--   psql "$DATABASE_URL" -f supabase/demo.sql
--
-- Belegung:
--   R1–R3  je 2 Fahrzeuge in korrekter Reihenfolge (früheste Abholung unten)
--   R4     bewusst falsch sortiert: E2 wird VOR E1 abgeholt → Umsetz-Konflikt
--   R5–R8  Bodenplätze (nur E1), alle belegt
--   A1/A2  15 Fahrzeuge mit Plane, B1/B2 8 Fahrzeuge ohne Plane
--   5 Ankünfte in den nächsten Tagen (noch ohne Platz)
-- Dazu 12 Buchungen DEMO-0041 … 0052 für alle übrigen Status und Abholungen (seit 0.78.0):
--   angekommen (Puffer), unterwegs (Hol-/Bring-Service hin und zurück), bereit in der Übergabezone,
--   Abholungen heute (bezahlt, Zahlung offen, überfällig) und morgen, abgeschlossen mit Protokollen,
--   storniert (offen bzw. erstattet); Rückgabe „Selbst abholen“
-- =============================================================================

delete from public.bookings where source = 'demo';

do $$
declare
  firsts text[] := array['Anna','Ben','Clara','David','Emma','Felix','Greta','Hannes','Ida','Jonas',
                         'Klara','Lukas','Mia','Noah','Olga','Paul','Rosa','Sven','Tilda','Uwe'];
  lasts text[] := array['Albrecht','Brandl','Czerny','Danner','Eberl','Fuchs','Gruber','Huber','Imhof',
                        'Jäger','Kraus','Lindner','Moser','Neumaier','Obermaier','Pichler','Riedl',
                        'Steiner','Thaler','Unger'];
  -- Modell | Antrieb
  models text[] := array['VW Golf|combustion','BMW 320d|combustion','Tesla Model 3|electric','Audi A4|combustion',
                         'Mercedes C 200|combustion','Hyundai Ioniq 5|electric','Skoda Octavia|combustion',
                         'VW ID.4|electric','BMW iX3|electric','Toyota Corolla|hybrid','Porsche Taycan|electric',
                         'Opel Astra|combustion','Mini Cooper|combustion','Volvo XC60|hybrid','Ford Kuga|combustion'];
  letters text[] := array['AB','KL','MP','RS','TW','EV','HN','GL','BR','DS','FX','LU','NO','PQ','ZT'];
  today date := (now() at time zone 'Europe/Berlin')::date;
  i integer;
  b uuid;
  model text;
  fuel text;
  ptype text;
  loc_code text;
  start_day integer;
  end_day integer;
  end_hour integer;
  col integer;
  lvl integer;
  extras text[];
  stored boolean;
  t timestamptz;
begin
  perform set_config('app.change_source', 'demo', true);

  for i in 1..40 loop
    model := split_part(models[1 + (i * 7) % array_length(models, 1)], '|', 1);
    fuel := split_part(models[1 + (i * 7) % array_length(models, 1)], '|', 2);
    end_hour := 8 + (i * 5) % 13;
    stored := true;
    loc_code := null;

    if i <= 6 then
      -- Halle 2, Regale R1–R3 korrekt: E1 frühere, E2 spätere Abholung
      ptype := 'indoor';
      col := (i - 1) / 2 + 1;
      lvl := 2 - (i - 1) % 2;
      end_day := (col - 1) + (lvl - 1) * 3;
      loc_code := format('R%s-E%s', col, lvl);
    elsif i <= 8 then
      -- Regal R4 falsch sortiert: E1 holt am Tag 9 ab, E2 schon am Tag 5
      ptype := 'indoor';
      lvl := i - 6;
      end_day := case lvl when 1 then 9 else 5 end;
      loc_code := format('R4-E%s', lvl);
    elsif i <= 12 then
      -- Bodenplätze R5–R8 (nur E1)
      ptype := 'indoor';
      end_day := i - 8;
      loc_code := format('R%s-E1', i - 4);
    elsif i <= 17 then
      ptype := 'outdoor_cover';
      end_day := (i * 2) % 14;
      loc_code := format('H1-%s', lpad((i + 7)::text, 2, '0'));
    elsif i <= 27 then
      ptype := 'outdoor_cover';
      end_day := (i * 3) % 14;
      loc_code := format('H%s-%s', 1 + (i % 2), lpad((i - 15)::text, 2, '0'));
    elsif i <= 35 then
      ptype := 'outdoor';
      end_day := (i * 5) % 14;
      loc_code := format('N%s-%s', 1 + (i % 2), lpad((i - 25)::text, 2, '0'));
    else
      -- künftige Ankünfte
      ptype := (array['indoor', 'outdoor_cover', 'outdoor'])[1 + i % 3];
      stored := false;
      end_day := 7 + i % 7;
    end if;

    start_day := case when stored then -(2 + i % 6) else i - 36 end;

    insert into public.bookings (
      source, external_ref, received_at, customer_name, company, customer_email, customer_phone,
      plate, vehicle_model, fuel_type, persons, start_at, end_at, parking_type, return_mode,
      price_total, payment_status, notes
    ) values (
      'demo',
      format('DEMO-%s', lpad(i::text, 4, '0')),
      ((today + start_day - 10 - i % 9)::timestamp + interval '10 hours') at time zone 'Europe/Berlin',
      firsts[1 + (i - 1) % 20] || ' ' || lasts[1 + (i * 3) % 20],
      case when i % 8 = 0 then 'Muster Logistik GmbH' end,
      lower(firsts[1 + (i - 1) % 20]) || '.' || lower(replace(lasts[1 + (i * 3) % 20], 'ä', 'ae')) || '@example.com',
      format('+49 151 %s', lpad((1000000 + i * 7919)::text, 7, '0')),
      format('M-%s %s', letters[1 + i % array_length(letters, 1)], 1000 + (i * 137) % 9000),
      model,
      fuel,
      1 + i % 4,
      ((today + start_day)::timestamp + make_interval(hours => 5 + i % 6)) at time zone 'Europe/Berlin',
      ((today + end_day)::timestamp + make_interval(hours => end_hour)) at time zone 'Europe/Berlin',
      ptype,
      case when i % 9 = 0 then 'pickup_delivery' when i % 6 = 0 then 'pickup_delivery' else 'shuttle' end,
      case when i % 3 = 0 then null else 59 + i * 4.5 end,
      case when i % 7 = 0 then 'partial' when i % 2 = 0 then 'paid' else 'open' end,
      case when i % 10 = 0 then 'Kindersitz im Kofferraum lassen' end
    )
    returning id into b;

    -- Zusatzleistungen (Grundreinigung kommt automatisch)
    extras := '{}';
    if fuel = 'electric' then extras := extras || 'LADEN'::text; end if;
    if fuel <> 'electric' and i % 7 = 0 then extras := extras || 'TANKEN'::text; end if;
    if i % 3 = 0 then extras := extras || 'AUF_INNEN'::text; end if;
    if i % 4 = 0 then extras := extras || 'AUF_AUSSEN'::text; end if;
    if i % 11 = 0 then extras := extras || 'POLITUR'::text; end if;
    insert into public.booking_services (booking_id, service_id, price_at_booking)
    select b, s.id, s.price from public.services s where s.code = any (extras);
    if i % 13 = 0 then
      insert into public.booking_services (booking_id, service_id, description)
      select b, s.id, 'Dachbox abmontieren und einlagern' from public.services s where s.code = 'ZUSATZ';
    end if;

    if stored then
      t := ((today + start_day)::timestamp + make_interval(hours => 6 + i % 6)) at time zone 'Europe/Berlin';
      update public.bookings set status = 'stored' where id = b;
      insert into public.vehicle_movements (booking_id, to_location_id, moved_at, reason)
      select b, id, t, 'Einlagern (Demo)' from public.locations where code = loc_code;

      -- Teil der Fahrzeuge ist fertig aufbereitet → Status „bereit“
      if i % 4 = 0 then
        update public.tasks set status = 'done', done_at = t + interval '3 hours',
          checklist = (select coalesce(jsonb_agg(c || '{"done": true}'), '[]') from jsonb_array_elements(checklist) c)
        where booking_id = b;
      elsif i % 5 = 1 then
        update public.tasks set status = 'in_progress' where booking_id = b and type = 'service'
          and id = (select id from public.tasks where booking_id = b and type = 'service' order by created_at limit 1);
      end if;
    end if;
  end loop;
end;
$$;

-- Weitere Status und Abholungen (DEMO-0041 … 0052)
do $$
declare
  today date := (now() at time zone 'Europe/Berlin')::date;
  -- Nr | Name | Kennzeichen | Modell | Antrieb | Stellplatzart | Rückgabe | Zahlung | Anreise (Tag, Std) | Abholung (Tag, Std) | Ziel | Platz | Leistungen | Hinweis
  rows text[] := array[
    '41|Vera Wagner|M-VW 4101|Audi Q5|combustion|outdoor|self|paid|0|7|9|17|arrived|P-03|AUF_INNEN|Gerade angekommen, wartet im Puffer',
    '42|Karl Bauer|M-KB 4202|VW ID.4|electric|indoor|pickup_delivery|open|0|6|6|12|arrived|P-02||Vom Hol-Service gebracht',
    '43|Lena Hofer|M-LH 4303|BMW X3|combustion|outdoor_cover|pickup_delivery|paid|-7|8|0|0|in_transit_out|T-VAL||Fahrer bringt das Fahrzeug zum Kunden',
    '44|Timo Kern|M-TK 4404|Skoda Superb|combustion|outdoor|pickup_delivery|open|0|0|8|15|in_transit_in|T-VAL||Fahrer holt das Fahrzeug beim Kunden ab',
    '45|Sara Lang|M-SL 4505|Mercedes GLC|hybrid|indoor|self|paid|-6|9|0|13|ready_zone|W-UEB|AUF_AUSSEN|Steht abholbereit in der Übergabezone',
    '46|Moritz Feld|M-MF 4606|Opel Insignia|combustion|outdoor|shuttle|open|-5|7|0|16|stored|N1-21||Abholung heute, Zahlung noch offen',
    '47|Nina Roth|M-NR 4707|Kia EV6|electric|outdoor_cover|shuttle|paid|-9|6|0|-3|stored|H2-20|LADEN|Abholung heute früh, Kunde noch nicht da',
    '48|Erik Brand|M-EB 4808|Volvo V60|hybrid|outdoor|pickup_delivery|paid|-4|8|1|10|ready_place|N2-20|AUF_INNEN|Abholung morgen, wird gebracht',
    '49|Julia Stein|M-JS 4909|Seat Leon|combustion|outdoor|self|paid|-8|7|-1|18|completed||AUF_INNEN|Gestern abgeholt',
    '50|Oskar Weiß|M-OW 5010|Tesla Model Y|electric|indoor|shuttle|paid|-10|5|0|0|completed||LADEN|Heute früh abgeholt',
    '51|Pia Kurz|M-PK 5111|Fiat 500|combustion|outdoor|shuttle|refunded|5|6|12|20|cancelled|||Storniert, Betrag erstattet',
    '52|Ralf Eder|M-RE 5212|Ford Focus|combustion|outdoor_cover|shuttle|open|3|9|10|11|cancelled|||Storniert vor Zahlung'
  ];
  r text;
  f text[];
  b uuid;
  t_start timestamptz;
  t_end timestamptz;
  goal text;
begin
  perform set_config('app.change_source', 'demo', true);

  foreach r in array rows loop
    f := string_to_array(r, '|');
    goal := f[13];
    t_start := ((today + f[9]::int)::timestamp + make_interval(hours => f[10]::int)) at time zone 'Europe/Berlin';
    -- Abholstunde 0 = in zwei Stunden (z. B. „unterwegs zum Kunden“), negativ = heute früh vorbei
    t_end := case
      when f[12]::int = 0 and f[11]::int = 0 then now() + interval '2 hours'
      when f[12]::int < 0 then ((today)::timestamp + make_interval(hours => 7 + f[12]::int)) at time zone 'Europe/Berlin'
      else ((today + f[11]::int)::timestamp + make_interval(hours => f[12]::int)) at time zone 'Europe/Berlin'
    end;
    if goal = 'completed' and f[11]::int = 0 then t_end := ((today)::timestamp + interval '6 hours') at time zone 'Europe/Berlin'; end if;

    insert into public.bookings (
      source, external_ref, received_at, customer_name, customer_email, customer_phone, plate, vehicle_model,
      fuel_type, persons, start_at, end_at, parking_type, return_mode, price_total, payment_status, notes
    ) values (
      'demo', format('DEMO-%s', lpad(f[1], 4, '0')), t_start - interval '12 days',
      f[2], lower(replace(f[2], ' ', '.')) || '@example.com', format('+49 160 %s', lpad((2000000 + f[1]::int * 6151)::text, 7, '0')),
      f[3], f[4], f[5], 1 + f[1]::int % 3, t_start, t_end, f[6], f[7],
      79 + f[1]::int * 3.5, f[8], f[16]
    ) returning id into b;

    if f[15] <> '' then
      insert into public.booking_services (booking_id, service_id, price_at_booking)
      select b, s.id, s.price from public.services s where s.code = f[15];
    end if;

    if goal in ('arrived', 'ready_zone') then
      update public.bookings set status = 'arrived' where id = b;
    elsif goal in ('stored', 'ready_place') then
      update public.bookings set status = 'stored' where id = b;
    elsif goal in ('in_transit_out', 'in_transit_in') then
      update public.bookings set status = 'in_transit' where id = b;
    end if;

    if f[14] <> '' then
      insert into public.vehicle_movements (booking_id, to_location_id, moved_at, reason)
      select b, id, least(now(), t_start + interval '1 hour'), 'Demo' from public.locations where code = f[14];
    end if;

    -- Annahmeprotokoll für alles, was schon da war
    if goal not in ('cancelled', 'in_transit_in') then
      insert into public.protocols (booking_id, type, status, mileage, fuel_level, charge_level, inspector_name,
                                    location_text, finalized_at, remarks)
      values (b, 'intake', 'final', 20000 + f[1]::int * 1234,
              case when f[5] = 'electric' then null else 5 end, case when f[5] = 'electric' then 55 end,
              'Demo-Mitarbeiter', 'Annahme Gelände', least(now(), t_start + interval '30 minutes'), 'Keine Auffälligkeiten');
    end if;

    -- erledigte Aufgaben: bereit, unterwegs zum Kunden, abgeschlossen
    if goal in ('ready_zone', 'ready_place', 'in_transit_out', 'completed') then
      update public.tasks set status = 'done', done_at = least(now(), t_start + interval '4 hours'),
        checklist = (select coalesce(jsonb_agg(c || '{"done": true}'), '[]') from jsonb_array_elements(checklist) c)
      where booking_id = b;
    end if;

    if goal = 'completed' then
      insert into public.protocols (booking_id, type, status, mileage, fuel_level, charge_level, inspector_name,
                                    location_text, finalized_at, remarks)
      values (b, 'handover', 'final', 20000 + f[1]::int * 1234 + 12,
              case when f[5] = 'electric' then null else 4 end, case when f[5] = 'electric' then 80 end,
              'Demo-Mitarbeiter', 'Übergabezone', t_end, 'Fahrzeug übergeben');
      update public.bookings set status = 'completed' where id = b;
    elsif goal = 'cancelled' then
      update public.bookings set status = 'cancelled' where id = b;
    end if;
  end loop;
end;
$$;

-- Annahmeprotokoll für jedes Demo-Fahrzeug, das schon angenommen ist (wie in echt: ohne Annahme kein
-- Einparken, seit 0.45.0). Gebuchte und stornierte Buchungen bekommen keins.
insert into public.protocols (booking_id, type, status, mileage, fuel_level, charge_level, inspector_name,
                              location_text, finalized_at, remarks)
select b.id, 'intake', 'final', 15000 + (hashtext(b.external_ref) & 65535),
       case when b.fuel_type = 'electric' then null else 4 + (hashtext(b.plate) & 3) end,
       case when b.fuel_type in ('electric', 'hybrid') then 30 + (hashtext(b.plate) & 31) end,
       'Demo-Mitarbeiter', 'Annahme Gelände', least(now(), b.start_at + interval '30 minutes'), 'Keine Auffälligkeiten'
from public.bookings b
where b.source = 'demo' and b.status not in ('booked', 'cancelled')
  and not exists (select 1 from public.protocols p where p.booking_id = b.id and p.type = 'intake');

-- Ortsstatus nach dem Entfernen alter Demo-Buchungen neu berechnen
do $$
declare l uuid;
begin
  for l in select id from public.locations loop
    perform public.refresh_location_status(l);
  end loop;
end;
$$;
