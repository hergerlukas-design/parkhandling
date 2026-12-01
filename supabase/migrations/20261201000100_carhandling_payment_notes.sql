-- 0.54.0: Zahlung, Bestätigungsmail und Notizen aus dem Rechner (CarHandling-Backend) im Dashboard
--
--  * Neue Spalten an bookings: Zahlungsart, bezahlter Betrag, Zahlungsdatum, Bestätigungsmail (gesendet/Fehler),
--    interne Notiz aus dem Rechner (staff_note) und der zuletzt übernommene Notiztext (external_notes)
--  * sync_external_booking übernimmt diese Felder (Edge Function booking-sync schickt sie unter p.payment mit)
--  * Notiz wird nicht mehr überschrieben, sobald das Team sie in der App geändert hat
--    (notes ≠ external_notes); der Text aus dem Rechner bleibt in external_notes sichtbar
--  * Zahlung von Hand erfassen (z. B. PayPal, bar) setzt Zahlungsart und -datum über die App (RLS wie bisher)

alter table public.bookings
  add column if not exists payment_method text,
  add column if not exists paid_amount numeric(10,2),
  add column if not exists paid_at timestamptz,
  add column if not exists confirmation_sent_at timestamptz,
  add column if not exists confirmation_error text,
  add column if not exists carhandling_note text,
  add column if not exists external_notes text;

comment on column public.bookings.payment_method is 'Zahlungsart: card, klarna, paypal, link (Stripe/Rechner) oder von Hand: paypal, cash, card_terminal, transfer';
comment on column public.bookings.external_notes is 'Zuletzt aus dem Rechner übernommener Notiztext; notes ≠ external_notes heißt: vom Team geändert';
comment on column public.bookings.carhandling_note is 'Interne Notiz aus dem Rechner (staff_note, Ticket-Seite)';

-- Bisherige Rechner-Buchungen: Notiz gilt als unverändert übernommen
update public.bookings set external_notes = notes where source = 'carhandling' and external_notes is null;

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
  existing public.bookings;
  v_result jsonb;
  v_status text;
  v_booking_id uuid;
  v_import_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;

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
        if v_tariff is not null and not exists (select 1 from public.booking_tariffs where code = v_tariff) then
          v_tariff := null;
        end if;
        if not v_booking ? 'parking_type' and v_tariff is not null then
          v_booking := v_booking || jsonb_build_object(
            'parking_type', (select parking_type from public.booking_tariffs where code = v_tariff));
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
      'CarHandling-Backend: ' || coalesce(v_ref, 'ohne Buchungsnummer'),
      v_raw, v_booking, v_status, v_error, coalesce(v_booking_id, existing.id)
    )
    returning id into v_import_id;
  end if;

  return jsonb_build_object('status', v_status, 'booking_id', coalesce(v_booking_id, existing.id),
                            'error', v_error, 'import_id', v_import_id);
end;
$$;
