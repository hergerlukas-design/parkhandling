-- Parkos-Parkform „Shuttle-Transfer (Überdacht)“ = Indoor (Halle) mit Shuttle (Lukas, 06.12.2026).
-- Ergänzt settings.parkos_product_map; idempotent, bestehende Einträge bleiben unverändert.
-- Am 09.12.2026 direkt in Live und Staging eingespielt; hier nachträglich ins Repo übernommen (0.77.0),
-- damit neue Datenbanken (Dev, Tests) denselben Stand haben.
update public.settings
set value = value || '[{"parkos_label": "Shuttle-Transfer (Überdacht)", "parking_type": "indoor", "return_mode": "shuttle"}]'::jsonb
where key = 'parkos_product_map'
  and not value @> '[{"parkos_label": "Shuttle-Transfer (Überdacht)"}]'::jsonb;
