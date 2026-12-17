-- =============================================================================
-- Version 0.63.0: Unbezahlte Fahrzeuge nicht übergeben (Entscheidung Lukas 17.12.2026)
--   Zahlung „offen“ oder „teilweise“ sperrt (Parkos ausgenommen: Zahlung über das Portal):
--     * den Abschluss des Rückgabeprotokolls und
--     * den Abschluss der Buchung (Übergabe/Ausparken, egal über welchen Weg).
--   „Erstattet“ bleibt nur eine Warnung.
--   Zahlung erfassen dürfen Personal und Aushilfen (record_booking_payment), z. B. bar im Protokoll.
--   Ausnahme: ein Admin gibt die Übergabe ohne Zahlung mit Begründung frei (allow_unpaid_handover);
--   die Begründung steht im Rückgabeprotokoll.
-- =============================================================================

alter table public.bookings
  add column if not exists payment_override_reason text,
  add column if not exists payment_override_at timestamptz,
  add column if not exists payment_override_by uuid references auth.users (id) on delete set null;

comment on column public.bookings.payment_override_reason is
  'Admin hat die Übergabe trotz offener Zahlung freigegeben: Begründung (erscheint im Rückgabeprotokoll)';

-- Übergabe gesperrt? (offene oder teilweise Zahlung, nicht Parkos, keine Admin-Freigabe)
create or replace function public.handover_payment_blocked(b public.bookings)
returns boolean
language sql
stable
set search_path = public
as $$
  select b.payment_status in ('open', 'partial')
     and coalesce(b.source, '') <> 'parkos'
     and b.payment_override_at is null
$$;

-- Buchung abschließen (Übergabe) nur bezahlt
create or replace function public.before_booking_complete_requires_payment()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' and public.handover_payment_blocked(new) then
    raise exception 'Zahlung offen: % kann erst nach der Zahlung übergeben werden', new.plate using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists before_booking_complete_requires_payment on public.bookings;
create trigger before_booking_complete_requires_payment
  before update of status on public.bookings
  for each row execute function public.before_booking_complete_requires_payment();

-- Rückgabeprotokoll abschließen nur bezahlt (bisherige Prüfungen unverändert)
create or replace function public.protect_final_protocol()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  b public.bookings;
begin
  if old.status = 'final' then
    if (to_jsonb(new) - array['pdf_media_id', 'sent_at', 'mail_status', 'mail_error',
                              'signature_media_id', 'customer_signature_media_id', 'updated_at'])
       is distinct from
       (to_jsonb(old) - array['pdf_media_id', 'sent_at', 'mail_status', 'mail_error',
                              'signature_media_id', 'customer_signature_media_id', 'updated_at']) then
      raise exception 'Protokoll ist abgeschlossen und kann nicht mehr geändert werden' using errcode = 'P0001';
    end if;
  end if;
  if new.status = 'final' and old.status = 'draft' then
    new.finalized_at := coalesce(new.finalized_at, now());
    if new.condition_recorded and new.mileage is null then
      raise exception 'Kilometerstand fehlt' using errcode = 'P0001';
    end if;
    if new.type = 'handover' then
      select * into b from public.bookings where id = new.booking_id;
      if b.id is not null and public.handover_payment_blocked(b) then
        raise exception 'Zahlung offen: Rückgabe erst nach der Zahlung abschließen' using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.protect_final_protocol() from public, anon, authenticated;
revoke execute on function public.before_booking_complete_requires_payment() from public, anon, authenticated;

-- Zahlung erfassen (Personal und Aushilfen)
create or replace function public.record_booking_payment(p_booking_id uuid, p_method text, p_amount numeric)
returns jsonb
language plpgsql
-- definer: Aushilfen dürfen Buchungen sonst nicht ändern; Zugriff unten geprüft
security definer
set search_path = public
as $$
declare
  b public.bookings;
begin
  if not public.is_staff() then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  if p_method is null or p_method not in ('cash', 'card_terminal', 'paypal', 'transfer') then
    raise exception 'Zahlungsart fehlt' using errcode = '22023';
  end if;
  if p_amount is not null and p_amount < 0 then
    raise exception 'Betrag ungültig' using errcode = '22023';
  end if;
  select * into b from public.bookings where id = p_booking_id for update;
  if b.id is null then
    raise exception 'Buchung nicht gefunden' using errcode = 'P0002';
  end if;
  if b.status = 'cancelled' then
    raise exception 'Buchung ist storniert' using errcode = 'P0001';
  end if;
  update public.bookings
  set payment_status = 'paid', payment_method = p_method, paid_amount = p_amount, paid_at = now()
  where id = b.id;
  return jsonb_build_object('payment_status', 'paid');
end;
$$;

-- Admin: Übergabe ohne Zahlung freigeben (Begründung Pflicht)
create or replace function public.allow_unpaid_handover(p_booking_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_admin() then
    raise exception 'Nur Admins können die Übergabe ohne Zahlung freigeben' using errcode = '42501';
  end if;
  if length(v_reason) < 3 or length(v_reason) > 300 then
    raise exception 'Bitte eine Begründung eingeben (3 bis 300 Zeichen)' using errcode = '22023';
  end if;
  update public.bookings
  set payment_override_reason = v_reason, payment_override_at = now(), payment_override_by = auth.uid()
  where id = p_booking_id;
  if not found then
    raise exception 'Buchung nicht gefunden' using errcode = 'P0002';
  end if;
  return jsonb_build_object('reason', v_reason);
end;
$$;

revoke execute on function public.record_booking_payment(uuid, text, numeric) from public, anon;
grant execute on function public.record_booking_payment(uuid, text, numeric) to authenticated;
revoke execute on function public.allow_unpaid_handover(uuid, text) from public, anon;
grant execute on function public.allow_unpaid_handover(uuid, text) to authenticated;
