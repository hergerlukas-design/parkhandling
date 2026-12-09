-- Parkos-Parkform „Shuttle-Transfer (Überdacht)“ = Indoor (Halle) mit Shuttle (Lukas, 06.12.2026).
-- Ergänzt settings.parkos_product_map; idempotent, bestehende Einträge bleiben unverändert.
update public.settings
set value = value || '[{"parkos_label": "Shuttle-Transfer (Überdacht)", "parking_type": "indoor", "return_mode": "shuttle"}]'::jsonb
where key = 'parkos_product_map'
  and not value @> '[{"parkos_label": "Shuttle-Transfer (Überdacht)"}]'::jsonb;
