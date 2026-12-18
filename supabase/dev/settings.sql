-- =============================================================================
-- Einstellungen, die in der Dev-Umgebung (Supabase-Projekt parkhandling-staging) IMMER gelten.
-- Läuft bei jeder Auslieferung nach Dev (.github/workflows/deploy-dev.yml) nach den Migrationen.
-- NIE gegen die Live-Datenbank ausführen.
-- =============================================================================

-- Sicherung: nur im Dev-Projekt ausführen
do $$
begin
  if not exists (select 1 from public.settings where key = 'environment' and value = '"dev"'::jsonb)
     and exists (select 1 from public.bookings where source not in ('demo', 'loadtest')) then
    raise exception 'supabase/dev/settings.sql: Datenbank ist nicht als Dev markiert und enthält echte Buchungen – Abbruch';
  end if;
end $$;

insert into public.settings (key, value, description)
values ('environment', '"dev"'::jsonb, 'Kennzeichnet die Dev-Datenbank (Schutz für supabase/dev/*.sql)')
on conflict (key) do update set value = excluded.value;

-- Mails nie an Kunden und ohne feste Kopie an den Betrieb
update public.settings set value = '"test"'::jsonb where key = 'mail_mode';
update public.settings set value = '""'::jsonb where key = 'mail_cc';
