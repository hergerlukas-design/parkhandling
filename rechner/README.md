# Buchungsrechner (Kundenseiten und Mitarbeiterseiten)

Statischer Stand des öffentlichen Buchungsrechners [parkhandling-rechner.pplx.app](https://parkhandling-rechner.pplx.app), übernommen am 01.12.2026 aus den veröffentlichten Dateien. Ziel: Rechner und Dashboard liegen im selben Repo und später auf einem gemeinsamen Backend (CarHandling-Supabase `orqkeiveksshijktxepv`).

## Herkunft und Bereinigung

- Der Original-Quellcode liegt als App bei Perplexity (nicht in Git). Diese Dateien wurden 1:1 von der Live-Seite abgerufen.
- Entfernt wurden nur Zusätze der Auslieferung: das Perplexity-Bearbeitungsskript (`<script data-pplx-inline-edit>`) und die Cloudflare-E-Mail-Verschleierung (`/cdn-cgi/…`). Die E-Mail-Adressen stehen wieder als normale `mailto:`-Links im Text.
- Inhalt und Logik sind sonst unverändert.

## Seiten

| Datei | Zweck |
|---|---|
| `index.html` | Preisrechner und Buchung (Stripe, PayPal als Ausweichlösung), Festpreis-Angebote (`?angebot=…`), Campus-Übernachtung |
| `ticket.html` | Kundenticket mit QR-Code und Apple-Wallet-Button. Nach PIN-Anmeldung: Annahme, Rückgabe, Notiz, Bestätigung erneut senden |
| `checkin.html` | Mitarbeiterseite: Tag, Woche, Monat mit Kennzahlen, Scanner, Suche |
| `angebote.html` | Mitarbeiterseite: Festpreis-Links erstellen, auflisten, zurückziehen |
| `datenschutz-buchung.html` | Datenschutzhinweise zur Online-Buchung (DE/EN) |
| `ph-common.js`, `ph-staff.css` | Gemeinsamer Code und Stil der Mitarbeiterseiten (PIN-Login, API-Aufruf) |
| `ph-qr.js`, `vendor/` | QR-Erzeugung (`qrcode.js`) und QR-Scanner (`jsQR.js`) |
| `fonts.css`, `fonts/` | Montserrat und Mulish, lokal eingebunden |

## Backend

Alle Aufrufe gehen an die Edge Function `booking-checkout` im CarHandling-Supabase. Deren Code ist **noch nicht** im Repo, dafür fehlt bisher der Zugang zum CarHandling-Projekt.

Verwendete Aktionen: `config`, `register`, `create_checkout`, `checkout_status`, `offer_get`, `ticket`, `staff_login`, `staff_day`, `staff_range`, `staff_lookup`, `staff_update` (`checkin`, `checkout`, `undo_checkin`, `undo_checkout`, `note`), `staff_resend`, `staff_offer_create`, `staff_offer_list`, `staff_offer_cancel`.

Hinweis: `index.html` enthält noch die Backends `live` (`jckewvwnnfwasnxghxsy`) und `staging` (`dfukunnkwnckiisdgwnf`) des ParkHandling-Supabase für den PayPal-Weg. Nach der Zusammenführung bleibt nur CarHandling.

Die Keys in den Dateien sind Publishable Keys und ohnehin öffentlich. Geheime Schlüssel gehören nicht ins Repo.

## Lokal ansehen

```bash
cd rechner && python3 -m http.server 8080   # http://localhost:8080
```

Achtung: Lokal laufen Buchungen gegen das echte Backend.

## Offen

- Deployment aus dem Repo (heute wird über Perplexity veröffentlicht). Bis zur Umstellung ist dieser Ordner nur eine Kopie. Änderungen an der Live-Seite müssen hier nachgezogen werden.
- Edge Functions und Schema aus dem CarHandling-Supabase ergänzen.
