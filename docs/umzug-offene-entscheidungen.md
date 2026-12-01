# Umzug ins CarHandling-Supabase: offene Entscheidungen

Stand: 01.12.2026. Diese Liste gehört zum Umzug von ParkHandling-Dashboard und -Backend in das CarHandling-Supabase
(`orqkeiveksshijktxepv`). Bitte jede Entscheidung abhaken und die Antwort direkt dahinter eintragen
(`Entscheidung: …, wer, Datum`). Geklärte Punkte bleiben als Nachweis stehen.

Verwandte Unterlagen: [`subdomain-umstellung.md`](subdomain-umstellung.md), [`carhandling-sync.md`](carhandling-sync.md)

## Bereits entschieden

- Ziel ist das CarHandling-Supabase. Der Rechner bleibt die Kundenseite mit Stripe, das Dashboard wird die Mitarbeiter-Ansicht
- Die `bookings`-Tabelle des Rechners ist die Basis. Die Dashboard-Spalten (Quelle, Ankunft, Verlauf, Stellplatz, Schlüssel) kommen dazu
- Die ParkHandling-Migrationen werden nicht einzeln nachgespielt, sondern zu einer zusammengeführten Migration
- Das Dashboard läuft auf Fly unter `team.parkhandling.com`, parallel zu `parkhandling.fly.dev`. Für die Übergangszeit wird nur hinzugefügt, nichts ersetzt
- Adresse und Datenbank werden am selben Termin umgestellt, damit alle Geräte nur einmal neu installiert und angemeldet werden müssen

## Vor dem Start

- [ ] **1. Zugang:** Wer lädt `park.handling@gmail.com` in die CarHandling-Organisation ein, und mit welcher Rolle? Für die Migration reicht Developer
- [ ] **2. Freigabe:** Wer gibt die Änderungen am Live-Projekt frei? Bisher war das Michl
- [ ] **3. Testumgebung:** Bauen wir die Zielstruktur in einem Supabase-Branch des CarHandling-Projekts oder in einem eigenen Testprojekt? Ein Branch setzt einen bezahlten Plan voraus. Stripe läuft dort in beiden Fällen im Testmodus
- [ ] **4. Plan und Erweiterungen:** Im CarHandling-Projekt müssen `pg_cron`, `pg_net` und Vault aktiv sein, sonst laufen Push und die zeitgesteuerten Abläufe nicht. Ist das im aktuellen Plan möglich, und wer trägt die Kosten?
- [ ] **5. Repo öffentlich oder privat:** Das Repo ist heute öffentlich. Kommen Rechner-Code, CarHandling-Schema und Backend-Funktionen dazu, ist ein privates Repo empfehlenswert

## Datenmodell

- [ ] **6. Namenskonflikte:** Tabellen wie `settings` oder `profiles` gibt es womöglich in beiden Projekten. Vorschlag: Bei einem Konflikt kommen die Dashboard-Tabellen in ein eigenes Schema `ops`, statt sie umzubenennen. Endgültig festlegen lässt sich das erst, wenn das CarHandling-Schema einsehbar ist
- [ ] **7. Buchungsstatus:** Der Rechner kennt `paid`, `pending`, `refunded` und `cancelled`, das Dashboard hat eigene Status. Welche Statusliste gilt künftig?
- [ ] **8. Notizen:** Es gibt heute drei Felder: die Kundenanmerkung (`notes`), die `staff_note` des Rechners und die Notiz im Dashboard. Ein gemeinsames internes Feld oder getrennte Felder?
- [ ] **9. Buchungsnummern:** Bleibt `next-booking-ref` eine eigene Backend-Funktion, oder wird die Vergabe eine Datenbankfunktion, die Rechner und Dashboard direkt nutzen?

## Konten und Anmeldung

- [ ] **10. Mitarbeiterkonten:** Ziehen die 11 Konten samt Passwörtern um, oder bekommen alle eine neue Einladung? Neu anmelden muss sich ohnehin jeder
- [ ] **11. PIN des Rechners:** Schalten wir `checkin.html` und `angebote.html` mit dem Umzug ab, oder lassen wir sie übergangsweise parallel laufen? Das hängt an Punkt 12
- [ ] **12. Reihenfolge der neuen Dashboard-Funktionen:** Müssen Festpreis-Angebote, Umsatzzahlen und „Mail erneut senden“ vor dem Umzug im Dashboard sein, oder dürfen sie danach kommen?

## Was entfällt

- [ ] **13. Bitte bestätigen, dass diese Teile wegfallen:**
  - die alte Landingpage (`landing/`) mit ihren Anfragen (`inquiry-submit`) und `booking_tariffs`
  - der PayPal-Rückfall des Rechners auf das ParkHandling-Supabase (`BACKENDS.live` und `BACKENDS.staging` in `index.html`)
  - die PayPal-Version von `booking-checkout` in diesem Repo (nicht verwechseln mit der Stripe-Version bei CarHandling, gleicher Name)
  - `booking-sync`, `booking-ref`, `carhandling-checkin` und `checkin-status`, weil beide Systeme dieselbe Tabelle nutzen

## Dienste

- [ ] **14. Mailversand:** Protokoll-PDFs sind für Resend vorbereitet, die Bestätigungen des Rechners laufen über einen eigenen Weg. Nutzen wir künftig einen Dienst mit einer Absenderadresse?
- [ ] **15. Dateien:** 86 Dateien (etwa 7 MB) ziehen um. Ihre Links in bereits versendeten Protokoll-PDFs gehen dabei verloren. Ist das in Ordnung, oder soll das alte Projekt die Dateien länger lesend bereithalten?
- [ ] **16. Push:** Erzeugen wir neue Push-Schlüssel? Das wäre sinnvoll, weil sich ohnehin alle Geräte neu anmelden
- [ ] **17. GitHub-Deploy:** `SUPABASE_DB_URL` in den Actions und die Supabase-Integration zeigen heute auf ParkHandling. Wer stellt sie auf CarHandling um, und wer verwaltet danach die Secrets?

## Umzugsabend und danach

- [ ] **18. Termin und Ablauf:** An welchem Abend ziehen wir um, und wer informiert das Team? Wie gehen wir mit Parkos-Mails um, die während der Pause eingehen?
- [ ] **19. Rückfall:** Wie lange bleibt das alte ParkHandling-Projekt lesend erhalten? Wann wird es gelöscht, und wann fällt die alte Adresse `parkhandling.fly.dev` weg?
- [ ] **20. Rechner-Code:** Ist Michl einverstanden, dass der Rechner-Code ins Repo kommt? Wird der Rechner künftig aus GitHub ausgeliefert oder weiter über Perplexity?
