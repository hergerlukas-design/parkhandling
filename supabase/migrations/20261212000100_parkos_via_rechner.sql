-- 0.55.0: Parkos-Buchungen über den Rechner – keine Doppel mehr, Zahlung aus der Notiz
--
-- Der Rechner (CarHandling-Backend) spielt Parkos-Buchungen jetzt selbst ein. Seine Notiz beginnt mit
-- „Parkos #<Reservierungsnummer>“, die interne Notiz sagt „Bei Parkos vorausbezahlt“ oder
-- „Bei Ankunft kassieren: … €“. Dieselbe Buchung kam bisher zusätzlich über die Parkos-Mail → Doppel.
--
--  * bookings.portal_ref: Parkos-Reservierungsnummer einer Rechner-Buchung (aus der Notiz)
--  * sync_external_booking: Gibt es zur Parkos-Nummer schon eine Buchung aus der Parkos-Mail, wird diese
--    zur Rechner-Buchung (Verlauf, Aufgaben, Stellplatz bleiben); es entsteht keine zweite Buchung.
--    Zahlungsart „parkos“ oder „vorausbezahlt“ in der internen Notiz → Zahlung „Bezahlt“
--  * import_booking_mail: Parkos-Mail zu einer Buchung, die schon über den Rechner kam, legt nichts an
--    (neue Reservierung: nur Auszahlung übernehmen; Umbuchung/Storno: zur Prüfung an der Rechner-Buchung)
--  * Einmalig: bestehende Doppel zusammenführen (die Parkos-Mail-Kopie wird gelöscht, solange mit ihr
--    noch nichts passiert ist), Zahlungsstand bestehender Rechner-Buchungen aus der Notiz nachtragen

alter table public.bookings add column if not exists portal_ref text;

comment on column public.bookings.portal_ref is
  'Parkos-Reservierungsnummer einer Buchung, die über den Rechner kam (aus der Notiz „Parkos #…“)';

create index if not exists bookings_portal_ref_idx on public.bookings (upper(portal_ref)) where portal_ref is not null;

-- „Parkos #D8543GB · überdacht“ → D8543GB
create or replace function public.parkos_ref_from_text(p text)
returns text
language sql
immutable
set search_path = public
as $$
  select upper((regexp_match(coalesce(p, ''), 'parkos\s*#\s*([a-z0-9]+)', 'i'))[1])
$$;

-- Zahlung laut Rechner schon bei Parkos erfolgt?
create or replace function public.paid_via_portal(p_method text, p_note text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select lower(coalesce(p_method, '')) = 'parkos'
      or coalesce(p_note, '') ~* '(vorausbezahlt|bereits bezahlt|bei parkos bezahlt)'
$$;

create or replace function public.sync_external_booking(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source text := coalesce(nullif(btrim(p ->> 'source'), ''), 'carhandling');
  v_ref text := nullif(btrim(p ->> 'external_ref'), '');
  v_event text := coalesce(p ->> 'event', 'new');
  v_booking jsonb := case when jsonb_typeof(p -> 'booking') = 'object' then p -> 'booking' else '{}'::jsonb end;
  v_tariff text := nullif(btrim(p ->> 'tariff_code'), '');
  v_error text := nullif(btrim(p ->> 'error'), '');
  v_pending boolean := coalesce((p ->> 'pending')::boolean, false);
  v_charging boolean := coalesce((p ->> 'charging')::boolean, false);
  v_charging_target text := nullif(btrim(p ->> 'charging_target'), '');
  v_raw text := left(coalesce(p -> 'raw', '{}'::jsonb)::text, 200000);
  v_token text := lower(nullif(btrim(p ->> 'checkin_token'), ''));
  v_pay jsonb := case when jsonb_typeof(p -> 'payment') = 'object' then p -> 'payment' else '{}'::jsonb end;
  v_notes text := v_booking ->> 'notes';
  v_portal text;
  v_merged_from uuid;
  existing public.bookings;
  v_result jsonb;
  v_status text;
  v_booking_id uuid;
  v_import_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;

  v_portal := coalesce(public.parkos_ref_from_text(v_notes), public.parkos_ref_from_text(v_pay ->> 'staff_note'));

  if v_ref is not null then
    select * into existing from public.bookings where source = v_source and external_ref = v_ref;
  end if;

  if v_error is null then
    begin
      if v_event = 'cancel' and existing.id is null then
        -- Storno einer Buchung, die nie bei uns ankam: nichts zu tun
        v_status := 'unchanged';
      elsif v_pending and existing.id is null then
        -- Zahlung steht noch aus (Checkout offen oder abgebrochen): erst mit der Zahlung übernehmen
        v_status := 'unchanged';
      else
        -- Parkos-Buchung, die schon über die Parkos-Mail angelegt wurde: diese übernehmen statt doppelt anlegen
        if existing.id is null and v_portal is not null and v_ref is not null then
          update public.bookings b set
            source = v_source,
            external_ref = v_ref,
            portal_ref = v_portal,
            -- leere Notiz folgt ab jetzt dem Rechner; eine Team-Notiz bleibt stehen
            external_notes = case when b.notes is null then null else b.external_notes end
          where b.id = (
            select id from public.bookings
            where source = 'parkos' and upper(external_ref) = v_portal and status <> 'cancelled'
            order by created_at limit 1
          )
          returning b.id into v_merged_from;
          if v_merged_from is not null then
            select * into existing from public.bookings where id = v_merged_from;
          end if;
        end if;

        if v_tariff is not null and not exists (select 1 from public.booking_tariffs where code = v_tariff) then
          v_tariff := null;
        end if;
        if not v_booking ? 'parking_type' and v_tariff is not null then
          v_booking := v_booking || jsonb_build_object(
            'parking_type', (select parking_type from public.booking_tariffs where code = v_tariff));
        end if;
        -- Bei Parkos vorausbezahlt (Zahlungsart oder interne Notiz des Rechners) → bezahlt
        if v_event <> 'cancel' and public.paid_via_portal(v_pay ->> 'payment_method', v_pay ->> 'staff_note') then
          v_booking := v_booking || jsonb_build_object('payment_status', 'paid');
        end if;
        if existing.payment_status in ('paid', 'refunded') and v_booking ->> 'payment_status' in ('open', 'partial') then
          v_booking := v_booking - 'payment_status';
        end if;
        -- Notiz: Text aus dem Rechner nur übernehmen, solange das Team die Notiz nicht geändert hat (seit 0.54.0)
        if existing.id is not null and existing.notes is distinct from existing.external_notes then
          v_booking := v_booking - 'notes';
        end if;

        v_result := public.upsert_booking(v_booking || jsonb_build_object('external_ref', v_ref), v_source);
        v_booking_id := (v_result ->> 'id')::uuid;
        v_status := case v_result ->> 'action' when 'created' then 'imported' when 'updated' then 'updated' else 'unchanged' end;
        if v_merged_from is not null then v_status := 'updated'; end if;

        if v_portal is not null then
          update public.bookings set portal_ref = v_portal
          where id = v_booking_id and portal_ref is distinct from v_portal;
        end if;

        if v_tariff is not null and existing.tariff_code is distinct from v_tariff then
          update public.bookings set tariff_code = v_tariff where id = v_booking_id;
          perform public.apply_tariff_services(v_booking_id);
          if v_status = 'unchanged' then v_status := 'updated'; end if;
        end if;

        -- E-Auto laden: Leistung LADEN mit Pauschale (im Betrag enthalten) → Aufgabe „Laden“ per Trigger
        if v_charging and v_event <> 'cancel' then
          insert into public.booking_services (booking_id, service_id, price_at_booking, description)
          select v_booking_id, s.id, 10.00,
                 concat_ws(' · ', 'Ladeziel: ' || v_charging_target,
                           'Ladepauschale 10,00 € im Preis, Strom 0,69 €/kWh bei Rückgabe')
          from public.services s
          where s.code = 'LADEN' and s.active
          on conflict (booking_id, service_id) do nothing;
          if found and v_status = 'unchanged' then v_status := 'updated'; end if;
        end if;

        -- Kunden-QR (Check-in-Ticket) und Check-in-Stand von CarHandling
        update public.bookings b set
          checkin_token_hash = case when v_token ~ '^[0-9a-f]{32}$'
                                    then public.ticket_hash(v_token) else b.checkin_token_hash end,
          carhandling_checked_in_at = case when p ? 'checked_in_at'
                                           then (p ->> 'checked_in_at')::timestamptz else b.carhandling_checked_in_at end,
          carhandling_checked_out_at = case when p ? 'checked_out_at'
                                            then (p ->> 'checked_out_at')::timestamptz else b.carhandling_checked_out_at end
        where b.id = v_booking_id
          and (b.checkin_token_hash is distinct from case when v_token ~ '^[0-9a-f]{32}$'
                                                          then public.ticket_hash(v_token) else b.checkin_token_hash end
               or (p ? 'checked_in_at' and b.carhandling_checked_in_at is distinct from (p ->> 'checked_in_at')::timestamptz)
               or (p ? 'checked_out_at' and b.carhandling_checked_out_at is distinct from (p ->> 'checked_out_at')::timestamptz));
        if found and v_status = 'unchanged' then v_status := 'updated'; end if;

        -- Zahlung, Bestätigungsmail und interne Notiz aus dem Rechner (seit 0.54.0); nur mitgeschickte Felder
        update public.bookings b set
          external_notes = coalesce(v_notes, b.external_notes),
          -- Zahlungsangaben: leer aus dem Rechner überschreibt keine von Hand erfasste Zahlung (z. B. PayPal)
          payment_method = coalesce(nullif(btrim(v_pay ->> 'payment_method'), ''), b.payment_method),
          paid_amount = coalesce((v_pay ->> 'paid_amount')::numeric, b.paid_amount),
          paid_at = coalesce((v_pay ->> 'paid_at')::timestamptz, b.paid_at),
          confirmation_sent_at = case when v_pay ? 'confirmation_sent_at'
                                      then (v_pay ->> 'confirmation_sent_at')::timestamptz else b.confirmation_sent_at end,
          confirmation_error = case when v_pay ? 'confirmation_error'
                                    then nullif(btrim(v_pay ->> 'confirmation_error'), '') else b.confirmation_error end,
          carhandling_note = case when v_pay ? 'staff_note' then nullif(btrim(v_pay ->> 'staff_note'), '') else b.carhandling_note end
        where b.id = v_booking_id;
        if v_status = 'unchanged' and exists (
          select 1 from public.bookings b where b.id = v_booking_id and (
            b.payment_method is distinct from existing.payment_method or b.paid_amount is distinct from existing.paid_amount
            or b.paid_at is distinct from existing.paid_at or b.confirmation_sent_at is distinct from existing.confirmation_sent_at
            or b.confirmation_error is distinct from existing.confirmation_error or b.carhandling_note is distinct from existing.carhandling_note))
        then
          v_status := 'updated';
        end if;
      end if;
    exception when others then
      v_status := 'failed';
      v_error := sqlerrm;
    end;
  else
    v_status := 'failed';
  end if;

  -- Protokoll; unveränderte Wiederholungen nicht, damit die Liste übersichtlich bleibt
  if v_status <> 'unchanged' then
    insert into public.booking_imports (
      source, channel, external_ref, mail_type, subject, raw_text, parsed, status, error, booking_id
    ) values (
      v_source, 'webhook', v_ref,
      case when v_event = 'cancel' then 'cancel' when existing.id is null then 'new' else 'change' end,
      'CarHandling-Backend: ' || coalesce(v_ref, 'ohne Buchungsnummer')
        || case when v_merged_from is not null then ' (Parkos #' || v_portal || ' aus der Parkos-Mail übernommen)' else '' end,
      v_raw, v_booking, v_status, v_error, coalesce(v_booking_id, existing.id)
    )
    returning id into v_import_id;
  end if;

  return jsonb_build_object('status', v_status, 'booking_id', coalesce(v_booking_id, existing.id),
                            'error', v_error, 'import_id', v_import_id);
end;
$$;

revoke execute on function public.sync_external_booking(jsonb) from public, anon, authenticated;
grant execute on function public.sync_external_booking(jsonb) to service_role;

create or replace function public.import_booking_mail(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_source text := coalesce(nullif(btrim(p ->> 'source'), ''), 'parkos');
  v_type text := coalesce(nullif(p ->> 'mail_type', ''), 'unknown');
  v_flags text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'flags', '[]'::jsonb))), '{}');
  v_booking jsonb := case when jsonb_typeof(p -> 'booking') = 'object' then p -> 'booking' end;
  v_payout numeric := nullif(p ->> 'portal_payout', '')::numeric;
  v_review_flags constant text[] := array['unknown_product', 'sender_unverified'];
  v_import_id uuid;
  v_status text;
  v_error text;
  v_result jsonb;
  v_booking_id uuid;
  v_added text[] := '{}';
  v_existing public.bookings;
  v_merged public.bookings;
  v_manual text[] := '{}';
  v_kept text[] := '{}';
  v_patch jsonb;
  v_kept_label text[] := '{}';
  v_ref text := upper(coalesce(nullif(btrim(p #>> '{booking,external_ref}'), ''), nullif(btrim(p ->> 'external_ref'), '')));
  v_rechner public.bookings;
begin
  if not public.can_write_bookings() then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;
  if v_type not in ('new', 'change', 'cancel', 'unknown') then
    v_type := 'unknown';
  end if;

  insert into public.booking_imports (
    source, channel, external_ref, mail_type, subject, sender, received_at,
    raw_text, parsed, flags, status
  ) values (
    v_source,
    case when p ->> 'channel' = 'imap' then 'imap' else 'manual' end,
    nullif(btrim(p ->> 'external_ref'), ''),
    v_type,
    left(p ->> 'subject', 500),
    left(p ->> 'sender', 320),
    nullif(p ->> 'received_at', '')::timestamptz,
    left(coalesce(p ->> 'raw_text', ''), 200000),
    coalesce(p -> 'parsed', '{}'::jsonb),
    v_flags,
    'needs_review'
  )
  returning id into v_import_id;

  -- Parkos-Buchung, die schon über den Rechner kam (Notiz „Parkos #…“): nichts doppelt anlegen (0.55.0)
  if v_source = 'parkos' and v_ref is not null then
    select * into v_rechner from public.bookings
    where upper(portal_ref) = v_ref and source <> 'parkos'
    order by (status = 'cancelled'), created_at
    limit 1;
  end if;

  -- Umbuchung: Buchung zur Reservierungsnummer suchen
  if v_type = 'change' and v_booking is not null then
    select * into v_existing from public.bookings
    where source = v_source
      and external_ref = coalesce(nullif(btrim(v_booking ->> 'external_ref'), ''), nullif(btrim(p ->> 'external_ref'), ''))
    for update;
  end if;

  if v_rechner.id is not null then
    v_booking_id := v_rechner.id;
    -- Auszahlung laut Parkos gibt es nur in der Mail
    if v_payout is not null and v_type in ('new', 'change') then
      update public.bookings set portal_payout = v_payout
      where id = v_rechner.id and portal_payout is distinct from v_payout;
    end if;
    if v_type = 'new' then
      v_status := 'unchanged';
      v_error := 'Schon über den Rechner angelegt (' || coalesce(v_rechner.external_ref, 'ohne Nummer') || ')';
    else
      v_status := 'needs_review';
      v_error := case v_type
        when 'cancel' then 'Stornierung erkannt – Buchung kam über den Rechner ('
          || coalesce(v_rechner.external_ref, 'ohne Nummer') || '), bitte dort prüfen'
        when 'change' then 'Umbuchung – Buchung kam über den Rechner ('
          || coalesce(v_rechner.external_ref, 'ohne Nummer') || '), bitte prüfen, ob sie dort schon geändert ist'
        else 'Mailtyp nicht erkannt'
      end;
    end if;
  elsif v_type not in ('new', 'change') then
    v_status := 'needs_review';
    v_error := case v_type
      when 'cancel' then 'Stornierung erkannt – bitte prüfen und von Hand stornieren'
      else 'Mailtyp nicht erkannt'
    end;
  elsif v_booking is null then
    v_status := 'needs_review';
    v_error := 'Pflichtangaben fehlen';
  elsif v_flags && v_review_flags then
    v_status := 'needs_review';
    v_error := case
      when 'unknown_product' = any (v_flags) then 'Unbekannte Parkform – Zuordnung in den Einstellungen ergänzen'
      else 'Absender nicht als Parkos bestätigt'
    end;
  elsif v_type = 'change' and v_existing.id is null then
    v_status := 'needs_review';
    v_error := 'Umbuchung zu einer unbekannten Reservierung – bitte prüfen';
  elsif v_type = 'change' and v_existing.status in ('cancelled', 'completed') then
    v_status := 'needs_review';
    v_error := 'Umbuchung zu einer stornierten oder abgeschlossenen Buchung – bitte prüfen';
    v_booking_id := v_existing.id;
  else
    begin
      if v_type = 'change' then
        -- Von Hand geänderte Felder (Buchungshistorie, Quelle „manual“) behält die Buchung
        v_manual := array(
          select distinct k from public.booking_history h, jsonb_object_keys(h.changed_fields) k
          where h.booking_id = v_existing.id and h.source = 'manual'
        );
        v_merged := jsonb_populate_record(v_existing, v_booking);
        v_kept := array(
          select k from unnest(v_manual) k
          where v_booking ? k and to_jsonb(v_merged) -> k is distinct from to_jsonb(v_existing) -> k
          order by k
        );
        -- Feldnamen für den Hinweis in der Prüfliste
        v_kept_label := array(
          select case k
            when 'plate' then 'Kennzeichen' when 'start_at' then 'Ankunft' when 'end_at' then 'Abholung'
            when 'customer_name' then 'Kunde' when 'customer_phone' then 'Telefon' when 'customer_email' then 'E-Mail'
            when 'vehicle_model' then 'Fahrzeug' when 'persons' then 'Personen' when 'parking_type' then 'Parkplatz'
            when 'return_mode' then 'Rückgabe' when 'price_total' then 'Preis' when 'payment_status' then 'Zahlung'
            else k end
          from unnest(v_kept) k
        );
        select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_patch
        from jsonb_each(v_booking) e
        where e.key <> all (v_manual) and e.key not in ('notes', 'services', 'id');
        v_booking := v_patch || jsonb_build_object('id', v_existing.id);
      end if;
      v_result := public.upsert_booking(v_booking, v_source);
      v_booking_id := (v_result ->> 'id')::uuid;
      update public.bookings set
        portal_payout = coalesce(v_payout, portal_payout),
        import_flags = v_flags
      where id = v_booking_id
        and (portal_payout is distinct from coalesce(v_payout, portal_payout) or import_flags is distinct from v_flags);
      v_added := public.add_import_services(v_booking_id, p -> 'services');
      v_status := case
        when cardinality(v_kept) > 0 then 'needs_review'
        when v_result ->> 'action' = 'created' then 'imported'
        when v_result ->> 'action' = 'updated' or cardinality(v_added) > 0 then 'updated'
        else 'unchanged'
      end;
      if cardinality(v_kept) > 0 then
        v_error := 'Umbuchung übernommen, außer von Hand geänderten Feldern: ' || array_to_string(v_kept_label, ', ')
          || ' – bitte prüfen';
      end if;
    exception when others then
      v_status := 'failed';
      v_error := sqlerrm;
    end;
  end if;

  update public.booking_imports
  set status = v_status, error = v_error, booking_id = v_booking_id
  where id = v_import_id;

  return jsonb_build_object(
    'import_id', v_import_id,
    'status', v_status,
    'booking_id', v_booking_id,
    'error', v_error,
    'unknown_services', coalesce(v_result -> 'unknown_services', '[]'::jsonb),
    'added_services', to_jsonb(v_added)
  );
end;
$function$;

-- =============================================================================
-- Einmalig: bestehende Rechner-Buchungen nachtragen und Doppel zusammenführen
-- =============================================================================

do $$ begin perform set_config('app.change_source', 'carhandling', false); end $$;

update public.bookings
set portal_ref = coalesce(public.parkos_ref_from_text(external_notes), public.parkos_ref_from_text(notes),
                          public.parkos_ref_from_text(carhandling_note))
where source = 'carhandling' and portal_ref is null
  and coalesce(public.parkos_ref_from_text(external_notes), public.parkos_ref_from_text(notes),
               public.parkos_ref_from_text(carhandling_note)) is not null;

update public.bookings
set payment_status = 'paid'
where source = 'carhandling' and status <> 'cancelled' and payment_status in ('open', 'partial')
  and public.paid_via_portal(payment_method, carhandling_note);

-- Doppel: Kopie aus der Parkos-Mail löschen, solange mit ihr noch nichts passiert ist
-- (gebucht, kein Protokoll, keine Bewegung, keine Fotos, keine erledigte Aufgabe, keine Team-Notiz).
-- Auszahlung und Import-Protokoll wandern an die Rechner-Buchung. Sonst bleiben beide stehen.
create temp table parkos_dups as
select c.id as keep_id, p.id as drop_id, p.portal_payout
from public.bookings c
join public.bookings p on p.source = 'parkos' and upper(p.external_ref) = upper(c.portal_ref)
where c.source = 'carhandling' and c.portal_ref is not null and c.status <> 'cancelled'
  and p.status = 'booked' and p.notes is null
  and not exists (select 1 from public.protocols x where x.booking_id = p.id)
  and not exists (select 1 from public.vehicle_movements x where x.booking_id = p.id)
  and not exists (select 1 from public.media x where x.booking_id = p.id)
  and not exists (select 1 from public.tasks x where x.booking_id = p.id and x.status = 'done');

update public.bookings c set portal_payout = d.portal_payout
from parkos_dups d
where c.id = d.keep_id and c.portal_payout is null and d.portal_payout is not null;

update public.booking_imports i set booking_id = d.keep_id
from parkos_dups d
where i.booking_id = d.drop_id;

delete from public.bookings b using parkos_dups d where b.id = d.drop_id;

drop table parkos_dups;
do $$ begin perform set_config('app.change_source', '', false); end $$;

-- =============================================================================
-- Fahrzeugliste: Parkos-Nummer (Spalte am Ende anhängen)
-- =============================================================================
create or replace view public.booking_list
with (security_invoker = true)
as
select
  b.id, b.source, b.external_ref, b.received_at, b.customer_name, b.company, b.customer_email,
  b.customer_phone, b.plate, b.plate_normalized, b.vehicle_model, b.fuel_type, b.persons,
  b.start_at, b.end_at, b.parking_type, b.return_mode, b.status, b.current_location_id,
  b.price_total, b.payment_status, b.portal_token, b.notes, b.created_at, b.updated_at,
  l.code as location_code,
  l.area as location_area,
  l.level as location_level,
  coalesce(t.open_count, 0) as open_task_count,
  coalesce(t.open_charge_fuel_count, 0) as open_charge_fuel_count,
  coalesce(t.chips, '[]'::jsonb) as task_chips,
  b.flight_out, b.flight_return, b.return_flight_at, b.customer_language, b.transfer_note,
  b.portal_payout, b.import_flags,
  b.key_with_customer,
  b.portal_ref
from public.bookings b
left join public.locations l on l.id = b.current_location_id
left join lateral (
  select
    count(*) filter (where tk.status in ('open', 'in_progress')) as open_count,
    count(*) filter (where tk.status in ('open', 'in_progress') and tk.type in ('charge', 'fuel')) as open_charge_fuel_count,
    jsonb_agg(
      jsonb_build_object('title', tk.title, 'status', tk.status, 'type', tk.type, 'is_default', coalesce(s.is_default, false))
      order by coalesce(s.sort_order, 999), tk.created_at
    ) as chips
  from public.tasks tk
  left join public.services s on s.id = tk.service_id
  where tk.booking_id = b.id and tk.status <> 'cancelled' and tk.type <> 'relocate'
) t on true;
