-- =============================================================================
-- Signatur der Protokoll-Mails (0.75.0): settings.mail_signature – Klartext, Zeilen wie in der
-- Mail. Erscheint unter dem Text mit Logo; Links, Mail-Adressen und www-Adressen werden
-- anklickbar, ein Google-Maps-Link als „Anfahrt (Google Maps)“. Leer = keine Signatur.
-- =============================================================================

insert into public.settings (key, value, description)
select 'mail_signature', to_jsonb(E'Im Namen der\nCarHandling GmbH\nMünchner Str. 60\n85467 Neuching\nhttps://maps.app.goo.gl/3L2e2LY96HE2zyPr6\n\nTel.:\t+49 8123 9893901\nMail:\tfly@parkhandling.com\nWeb:\twww.parkhandling.de\n\nSitz der Gesellschaft:\nMotorstr. 32b, 80809 München\nHandelsregister: HRB 197202\nAmtsgericht München\nGeschäftsführer: Michael Martschinke'::text),
  'Protokoll-Mails: Signatur unter dem Text (Klartext, leer = keine Signatur)'
where not exists (select 1 from public.settings where key = 'mail_signature');
