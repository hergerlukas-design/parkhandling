# Dashboard auf team.parkhandling.com umstellen

Das Dashboard bleibt die Fly-App `parkhandling` und wird weiter über `.github/workflows/deploy.yml` ausgeliefert.
Neu ist nur die Adresse `https://team.parkhandling.com`. Die alte Adresse `https://parkhandling.fly.dev` läuft
parallel weiter, bis alle Geräte umgestellt sind.

**Grundregel: nur hinzufügen, nichts ersetzen.** `parkhandling.fly.dev` bleibt in der CORS-Liste, bei den
Supabase-Redirects und überall sonst stehen, bis die alte Adresse bewusst abgeschaltet wird.

## Zeitpunkt

Die Umstellung erfolgt **zusammen mit dem Datenbank-Umzug ins CarHandling-Supabase**. Beide Schritte verlangen,
dass jedes Gerät die App neu installiert, sich neu anmeldet und die Benachrichtigungen neu aktiviert, denn
Anmeldung, installierte App und Push-Freigaben hängen jeweils an Adresse und Projekt. Gemeinsam umgestellt muss das
Team das nur einmal machen statt zweimal.

## Warum parkhandling.com

`parkhandling.de` läuft über die Nameserver von Jimdo. Für Domains, die bei Jimdo registriert sind, lassen sich keine
eigenen DNS-Einträge anlegen. `parkhandling.com` liegt bei united-domains, dort sind eigene Einträge möglich. Mail
und bestehende Einträge bleiben vom neuen CNAME unberührt.

## Vorbereitung (vor dem Umzugsabend)

1. **Zertifikat bei Fly anfordern:**
   ```bash
   fly certs add team.parkhandling.com -a parkhandling
   ```
   Fly zeigt an, welche DNS-Einträge nötig sind. Manchmal verlangt Fly zusätzlich einen
   `_acme-challenge`-Eintrag (CNAME `_acme-challenge.team` → Wert aus der Ausgabe). Ob er nötig ist, steht in der
   Ausgabe von `fly certs add` bzw. `fly certs show team.parkhandling.com -a parkhandling`.
2. **DNS bei united-domains (parkhandling.com):**
   - CNAME `team` → `parkhandling.fly.dev`
   - falls verlangt: CNAME `_acme-challenge.team` → Wert von Fly
3. **Zertifikat prüfen:** `fly certs show team.parkhandling.com -a parkhandling` muss „Issued“ melden. Danach
   antwortet `https://team.parkhandling.com/version.json`.

Bis hierhin ändert sich für das Team nichts, beide Adressen zeigen auf dieselbe App.

## Am Umzugsabend

1. **Supabase Auth** (im Zielprojekt) → *Authentication → URL Configuration*:
   - Site URL: `https://team.parkhandling.com`
   - Redirect URLs: `https://team.parkhandling.com/**` **hinzufügen**, `https://parkhandling.fly.dev/**` stehen lassen
2. **Edge-Function-Secrets** (nur falls gesetzt):
   - `BOOKING_ALLOWED_ORIGINS`: `https://team.parkhandling.com` **ergänzen**, vorhandene Einträge behalten
   - `APP_URL` (für `user-invite`): auf `https://team.parkhandling.com` setzen. Ohne `APP_URL` nimmt die Funktion
     die Herkunft der Anfrage, dann funktionieren Einladungen von beiden Adressen
3. **Rechner** (`ticket.html`, Konstante `DASH`): auf `https://team.parkhandling.com` umstellen, damit „Annahme im
   Dashboard“ und „Rückgabe im Dashboard“ direkt auf die neue Adresse führen
4. **Team informieren:** App unter der neuen Adresse neu installieren (iPhone/iPad: Safari → Teilen → „Zum
   Home-Bildschirm“), neu anmelden, *Einstellungen → Benachrichtigungen aktivieren* und *Testbenachrichtigung senden*.
   Aushilfe- und Scanner-Links (QR für Tageszugang) neu erzeugen, sie übernehmen die aktuelle Adresse automatisch

## Bewusst unverändert

- `push_vapid_subject` / `VAPID_SUBJECT` bleibt `https://parkhandling.fly.dev`. Das ist nur die Kontaktangabe für die
  Push-Dienste und hat keinen Einfluss auf die Zustellung
- Interne Edge Functions antworten ohnehin mit `Access-Control-Allow-Origin: *`

## Alte Adresse abschalten (später)

Erst wenn alle Geräte auf der neuen Adresse laufen: `parkhandling.fly.dev` aus CORS-Liste, Redirect URLs und
`BOOKING_ALLOWED_ORIGINS` entfernen. Die Adresse `parkhandling.fly.dev` selbst lässt sich bei Fly nicht abschalten,
optional leitet ein Hinweis oder Redirect im Frontend auf die neue Adresse weiter.
