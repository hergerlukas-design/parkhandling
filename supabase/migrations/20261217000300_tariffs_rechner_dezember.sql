-- =============================================================================
-- Tarife wie im Website-Rechner (Stand 17.12.2026, 0.68.0)
--   Economy    43,00 € bis 5 Tage, je weiterer Tag 4,00 € (Sonderregel 15 Tage = 84 € im Code)
--   Economy +  48,00 € / 5,00 €   (Code space)
--   Business   56,00 € / 6,00 €
--   Premium    65,00 € / 8,00 €
-- Betrifft den Preisvorschlag bei manuellen Buchungen und booking-checkout dieses Backends.
-- Bestehende Buchungen behalten ihren Preis.
-- =============================================================================

update public.booking_tariffs t
set base_price = v.base_price, extra_day_price = v.extra_day_price, updated_at = now()
from (values
  ('economy', 43.00, 4.00),
  ('space', 48.00, 5.00),
  ('business', 56.00, 6.00),
  ('premium', 65.00, 8.00)
) as v (code, base_price, extra_day_price)
where t.code = v.code;
