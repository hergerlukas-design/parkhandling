-- =============================================================================
-- Feste Kopie für Protokoll-Mails (0.74.1): settings.mail_cc – Adresse(n), die jede Mail
-- sichtbar in CC bekommen (Text, mehrere durch Komma getrennt). Leer = keine Kopie.
-- =============================================================================

insert into public.settings (key, value, description)
select 'mail_cc', to_jsonb('fly@parkhandling.com'::text),
  'Protokoll-Mails: Adresse(n) in CC, durch Komma getrennt (leer = keine Kopie)'
where not exists (select 1 from public.settings where key = 'mail_cc');
