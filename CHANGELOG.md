# Änderungsprotokoll

Alle nennenswerten Änderungen am Park & Fly Manager. Versionierung nach [SemVer](https://semver.org/lang/de/):
`patch` = Fehlerbehebung, `minor` = neue Funktion, `major` = Breaking Change (Pflicht-Update).

## 0.78.0 – 18.12.2026

### Neu
- **Übergabeprotokoll beginnt bei „Bestätigung“:** Ein offenes Übergabeprotokoll öffnet sich immer direkt beim Abschnitt „Bestätigung“ mit dem Vergleich zur Annahme und den Unterschriften – egal ob über Umparken, Scanner, Übersicht oder Fahrzeug. Die übrigen Angaben sind aus der Annahme vorbelegt und darüber erreichbar
- **Eigene Ansicht für Ankünfte/Abholungen:** Aus den Kacheln der Übersicht öffnet sich eine ruhige Liste mit Überschrift „Abholungen heute“ (bzw. „Ankünfte morgen“, „am 21.12.“ …), Zurück-Pfeil zur Übersicht und Link „Alle Buchungen“ – ohne Suchfeld, Import-Knöpfe und Filter-Chips
- **Zeitraum-Filter neutral:** Der Balken „Abholungen/Ankünfte … · Filter aufheben“ in der Buchungsliste ist nicht mehr rot hinterlegt (wirkte wie ein Fehler), sondern neutral umrandet
- **Übergabe beendet mit „Fertig“:** Nach dem Übergabeprotokoll führt „Fertig“ zurück zur Übersicht (statt „Zum Fahrzeug“). „PDF teilen / herunterladen“ steht bei abgeschlossenen Protokollen ganz unten statt in der Kopfzeile
- **„Zustand nicht erfasst“ aus der Annahme übernommen:** Wurde bei der Annahme kein Zustand erfasst (z. B. Schlüssel beim Kunden), startet auch das Übergabeprotokoll mit „nicht erfassen“ – mit Hinweis „Wie bei der Annahme“. Damit fehlen KM- und Tankstand beim Abschließen nicht mehr als Fehler. Umstellen auf „erfassen“ bleibt möglich. Gilt für neu angelegte Übergabeprotokolle
- **Vergleich zur Annahme bei der Unterschrift:** Im Übergabeprotokoll steht der Kasten „Vergleich zur Annahme“ (KM, Tank/Ladestand, neue Schäden) jetzt im Abschnitt „Bestätigung“ direkt vor den Unterschriften – dorthin springt die App beim Übergeben, so sieht man ihn vor dem Unterschreiben
- **Protokoll-Abschluss aufgeräumt:** Nach dem Abschließen steht oben ein grüner Kasten „Annahmeprotokoll abgeschlossen“ (bzw. „… – Fahrzeug übergeben“) mit einer kurzen Zeile zum PDF, darunter ein großer Knopf „Jetzt parken“, der zur Parkplatz-Karte mit Vorschlag führt. Doppelte Meldungen, roter Parkplatz-Vorschlag und die Karte im Protokoll entfallen. „E-Mail erneut senden“ und „PDF neu erstellen & senden“ erscheinen nur noch, wenn das PDF fehlt oder der Versand fehlgeschlagen ist; Admins finden „PDF neu erstellen & senden“ außerdem als kleinen Link ganz unten im Protokoll
- **Zahlung erfassen – Restbetrag klar:** Der Dialog zeigt die Buchung in eigenen Zeilen: Gesamtpreis, bereits bezahlt, Restbetrag. Ist eine Buchung „teilweise bezahlt“, aber die Anzahlung nicht erfasst, trägt man sie ein und der Restbetrag wird ausgerechnet (bisher nur ein leeres Feld „Rest eintragen“). Gespeichert wird die bezahlte Gesamtsumme
- **Tank- und Ladestand im Übergabeprotokoll vorbelegt:** Nach erledigtem Tanken steht der Tankstand auf voll (8/8), nach erledigtem Laden der Ladestand auf 100 %. Ohne Tank- bzw. Ladeaufgabe wird der Stand der Annahme übernommen. Der Wert bleibt im Protokoll änderbar; wurde getankt oder geladen, nachdem der Entwurf gespeichert war, wird der alte Wert ersetzt
- **Zähler in der Übersicht:** Die Kacheln zeigen „erledigt/gesamt“ mit Fortschrittsbalken – Ankünfte: schon angekommen/alle, Abholungen: schon übergeben/alle, Aufgaben heute: heute erledigt/(erledigt + offen). Ist alles erledigt, wird die Zahl grün
- **Übersicht startet wieder mit „Heute“:** Standardansicht ist wieder der heutige Tag, daneben folgt „7 Tage“, dann Morgen und Woche
- **Übersicht – Ankünfte und Abholungen:** Die Kachel „Ankünfte“ öffnet jetzt die Fahrzeugliste mit genau den Buchungen, die im gewählten Zeitraum ankommen (bisher die allgemeine Parken-Auswahl mit vielen Buchungen). Oben stehen die noch nicht angekommenen nach Ankunftszeit, darunter abgesetzt „Schon angekommen“. Bei „Abholungen“ stehen die schon übergebenen nicht mehr oben dazwischen, sondern unten unter „Schon übergeben“
- **Abschluss-Animation bei der Übergabe:** Ist das Rückgabeprotokoll unterschrieben und das Fahrzeug übergeben, fährt es in einer kurzen Animation (gut 2 Sekunden, ohne Ton) aus der Halle, dazu „Fahrzeug übergeben“ mit Kennzeichen. Antippen schließt sie sofort. Bei „Bewegung reduzieren“ erscheint nur ein Standbild, ohne Netz nur der Text. Sie startet sofort nach dem Abschließen (das PDF entsteht danach im Hintergrund), das Video wird schon beim Öffnen des Rückgabeprotokolls vorgeladen; danach springt die Seite ganz nach oben
- **Umparken mit Tausch:** Beim Umparken lässt sich jetzt auch ein belegter Platz antippen. Das dort stehende Fahrzeug wird mit umgeparkt – standardmäßig auf den Platz, der gerade frei wird (Tausch), auf Wunsch auf einen anderen freien Platz. Beide Bewegungen werden zusammen gespeichert: Es gibt keinen halben Tausch. Typischer Fall: Auf E1 steht ein Fahrzeug, das später abgeholt wird als das auf E2 – statt drei Schritten über einen Zwischenplatz genügt ein Tausch. Die Hallenregeln gelten weiter gegenüber allen anderen Fahrzeugen der Spalte. Danach zeigt die App für beide Fahrzeuge, wohin der Schlüssel kommt
- **Nicht erreichbare Hallenplätze mit Bestätigung:** Ein Platz oben, unter dem ein Fahrzeug steht („nur mit Umparken erreichbar“), lässt sich nach Rückfrage trotzdem belegen – beim Umparken, Einchecken und per Scanner. Ebenso Auslagern von oben, solange unten eines steht. Die App vermerkt die Ausnahme als Warnung (Migration `unreachable_confirm`)
- **Umsetz-Aufgabe mit „Tauschen“:** Meldet eine Aufgabe „Umsetzen: X (E1) blockiert Y (E2)“, tauscht ein Knopf die beiden Fahrzeuge direkt; die Aufgabe erledigt sich damit von selbst (Migration `swap_vehicles`)
- **Testdaten für Dev:** Workflow *Dev-Testdaten* erzeugt auf Knopfdruck viele Buchungen in der Dev-Datenbank (Stufen normal, ferien, stress) oder legt die Demo-Daten neu an; „loeschen“ räumt wieder auf. Nur in Dev möglich
- **Eigenes App-Icon für Dev:** Die Dev-App hat das Logo in Gold (Live bleibt silbern-rot), auf dem Home-Bildschirm und im Browser-Tab sofort zu unterscheiden
- **Demo-Daten mit allen Status:** 12 weitere Demo-Buchungen (DEMO-0041 … 0052) zeigen jeden Buchungsstatus, Hol- & Bringservice, offene und erstattete Zahlungen sowie Annahme- und Rückgabeprotokolle

### Behoben
- **Strom wird kassiert:** Nach dem Laden stand der Strom nirgends offen, das Fahrzeug ließ sich ohne Hinweis übergeben. Jetzt: Ist die Lade-Aufgabe erledigt, steht der Strom (geladene kWh × 0,69 €) als offener Betrag an der Buchung – in der Karte „Zusatzleistungen“ als eigene Zeile „Strom (Laden)“. Er sperrt Rückgabeprotokoll und Übergabe wie eine offene Zusatzleistung (auch bei Parkos), bis er mit „Zahlung erfassen“ kassiert ist oder ein Admin freigibt. Die Lade-Aufgabe nennt den Betrag gleich beim Abschließen. Wird sie wieder geöffnet, ist der Betrag bis zum erneuten Abschluss weg; bezahlter Strom bleibt fest. Bezahlter Strom zählt in der Auswertung zum Umsatz (Migration `charging_energy_billing`)
- **Tanken wird kassiert:** Beim Erledigen der Tank-Aufgabe fragt die App nach dem Betrag laut Tankbeleg. Er steht danach wie der Strom offen an der Buchung (Zeile „Tanken (Tankbeleg)“ in Zusatzleistungen und Zahlung), sperrt die Übergabe bis zur Zahlung und wird mit „Zahlung erfassen“ zusammen mit allem anderen kassiert. Bezahlte Beträge bleiben fest; in der Auswertung zählt Tanken wie eine Zusatzleistung (Migration `fuel_cost_billing`)
- **„Neu unterschreiben“ kleiner:** Ist schon unterschrieben, steht im Protokoll nur noch ein kleiner Link statt eines großen Knopfs – kein versehentliches Neu-Unterschreiben mehr
- **Laden, Aufbereitung und Übergabe mit eigener Platzansicht:** Unter der Geländekarte stehen drei kompakte Karten (Belegung, roter Punkt bei Abholung heute). Antippen öffnet wie bei Halle und Hof eine eigene Ansicht, in der jedes Fahrzeug als Kachel steht – auch alle in der Übergabezone (bisher nur eines und „+1“) – und freie Plätze gestrichelt. Antippen öffnet genau dieses Fahrzeug zum Umparken oder Auschecken. Gleiches beim Platzwählen im Umparken und Einchecken
- **Zahlung aufgeschlüsselt:** Im Fahrzeug-Detail steht unter „Zahlung“ jetzt genau, was bezahlt und was offen ist: Buchung (bezahlt, offen oder „x € bezahlt · y € offen“), Zusatzleistungen, Strom mit kWh und „Offen gesamt“. **Eine Zahlung für alles:** „Zahlung erfassen (Betrag)“ kassiert Buchung, Zusatzleistungen und Strom in einem Schritt mit einer Zahlungsart – im Fahrzeug-Detail und im Rückgabeprotokoll. Der Dialog listet die Posten mit Gesamtsumme; bei teilweise bezahlten Buchungen mit erfasstem Betrag ist nur der Rest vorgeschlagen
- **Demo- und Testdaten mit Annahmeprotokoll:** Jedes angenommene Demo- und Testfahrzeug hat jetzt ein abgeschlossenes Annahmeprotokoll (vorher fehlte es z. B. bei DEMO-0014, obwohl das Fahrzeug heute rausgeht)
- **Suche findet Teile des Kennzeichens:** In der Buchungsliste findet „5384“ jetzt auch „M-MP 5384“ (bisher nur vom Anfang her, also „MMP5…“). Buchungsnummern ebenso als Teilstück

## 0.77.0 – 18.12.2026

### Neu
- **Dev-Umgebung für neue Funktionen:** Eigene App unter https://parkhandling-developer-view.fly.dev mit eigener Datenbank (Supabase-Projekt `parkhandling-staging`, nur Testdaten). Neue Funktionen kommen zuerst über den Branch `develop` dorthin und erst danach live. Ein Push auf `develop` spielt fehlende Migrationen ein, liefert Edge Functions und App aus (Workflow `deploy-dev.yml`); von Hand lässt sich jeder Branch nach Dev bringen. Live ist davon nicht betroffen
- Die Dev-App ist nicht zu verwechseln: oranger Balken „DEV-Umgebung · nur Testdaten“ über jeder Seite (auch bei der Anmeldung), eigener Name „Park & Fly DEV“ auf dem Home-Bildschirm, orange Browserleiste. Mails gehen dort immer nur an die Testadresse und ohne Kopie an den Betrieb

### Geändert
- Migration `parkos_product_ueberdacht` (Parkos-Parkform „Shuttle-Transfer (Überdacht)“ = Halle mit Shuttle) liegt jetzt im Repo. Sie war am 09.12. direkt in der Datenbank eingespielt worden; in Live ändert sich nichts

## 0.76.1 – 18.12.2026

### Behoben
- **Laden nachbuchen mit Preis:** Bei der Zusatzleistung „Laden“ ist die Ladepauschale von 10,00 € vorausgefüllt, wie im Rechner. Der Hinweis nennt Ladeziel und Strompreis (0,69 €/kWh, Abrechnung bei Rückgabe); beides lässt sich ändern

## 0.76.0 – 18.12.2026

### Neu
- **Karte „Zusatzleistungen“ in der Buchung:** Im Fahrzeug-Detail lassen sich Leistungen nachbuchen (Leistung wählen, Preis, optional Hinweis). Die Leistung wird wie gewohnt als Aufgabe angelegt. Nachgebuchte Leistungen werden **extra bezahlt**: Bis zur Zahlung steht die Buchung in Übersicht und Fahrzeugliste nicht auf „Bezahlt“ (bezahlte Buchungen zeigen „Teilweise“, die Übersicht „Zahlung offen“), auch bei Parkos-Buchungen. **Zahlung erfassen** in der Karte kassiert alle offenen Zusatzleistungen auf einmal (bar, Karte vor Ort, PayPal, Überweisung). Unbezahlte Zusatzleistungen lassen sich stornieren, bezahlte nicht mehr
- **Übergabe erst nach Zahlung der Zusatzleistungen:** Offene Zusatzleistungen sperren Rückgabeprotokoll und Übergabe wie eine offene Zahlung (auch bei Parkos); im Protokoll gibt es dafür „Zahlung erfassen“, ein Admin kann wie bisher mit Begründung freigeben. Scanner und Protokoll warnen mit dem offenen Betrag

### Geändert
- **Auswertung mit Zusatzleistungen:** Bezahlte Zusatzleistungen zählen zum Umsatz (beim Anreisetag der Buchung, Kachel „Umsatz“ zeigt den Anteil), offene zu den offenen Zahlungen. Eine Buchung mit offener Zusatzleistung zählt als Anreise ohne Zahlung
- Abgleich aus Parkos bzw. Rechner storniert nachgebuchte Zusatzleistungen nicht mehr (Migration `extra_services`, in der Live-Datenbank eingespielt)

## 0.75.1 – 17.12.2026

### Geändert
- **Protokoll-Mails:** Unter dem Text steht nur noch die Signatur. Das kleine Logo mit „ParkHandling Park & Fly MUC“ darüber ist weg; der Briefkopf oben bleibt

## 0.75.0 – 17.12.2026

### Neu
- **Briefkopf und Signatur in Protokoll-Mails:** Die Mails kommen jetzt gestaltet an: oben das ParkHandling-Logo mit rotem Strich, darunter der Vorlagentext und am Ende die Firmen-Signatur (Adresse, Anfahrt, Telefon, Mail, Web, Handelsregister, Geschäftsführer) mit anklickbaren Links. Das Logo hängt direkt an der Mail und wird ohne Nachladen angezeigt; eine Textfassung ohne Gestaltung ist für einfache Mailprogramme mit dabei
- Die Signatur steht in der Einstellung `mail_signature` und lässt sich ohne neue Version ändern (Migration `mail_signature`)

## 0.74.1 – 17.12.2026

### Neu
- **Protokoll-Mails mit fester Kopie:** Jede Protokoll-Mail geht sichtbar in CC an fly@parkhandling.com. Die Adresse steht in der Einstellung `mail_cc` (mehrere durch Komma, leer = keine Kopie) und lässt sich ohne neue Version ändern (Migration `mail_cc`)

## 0.74.0 – 17.12.2026

### Neu
- **E-Mail-Versand per SMTP:** Protokoll-Mails (PDF im Anhang) können jetzt über das eigene Postfach verschickt werden (z. B. IONOS, Strato, All-Inkl.), nicht nur über Resend. Einrichtung über Secrets der Edge Functions: `MAIL_PROVIDER=smtp`, `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT` (465, SSL – Port 25/587 sind bei Supabase gesperrt), `SMTP_USER`, `SMTP_PASSWORD`. Fehler des Mailservers stehen wie bisher im Protokoll (E-Mail-Status); fehlen Secrets, nennt der Status ihre Namen

## 0.73.0 – 17.12.2026

### Geändert
- **Übersicht, Aktionen als Menü:** Annehmen/Abgeben und Shuttle stehen nicht mehr als einzelne Knöpfe in jeder Zeile, sondern im Menü **Aktionen ▾**. Es schließt bei Tippen daneben, Escape oder Scrollen und öffnet sich nach oben, wenn unten kein Platz ist

## 0.72.1 – 17.12.2026

### Geändert
- **Übersicht, mehrere Tage:** Die Tage im Ablauf sind deutlich abgesetzt: eigener Kopf mit ausgeschriebenem Wochentag, Datum, Marke „heute“/„morgen“ und den Zahlen (Ankünfte, Abholungen) als Marken; Abstand zwischen den Tagen; der heutige Tag ist farbig hinterlegt

## 0.72.0 – 17.12.2026

### Geändert
- **Schlüssel beim Kunden = keine Aufgaben:** Hat der Kunde den Schlüssel mitgenommen (Schalter im Annahmeprotokoll oder auf der Fahrzeugseite), werden für die Buchung keine Aufgaben angelegt – weder aus gebuchten noch aus nachgebuchten Leistungen (Aufbereitung, Laden, Tanken). Schon vorhandene offene oder begonnene Aufgaben werden storniert. Kommt der Schlüssel doch zu uns (Schalter aus), entstehen die Aufgaben der gebuchten Leistungen wieder. Shuttle-Fahrten bleiben unberührt (Migration `key_with_customer_no_tasks`)

## 0.71.0 – 17.12.2026

### Geändert
- **Neue Platz-Codes außen:** Hof-Plätze heißen jetzt **H1-01 …** (vorher A1-01), Parkplatz Nord **N1-01 …** (vorher B1-01). Gilt für Lageplan, Schlüsselfächer, QR-Etiketten und neu angelegte Plätze (Migration `outdoor_codes_hof_nord`). Bereits gedruckte Schilder und Schlüsselanhänger mit A/B werden beim Scannen weiterhin erkannt und auf H/N umgesetzt. Neue Etiketten lassen sich über die Seite /schluesselanhaenger drucken

## 0.70.0 – 17.12.2026

### Geändert
- **Hof zuerst:** Beim Parken (und in der Empfehlung im Annahmeprotokoll) wird für alle Außen-Buchungen – Outdoor und Outdoor mit Car-Cover – zuerst ein freier Platz im **Hof** vorgeschlagen, bis der Hof voll ist. Erst dann kommt **Parkplatz Nord**. Bisher bekam Outdoor (Economy) direkt Parkplatz Nord vorgeschlagen. Halle unverändert

## 0.69.2 – 17.12.2026

### Geändert
- **Übersicht:** Der Knopf heißt nur noch „Shuttle“, ohne Uhrzeit (die Uhrzeit steht weiter im Tooltip)

## 0.69.1 – 17.12.2026

### Behoben
- **Schlüssel im PDF:** Hat der Kunde den Schlüssel mitgenommen, steht im Annahme-PDF unter Bemerkungen „Schlüssel: vom Kunden mitgenommen (Zustand daher nicht erfasst)“

## 0.69.0 – 17.12.2026

### Neu
- **Karte „Schlüssel“ im Annahmeprotokoll:** Über dem Zustand gibt es den Schalter **Schlüssel mitgenommen**. An: Die Buchung wird als „Schlüssel beim Kunden“ markiert (wie auf der Fahrzeugseite, Fach bleibt leer) und der Zustand wird automatisch nicht erfasst. Aus: Schlüssel wieder bei uns, Zustand wird wieder erfasst

## 0.68.0 – 17.12.2026

### Geändert
- **Tarife wie im Rechner:** Economy 43 € bis 5 Tage, danach 4 €/Tag; Economy + 48 € / 5 €; Business 56 € / 6 €; Premium 65 € / 8 €. Neu wie im Rechner: Economy ab 15 Tagen kostet 84 € für 15 Tage, danach je 4 €. Gilt für den Preisvorschlag bei manuellen Buchungen (mit Aufschlüsselung) und den Checkout dieses Backends. Bestehende Buchungen behalten ihren Preis (Migration `tariffs_rechner_dezember`)

## 0.67.0 – 17.12.2026

### Neu
- **Schritt „Shuttle starten“ nach der Annahme:** Hat die Buchung eine offene Shuttle-Hinfahrt zum Flughafen, kommt nach dem Parken (Protokoll → Platz wählen) ein dritter Schritt. Er zeigt Fahrt, Uhrzeit, Personen und Status. **Shuttle starten** setzt die Fahrt auf „unterwegs“ (ohne eingeteilten Fahrer wird, wer startet, Fahrer) und öffnet sie in der Fahreransicht. **Fahrt ansehen** öffnet sie in der Dispo, ohne zu starten. Läuft die Fahrt schon, geht es direkt zur Fahrt. Hol- & Bring ist ausgenommen

### Geändert
- **Ort im Protokoll:** Schreibweise jetzt „Park&Fly Münchner Strasse 60, 85467 Neuching“. Bereits gespeicherte Protokolle behalten ihren Ort

## 0.66.0 – 17.12.2026

### Neu
- **Shuttle-Wochenübersicht:** Neue Ansicht **Woche** auf der Shuttle-Seite (neben Dispo und Fahrer). Zeigt Montag bis Sonntag mit Kalenderwoche und ‹ › zum Blättern. Je Tag: Fahrten und Personen, Hinweise „ohne Fahrer“ und „überbucht“, darunter jede Fahrt mit Uhrzeit, Hin/Rück, Belegung (bzw. Terminal bei Hol- & Bring), Fahrer und Status. Oben die Summen der Woche (Hin/Rück getrennt). Tippen auf einen Tag öffnet dessen Dispo, tippen auf eine Fahrt springt direkt zu ihr

## 0.65.0 – 17.12.2026

### Neu
- **Knöpfe in der Übersicht:** Im Ablauf hat jede offene Ankunft den Knopf **Annehmen** (öffnet das Annahmeprotokoll) und jede offene Abholung den Knopf **Abgeben** (öffnet das Rückgabeprotokoll). Buchungen mit Shuttle oder Hol-/Bring-Service haben zusätzlich **Shuttle HH:MM**: Er öffnet die Shuttle-Seite am richtigen Tag, die Fahrt ist markiert und wird angescrollt
- **Shuttle in den Aufgaben:** Die Shuttle- und Hol-/Bring-Fahrten von heute stehen als Karten im Aufgaben-Board (geplant → Offen, unterwegs → In Arbeit, erledigt → Erledigt heute), zeitlich zwischen den Aufgaben einsortiert, mit Terminal, Kennzeichen, Personen und Fahrer. Neuer Filter „Shuttle“. Tippen öffnet die Fahrt im Shuttle

## 0.64.0 – 17.12.2026

### Neu
- **Shuttle in den Buchungen:** Buchungen mit Shuttle tragen ein Badge „Shuttle · 2 P.“ (mit Personenzahl), Buchungen mit Hol-/Bring-Service ein Badge „Hol-/Bring“, in der Tabelle und auf den Karten
- **Filter „Shuttle“:** Zeigt nur Buchungen mit Shuttle oder Hol-/Bring-Service, auch noch nicht angekommene, sortiert nach Abholung
- **Ladestand in der Lade-Aufgabe:** Laden-Aufgaben zeigen den Ladestand aus dem Annahmeprotokoll (z. B. „Ladestand bei Annahme: 35 %“), Tanken-Aufgaben den Tankstand (z. B. „2/8“), auf der Karte und im Aufgaben-Fenster. Ohne erfassten Zustand steht dort nichts
- **Uhrzeit auf den Aufgaben-Karten:** Die Fälligkeit steht jetzt wie im Aufgaben-Fenster mit Uhrzeit, z. B. „bis 24.12. 18:00“ (heute nur „bis 18:00“)
- **Terminal im Shuttle größer:** Das Terminal (z. B. „T2“) steht in den Fahrgastzeilen und bei Hol-/Bring-Fahrten als große, dunkle Marke, auch in der Fahreransicht

### Behoben
- **Kachel „Abholungen“ in der Übersicht:** Ein Klick zeigte immer nur die Abholungen von heute („Heute raus“), auch wenn die Kachel z. B. 7 Tage zählte. Jetzt öffnet „Buchungen“ genau die Abholungen des gewählten Zeitraums (Hinweis oben mit „Filter aufheben“)

## 0.63.0 – 17.12.2026

### Neu
- **Übergabe nur bezahlt:** Ist eine Buchung „offen“ oder „teilweise“ bezahlt, lässt sich das Rückgabeprotokoll nicht abschließen und das Fahrzeug nicht übergeben (auch nicht über andere Wege, die Datenbank prüft mit). Parkos ist ausgenommen (Zahlung über das Portal), „Erstattet“ bleibt ein Hinweis
- **Zahlung im Rückgabeprotokoll erfassen:** Bei offener Zahlung zeigt das Protokoll über dem Knopf „Abschließen“ einen roten Kasten mit „Zahlung erfassen“ (bar, Karte vor Ort, PayPal, Überweisung). Das geht jetzt auch für Aushilfen
- **Admin-Ausnahme:** Admins können mit „Ohne Zahlung übergeben …“ und einer Begründung freigeben, z. B. bei Zahlung per Rechnung. Die Begründung steht in den Bemerkungen des Rückgabeprotokolls (PDF)
- **„Zahlung offen“ auf den Buchungskarten:** Smartphone und iPad zeigen offene Zahlungen jetzt auch in der Kartenansicht

### Geändert
- **Buchungen auf dem iPad einspaltig:** Die Karten stehen auf dem iPad untereinander wie auf dem Smartphone

## 0.62.3 – 17.12.2026

### Behoben
- **Auswertung lädt wieder:** Statt der Zahlen kam die Meldung „Could not embed because more than one relationship was found for 'bookings' and 'tasks'“. Aufgaben hängen über zwei Verknüpfungen an Buchungen (die eigene Buchung und bei Umsetz-Aufgaben die blockierte Buchung). Die Auswertung nimmt jetzt ausdrücklich die eigene Buchung (für „E-Auto-Laden“)

## 0.62.2 – 17.12.2026

### Geändert
- **Buchungen auf dem iPad als Karten:** Auf Touch-Geräten (iPad) zeigt „Buchungen“ jetzt die Karten wie auf dem Smartphone, nebeneinander in zwei Spalten (auf großen iPads quer in drei). Am Rechner mit Maus bleibt die Tabelle

## 0.62.1 – 17.12.2026

### Geändert
- **Neue Namen für die Außenbereiche:** „Außen vorne“ heißt jetzt **Hof**, „Außen rechts“ heißt **Parkplatz Nord** (Geländekarte, Platzansicht, Fahrzeug, Dashboard, Einstellungen)

## 0.62.0 – 17.12.2026

### Neu
- **Grund für gesperrte Plätze:** Beim Sperren eines Platzes kann ein Grund eingetragen werden (optional, z. B. „Wasserschaden“). Er steht in der Platzansicht, beim Hovern über dem Platz und in der Meldung, wenn jemand dort parken will. Beim Freigeben wird der Grund gelöscht

## 0.61.2 – 17.12.2026

### Geändert
- **Parken abbrechen führt zurück:** „Abbrechen“ in „Fahrzeug parken“ geht dorthin zurück, woher man kam (z. B. von „Ankünfte“ im Dashboard), statt immer auf die Parkplätze. Nur ohne vorherige Seite geht es zu den Parkplätzen
- **Ort im Protokoll:** Vorgabe ist jetzt „Park&Fly Münchnerstrasse 60, 85467 Neuching“ (bei der Rückgabe mit „→ Kunde“). Bereits gespeicherte Protokolle behalten ihren Ort
- **Protokoll-Kopfzeile bleibt stehen:** Kennzeichen, Speicherstatus und PDF-Knopf bleiben beim Scrollen im Annahme- und Rückgabeprotokoll oben sichtbar
- **Kein Tank-Foto ohne Zustand:** Ist „Zustand erfassen“ aus, entfällt das Foto Tank-/Ladestand im Formular und im PDF
- **Uhrzeit bei der Unterschrift im PDF:** Unter den Unterschriften steht jetzt Datum und Uhrzeit des Abschlusses (z. B. „17.12.2026, 14:35 Uhr“), auch bei der Rückgabe
- **Fehler beim Abschließen unten:** Fehlt beim Abschließen etwas (z. B. Unterschrift, Kilometerstand), erscheinen die Hinweise direkt über dem Knopf „Abschließen“ statt oben auf der Seite
- **Nach dem Abschließen nach oben:** Ist das Protokoll abgeschlossen, scrollt die Seite zum Abschluss-Kasten oben, wo bei der Annahme „Parken auf …“ steht. Darunter zeigt die Annahme jetzt gleich die Geländekarte: Zone und Platz antippen führt direkt zum Parken auf diesem Platz

## 0.61.1 – 15.12.2026

### Geändert
- **Desktop: Karte weicht nach rechts aus:** Beim Antippen einer Zone gleitet die Geländekarte verkleinert an den rechten Rand, die Platzansicht erscheint links daneben (vorher umgekehrt)

## 0.61.0 – 15.12.2026

### Geändert
- **Neues Luftbild für die Geländekarte:** Die Karte zeigt jetzt ein Drohnenbild senkrecht von oben statt der Schrägansicht. Halle 2, Außen vorne und Außen rechts sind darauf neu eingezeichnet und dadurch deutlich größer und leichter anzutippen. Reicht das Bild neben den Zonen nicht für 10 px Rand, endet der Ausschnitt am Bildrand

## 0.60.1 – 15.12.2026

### Geändert
- **Geländekarte schmaler:** Links und rechts ist das Luftbild so beschnitten, dass auf dem Bildschirm 10 px neben den antippbaren Zonen bleiben (auf Handy und Desktop gleich, der Ausschnitt richtet sich nach der angezeigten Breite). Die Karte wird dadurch bei gleicher Breite höher, die Zonen größer

## 0.60.0 – 15.12.2026

### Geändert
- **Einchecken mit der Geländekarte:** Der Schritt „Platz wählen“ zeigt die Geländekarte statt der Reiter Halle / Außen / Arbeitsorte. Ist ein Platz vorgeschlagen, ist seine Zone gleich offen und der Platz markiert; „← Karte“ führt zur Übersicht, um einen anderen Platz zu wählen. Laden, Aufbereitung und Übergabe stehen als Karten unter der Karte. Der Vorschlag-Knopf öffnet die Zone des Vorschlags

## 0.59.0 – 15.12.2026

### Geändert
- **Umparken nur noch über die Karte:** „Umparken“ (in Parkplätze und in der Fahrzeug-Detailansicht) zeigt die Geländekarte: Zone antippen, dann den neuen Platz; Laden, Aufbereitung und Übergabe stehen als Karten darunter. Die Eingabe eines Platz-Codes und die Auswahlknöpfe entfallen beim Umparken. Ein Platz, der nicht geht (belegt, gesperrt, Duplex oben über einem Fahrzeug), wird beim Antippen sofort mit Grund angezeigt
- **Zurück zur Karte über das Menü:** In einer Platzansicht (z. B. Halle 2) führt ein erneuter Tipp auf „Parkplätze“ in der Navigation zurück zur Geländekarte; ein offenes Detailpanel schließt dabei
- **Auschecken** bietet nur noch Übergabezone, Hol- & Bringservice und Übergeben; „Anderer Parkplatz“ ist dort entfallen (dafür gibt es Umparken)

## 0.58.0 – 15.12.2026

### Neu
- **Plätze sperren:** In „Parkplätze“ einen Platz gedrückt halten (am Desktop: Rechtsklick) und bestätigen. Gesperrte Plätze sind schraffiert mit Schloss, werden nicht vorgeschlagen, zählen nicht zur freien Kapazität (Karte, Website-Verfügbarkeit) und lassen sich nicht belegen, auch nicht über Einchecken oder Umparken. Ein Fahrzeug, das schon dort steht, bleibt stehen. Freigeben genauso per Gedrückthalten oder im Detailpanel („Sperre aufheben“; dort auch „Platz sperren“). Gilt für Hallen- und Außenplätze; sperren dürfen Admins und Personal, keine Aushilfen

### Geändert
- **Smartphone:** Geländekarte und die drei Arbeitsorte stehen unten über der Navigation statt oben, damit sie mit dem Daumen erreichbar sind
- **Halle 2 zählt vom Tor aus:** R1 und Einzel 1 stehen unten am Tor, R4 und Einzel 4 hinten
- **Kleine Hallenkacheln:** Kennzeichen und Datum laufen nicht mehr über die Kachel hinaus; bei großer Schrift wird die Kachel höher, Duplex und Einzelplätze bleiben auf einer Höhe. „Nur mit Umparken“ heißt in der Kachel „Umparken“ statt „gesperrt“, damit es nicht mit einer echten Sperre verwechselt wird

### Datenbank
- Migration `20261215000200_location_lock.sql`: Spalten `locations.locked`, `locked_at`, `locked_by`; Funktion `set_location_locked`; gesperrte freie Plätze bekommen den Status `blocked`; `location_board` liefert `locked`; `suggest_hall_location` überspringt gesperrte Plätze; ein Trigger lehnt das Einparken auf gesperrten Plätzen ab. **Vor dem Deploy einspielen**

## 0.57.0 – 15.12.2026

### Neu
- **Parkplätze über die Geländekarte:** Die Seite zeigt das Drohnenfoto des Geländes (Münchner Str. 60) mit antippbaren Zonen: Halle 2 (mittleres Drittel der großen Halle), Außen vorne, Außen rechts. Jede Zone zeigt die Belegung (z. B. 14/40), ist nach Auslastung grün, orange oder rot eingefärbt und hat einen roten Punkt, wenn dort heute eine Abholung ansteht. Halle 1 (rechts) und Halle 3 (links) haben noch keine Plätze und sind ausgeblendet; das Wohnhaus ist keine Zone
- **Nur noch ein Weg zu den Plätzen:** Die Reiter „Halle · Regale / Außen / Arbeitsorte“ und die Belegungsanzeigen oben entfallen. Zone antippen öffnet ihre Platzansicht (Halle 2 → Duplex und Einzelplätze, Außen vorne → Außen A, Außen rechts → Außen B), „← Karte“ führt zurück. Unter der Karte stehen nur noch drei kleine Karten in einer Zeile: Laden, Aufbereitung und Übergabe, jeweils mit Belegung und den Kennzeichen darin (antippen öffnet den Platz). Puffer und „unterwegs“ werden dort nicht mehr angezeigt
- Links mit `?platz=…` (Scanner, Fahrzeugdetail, Aufgaben) öffnen direkt die Zone des Platzes
- **Desktop (ab 1024 px):** Ohne Auswahl füllt die Geländekarte die ganze Breite, darunter die drei Arbeitsorte. Zone antippen: Die Karte gleitet verkleinert nach links, die Platzansicht erscheint rechts daneben; „Karte groß“ klappt sie wieder zu. Die gezeigte Zone ist auf der Karte markiert, das Detailpanel eines gewählten Platzes erscheint unter der Karte. Außenplätze richten die Spaltenzahl nach der verfügbaren Breite
- **Einheitliche Namen:** „Außen A“ heißt überall „Außen vorne“, „Außen B“ heißt „Außen rechts“, wie auf der Karte; die Angaben „mit/ohne Plane“ entfallen dabei (Platzansicht, Einstellungen „Stellplätze: Halle & Außenfläche“, Heute-Ansicht). Die Platzcodes A…/B… bleiben gleich
- Außenplätze auf dem Smartphone: Kennzeichen brechen um statt abgeschnitten zu werden („M-AB“ / „1234“), darunter nur das Abholdatum
- **Halle 2 als Draufsicht:** an der linken Wand 4 Duplex-Buchten mit 2 Ebenen (R1–R4, je Bucht eine Zeile mit einer kleinen Kachel für oben und unten), an der rechten Wand 4 Einzelplätze ohne Ebene (Einzel 1–4, Code R5-E1 … R8-E1), dazwischen die Fahrgasse, unten das Tor zum Vorplatz. Konflikte in einer Duplex-Bucht sind rot umrandet. Auf dem Smartphone bleibt die Aufteilung gleich, Kennzeichen brechen um
- Einstellungen → Stellplätze: „Halle 2“ mit Duplex, Ebenen und Einzelplätzen
- Zuordnung Zone → Bereich steht in `src/lib/siteMap.ts` und lässt sich dort ändern

### Datenbank
- Migration `20261215000100_hall_floor_places.sql`: `set_hall_layout(Regale, Ebenen, Bodenplätze)`. Einzelplätze (Bodenplätze) sind Regale mit nur Ebene 1; Regal-Logik, Vorschläge, QR-Codes und Schlüsselfächer bleiben unverändert
- **Bestehende Datenbank umstellen:** Nach der Migration unter Einstellungen → Stellplätze Halle 2 auf **4 Duplex × 2 Ebenen + 4 Einzelplätze** stellen. Plätze, die wegfallen, werden deaktiviert, nicht gelöscht; stehen dort Fahrzeuge, verlangt die App vorher das Umsetzen
- `seed.sql` legt für neue Datenbanken gleich 4 × 2 + 4 an, `demo.sql` belegt Halle 2 (Konflikt-Beispiel jetzt in R4)

## 0.56.0 – 12.12.2026

### Geändert
- **Übersicht zeigt standardmäßig die nächsten 7 Tage** (heute plus 6 Tage). Neuer erster Knopf „7 Tage“; „Heute“, „Morgen“ und „Woche“ bleiben wählbar. Mit ‹ › geht es in 7-Tage-Schritten weiter
- **Ablauf über mehrere Tage nach Tagen gegliedert:** je Tag eine Zwischenzeile, z. B. „Mo 14.12. · morgen · 3 Ankünfte · 2 Abholungen“ (auch in der Wochenansicht)

### Behoben
- „Zahlung offen“ unter „Braucht Aufmerksamkeit“ erscheint in der Wochen- und 7-Tage-Ansicht nur für Abholungen von heute (bisher für alle Abholungen des Zeitraums)

## 0.55.2 – 12.12.2026

### Sicherheit
- **Dependabot-Warnungen zu `glob` und `minimatch` behoben** (GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g, GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4, alle „moderate“). Beide stecken nur im Build-Werkzeug für den Service Worker (`vite-plugin-pwa` → `workbox-build`). Dependabot konnte sie nicht selbst aktualisieren, weil `workbox-build` `glob@^11` verlangt. Jetzt erzwingt `overrides` in `package.json` `glob@14.0.9` (mit `minimatch@11.0.12`); der Service Worker enthält unverändert dieselben 22 Dateien
- `terser` auf 5.51.4 (GHSA-6jpm-p5cq-9q44)
- `npm audit`: 0 Lücken. Die `overrides` können entfallen, sobald `workbox-build` selbst eine sichere `glob`-Version verlangt

## 0.55.1 – 12.12.2026

### Geändert
- **Geöffnete Buchung: Kopfzeile zeigt nur Name und Zeitraum (von – bis), darunter die Buchungsnummer.** Kennzeichen, Fahrzeug und Status stehen jetzt oben in der Karte „Buchung“

## 0.55.0 – 12.12.2026

### Geändert
- **Buchungsliste neu angeordnet:** Oben steht der **Name des Kunden**, darunter die **Buchungsnummer**, danach **Fahrzeug und Kennzeichen**. Ankunft und Abholung bleiben wie bisher. Auf dem Desktop heißen die Spalten jetzt „Kunde / Buchung“ und „Fahrzeug / Kennzeichen“

### Behoben
- **Keine doppelten Parkos-Buchungen mehr:** Der Rechner spielt Parkos-Buchungen jetzt selbst ein (Notiz „Parkos #…“). Kam dieselbe Reservierung schon über die Parkos-Mail, wird diese Buchung zur Rechner-Buchung (Verlauf, Aufgaben und Stellplatz bleiben), statt eine zweite anzulegen. Eine Parkos-Mail zu einer Buchung, die schon über den Rechner kam, legt nichts mehr an: Die Auszahlung wird übernommen, Umbuchungs- und Stornomails stehen zur Prüfung an der Rechner-Buchung
- **Parkos-Buchungen aus dem Rechner stehen auf „Bezahlt“**, wenn laut Rechner bei Parkos vorausbezahlt wurde (Zahlungsart „parkos“ oder „vorausbezahlt“ in der Notiz). „Bei Ankunft kassieren“ bleibt offen
- Die Liste zeigt bei diesen Buchungen den Chip **Parkos** und die Parkos-Nummer; Suche auch nach der Parkos-Nummer. In der Auswertung zählen sie im Kanal Parkos, mit der Auszahlung laut Mail

### Datenbank
- Migration `20261212000100_parkos_via_rechner.sql`: Spalte `bookings.portal_ref`, `sync_external_booking` und `import_booking_mail` erkennen Parkos-Buchungen aus dem Rechner, Ansicht `booking_list` mit `portal_ref`
- Einmalig: Parkos-Nummer und Zahlungsstand bestehender Rechner-Buchungen aus der Notiz nachgetragen; bestehende Doppel zusammengeführt (die Kopie aus der Parkos-Mail wird gelöscht, solange mit ihr noch nichts passiert ist; Auszahlung und Import-Protokoll wandern an die Rechner-Buchung)
- Live eingespielt am 12.12.2026: 5 Doppel zusammengeführt, 8 Rechner-Buchungen als Parkos erkannt (5 bezahlt, 3 „bei Ankunft kassieren“)

### Betrieb
- Parkos-Buchungen kommen jetzt über den Rechner; die **Parkos-Mail ist nur noch Backup** (z. B. falls der Rechner eine Buchung nicht schickt) und liefert die Auszahlung laut Parkos

## 0.54.2 – 02.12.2026

### Sicherheit
- **Vite auf 8.4.1 angehoben** (vorher 8.3.8): schließt die kritische Lücke im Dev-Server (GHSA-p4f5-76q4-ffq7 / CVE-2026-140097, Remote Code Execution) und GHSA-qppr-rxr4-jjq2. Dazu `@vitejs/plugin-react` 6.3.0, `@tailwindcss/vite`/`tailwindcss` 4.3.5, `vitest` 5.1.2. Der Dev-Server lauscht weiterhin nur auf localhost (kein `server.host`, kein `--host`)

## 0.54.1 – 01.12.2026

### Behoben
- **Übersicht zeigt überfällige Rückgaben:** Ein Fahrzeug, dessen Abholung an einem früheren Tag war und das in der App noch nicht übergeben ist, erscheint jetzt rot unter „Braucht Aufmerksamkeit“ („Rückgabe offen“, mit Hinweis, wenn der Kunde den Schlüssel hat). Bisher zeigte die Übersicht nur Abholungen des gewählten Tages; in der Buchungsliste stand das Fahrzeug schon unter „Rückgabe offen“

## 0.54.0 – 01.12.2026

### Neu
- **Zahlung an der Buchung wie im Rechner:** Zahlungsart (Karte, Klarna, PayPal, Link …), bezahlter Betrag und Datum stehen unter „Zahlung“. Bei Rechner-Buchungen zusätzlich der Stand der **Bestätigungsmail** (gesendet am …, Fehler oder noch nicht gesendet)
- **„Zahlung erfassen“** bei offenen Buchungen: Zahlungsart (PayPal, bar, Karte vor Ort, Überweisung) und Betrag wählen, die Buchung steht danach auf „Bezahlt“. Gedacht für den PayPal-Ausweichweg des Rechners und für Telefonbuchungen. Leere Angaben aus dem Rechner überschreiben eine so erfasste Zahlung nicht
- **Interne Notiz aus dem Rechner** (Ticket-Seite) erscheint als „Notiz im Rechner“

### Behoben
- **Notiz wird nicht mehr vom Rechner überschrieben**, sobald das Team sie in der App geändert hat. Solange sie unverändert ist, folgt sie weiter den Angaben aus dem Rechner; danach steht der aktuelle Rechner-Text zusätzlich als „Angaben im Rechner“ da

### Datenbank
- Migration `20261201000100_carhandling_payment_notes.sql`: neue Spalten an `bookings` (`payment_method`, `paid_amount`, `paid_at`, `confirmation_sent_at`, `confirmation_error`, `carhandling_note`, `external_notes`), `sync_external_booking` übernimmt sie. Edge Function `booking-sync` schickt die Felder mit
- Live eingespielt am 01.12.2026 (Migration, Function `booking-sync` Version 6); Zahlungsdetails, Mailstatus und Rechner-Notizen der bestehenden Rechner-Buchungen aus dem letzten Sync-Protokoll nachgetragen

## 0.53.0 – 01.12.2026

Erster Schritt, damit das Dashboard die Mitarbeiterseiten des Rechners (`checkin.html`) ablösen kann.

### Neu
- **Auswertung (nur Admins)** unter `/auswertung`, Link oben in der Übersicht: Woche oder Monat mit Anreisen, Abholungen, Umsatz, Ø Preis, offenen Zahlungen, Belegung (Ø und Spitze), Parktagen und E-Auto-Laden, dazu Tabellen nach Tarif, Service und **Kanal** sowie eine Tagesliste. Zählt alle Kanäle (Rechner, Parkos, Telefon, Import), Stornos nicht. Umsatz = bezahlte Buchungen mit Anreise im Zeitraum, bei Parkos die Auszahlung laut Portal. Rechenregeln wie im Rechner (An- und Abreisetag zählen voll)
- **Warnungen bei Annahme, Übergabe und im Scanner** wie im Rechner: „Zahlung offen“ (mit Betrag; nicht bei Parkos, dort zahlt der Kunde über das Portal) und „Anreise bzw. Abholung laut Buchung nicht heute“. Erscheinen oben im Annahme- und Übergabeprotokoll (solange nicht abgeschlossen) und beim gescannten Fahrzeug vor „Übergeben/Umparken“

### Repo
- Kundenseiten und Mitarbeiterseiten des Rechners als Ordner `rechner/` übernommen (Stand der Live-Seite, nur Ablage, siehe `rechner/README.md`)

## 0.52.2 – 01.12.2026

### Geändert
- **Smartphone-Leiste unten neu sortiert:** Übersicht, Scan-Button, Buchungen, Aufgaben, Parkplätze, Shuttle

## 0.52.1 – 01.12.2026

### Geändert
- **Fahrzeug-/Buchungsansicht neu angeordnet:** „Ort & Schlüssel“ steht jetzt ganz oben, danach folgen „Leistungen“, „Protokolle“, „Buchung“ und „QR-Code“. Auf dem Desktop: links Ort & Schlüssel + Leistungen, Mitte Protokolle + Buchung, rechts QR-Code
- **„Verlauf“ steht ganz unten und ist aufklappbar.** Standardmäßig zugeklappt; die Kopfzeile zeigt die Anzahl der Einträge, ein Tipp darauf klappt den Verlauf auf

## 0.52.0 – 26.11.2026

### Neu
- **Annahme- und Übergabeprotokoll: Karte „Zustand“ mit Schalter an/aus.** Ausgeschaltet sind Kilometerstand, Antrieb, Tank-/Ladestand und Bedingungen für den Abschluss nicht mehr nötig und erscheinen nicht im PDF (Abschnitt „Technik & Betriebsstoffe“ entfällt, KM-Stand „–“). Standard bleibt „an“
- **Fahrzeug → „Ort & Schlüssel“: Schalter „Kunde hat Schlüssel mitgenommen“.** Das Fahrzeug steht weiter auf dem Parkplatz, das Schlüsselfach zeigt „Beim Kunden“. Beim Parken, Umparken und Übergeben entfallen dann die Hinweise zum Schlüsselfach; die Fahrzeugliste zeigt „Schlüssel beim Kunden“

- **Admin: „PDF neu erstellen & senden“** bei abgeschlossenen Protokollen, z. B. nach einer korrigierten Unterschrift

### Behoben
- **Fotos im abgeschlossenen Protokoll lassen sich wieder vergrößern.** Das gesperrte Formular hat bisher auch das Antippen der Vorschaubilder blockiert
- **Abgeschlossenes Protokoll zeigt die am Protokoll gespeicherte Unterschrift**, nicht einfach die zuletzt hochgeladene (bei versehentlich doppelt gespeicherter Unterschrift)
- **Unterschriftenfeld löscht das Gezeichnete nicht mehr**, wenn sich die Bildschirmgröße während des Unterschreibens ändert (z. B. Tastatur schließt, Adressleiste blendet ein/aus, Tablet wird gedreht). Bisher konnte dadurch ein Teil der Unterschrift fehlen

## 0.51.2 – 26.11.2026

### Behoben
- **Scanner-Anmeldung: Chrome meldet die PIN nicht mehr als „in einer Datenpanne gefunden“.** Das PIN-Feld wird weiterhin verdeckt angezeigt, gilt für den Browser aber nicht mehr als Passwort – Chrome bietet daher auch nicht mehr an, die PIN zu speichern

## 0.51.1 – 25.11.2026

### Geändert
- **App-Icon ist jetzt das ParkHandling-Logo** (wie oben links in der Kopfzeile), auf Dunkelgrau: Homescreen-Icon (Android und iPhone/iPad), Icon der Benachrichtigungen und Symbol im Browser-Tab
  - Bereits installierte Apps zeigen das neue Icon erst, wenn sie neu zum Homescreen hinzugefügt werden (iPhone/iPad) bzw. wenn Android das Icon aktualisiert (kann einige Tage dauern)

## 0.51.0 – 25.11.2026

### Geändert (Scanner)
- **Knopf „Fahrzeug übergeben“ unter dem Scanner entfällt.** Der Scanner hat nur noch einen Ablauf: QR-Code scannen oder suchen, die App fragt, was zu tun ist (Annahme, Übergeben oder Umparken)
- Der reine Übergabe-Modus bleibt über die Adresse `/scan?modus=uebergabe` erreichbar (z. B. Lesezeichen an einem reinen Übergabeplatz), mit Knopf „Zurück zu Annahme und Parken“

## 0.50.0 – 25.11.2026

### Geändert (Scanner)
- **Suche im Scanner findet alle offenen Buchungen:** auch Fahrzeuge, die schon geparkt sind. Treffer zeigen **Annahme** (noch nicht angenommen bzw. geparkt) oder **Geparkt** mit Parkplatz und Abholung. Ein geparktes Fahrzeug öffnet wie beim Scannen die Frage **Fahrzeug übergeben** oder **Umparken**; die übrigen führen zur Annahme
- Im Modus „Fahrzeug übergeben“ zeigt die Suche weiterhin nur Fahrzeuge auf dem Gelände

## 0.49.0 – 25.11.2026

### Neu (Scanner)
- **Annahme direkt aus dem Übergabe-Modus:** Wird im Modus „Fahrzeug übergeben“ der Kunden-QR eines Fahrzeugs gescannt, das noch nicht angenommen ist, zeigt der Scanner Kennzeichen und Buchung mit dem Knopf **Fahrzeug annehmen**. Er öffnet das Annahmeprotokoll (danach wie gewohnt Parken). Annahme und Übergabe gehen so mit demselben Scanner, ohne den Modus zu wechseln

## 0.48.0 – 25.11.2026

### Geändert (Scanner)
- **Umparken im Scanner vereinfacht:** nur noch zwei Ziele, **Übergabezone** und **Anderer Parkplatz**. Bei „Anderer Parkplatz“ scannt man den QR-Code am neuen Platz, Code-Feld und Grund entfallen. Belegte oder gesperrte Plätze meldet der Scanner, derselbe Platz wird abgelehnt. Hol- & Bringservice und Übergeben stehen hier nicht mehr (Übergeben hat einen eigenen Knopf)
- **Kunden-QR im Modus „Fahrzeug übergeben“:** wird erkannt und öffnet direkt das Übergabeprotokoll. Schon übergeben: Hinweis „… ist bereits übergeben“; noch nicht angenommen: Hinweis „… ist noch nicht angenommen“
- Der Modus steht in der Adresse (`/scan?modus=uebergabe`), z. B. für ein Lesezeichen am Übergabeplatz

### Geändert
- **„Umsetzen“ heißt bei Fahrzeugen jetzt „Umparken“** (Knöpfe, Aufgaben, Übersicht, Parkplätze, Benachrichtigungen, Verlauf „Umgeparkt“). Beim Shuttle bleibt „Fahrgäste umsetzen“

## 0.47.0 – 25.11.2026

### Neu (Scanner)
- **Parkplatz-QR scannen fragt nach:** Steht dort ein Fahrzeug, zeigt der Scanner Kennzeichen, Kunde und Abholung und fragt **Fahrzeug übergeben** oder **Umparken**
  - **Fahrzeug übergeben** öffnet das Übergabeprotokoll; nach den Unterschriften „Fahrzeug übergeben“ schließt die Buchung ab
  - **Umparken** öffnet die Auswahl: anderer Parkplatz (Code eintippen), Übergabezone oder Hol- & Bringservice
  - Freier Parkplatz: wie bisher Parken auf diesem Platz
- **Kunden-QR eines schon geparkten Fahrzeugs** fragt ebenso nach Übergeben oder Umparken (bisher landeten Scanner-Zugänge wieder auf „Scannen“)
- **Knopf „Fahrzeug übergeben“ unter dem Scanner:** Danach führen Kunden-QR, Parkplatz-QR oder die Suche nach Name, Kennzeichen oder Buchungsnummer direkt ins Übergabeprotokoll. Die Suche zeigt nur Fahrzeuge auf dem Gelände, früheste Abholung zuerst. „Zurück zu Annahme und Parken“ wechselt zurück
- Alles auch mit dem Scanner-Zugang (PIN) nutzbar

## 0.46.1 – 25.11.2026

### Behoben
- **Abmelden im Scanner führte zum Login mit E-Mail und Passwort.** Scanner- und Tageszugänge kommen nach „Abmelden“ (Kopfzeile, Einstellungen, „Zugang beendet“) jetzt wieder zur **PIN-Anmeldung** unter `/scanner`, mit gemerktem Namen
- Login mit E-Mail und Passwort: Link **„Ohne Konto: Scanner mit PIN“**, falls man dort doch einmal landet

## 0.46.0 – 25.11.2026

### Geändert
- **Neue Begriffe in der App** (Navigation, Überschriften, Knöpfe, Hinweise):
  - **Dashboard → Übersicht**
  - **Lageplan → Parkplätze**
  - **Fahrzeuge → Buchungen** (Liste und Rückweg im Fahrzeug-Detail)
  - **Einchecken → Parken** (Menüpunkt, „Fahrzeug parken“, Knopf im Fahrzeug-Detail, „Parken auf <Platz>“ nach dem Protokoll, „Fahrzeug hier parken“)
  - **Stellplatz → Parkplatz**
- Adressen der Seiten bleiben gleich (z. B. `/lageplan`, `/fahrzeuge`, `/einchecken`), Lesezeichen und QR-Links funktionieren weiter
- Fehlermeldung der Datenbank-Sperre aus 0.45.0 lautet jetzt „Parken von … erst nach abgeschlossenem Annahmeprotokoll“. Ältere Meldungen der Datenbank (z. B. in Umsetz-Aufgaben „Stellplatz“) bleiben vorerst

## 0.45.0 – 25.11.2026

### Geändert
- **Einchecken erst nach abgeschlossenem Annahmeprotokoll** (Scanner und Dashboard): Ist das Annahmeprotokoll noch nicht unterschrieben, zeigt „Fahrzeug einchecken“ keinen Lageplan und keinen Bestätigen-Knopf mehr, sondern **Annahmeprotokoll starten** bzw. **Protokoll fortsetzen**. Bisher war das nur ein Hinweis, Einparken ging trotzdem
  - Gilt für alle Wege: Kunden-QR, Buchungssuche, freier Stellplatz gescannt, Menüpunkt „Einchecken“, Lageplan „Fahrzeug hier einchecken“
  - Ein vorher **gescannter Stellplatz** geht mit ins Protokoll; nach dem Abschluss heißt der Knopf **Einchecken auf <Platz>** und führt genau dorthin (sonst wie bisher der empfohlene Platz)
  - Kann das Protokoll nicht geprüft werden (z. B. kein Netz), bleibt das Einchecken gesperrt und eine Fehlermeldung erscheint

### Datenbank
- Migration `20261125000600_checkin_requires_intake.sql` (**noch nicht live eingespielt**): `move_vehicle` lehnt die erste Platzierung eines Fahrzeugs ohne abgeschlossenes Annahmeprotokoll ab („Parken von … erst nach abgeschlossenem Annahmeprotokoll“). Gilt damit auch für ältere App-Versionen und direkte Aufrufe. Umsetzen, Auslagern und Übergabe stehender Fahrzeuge sind nicht betroffen

## 0.44.0 – 25.11.2026

### Geändert
- **Website-Design ist jetzt die Voreinstellung** auf allen Geräten, auch für Scanner und Tageszugänge. Wer unter Einstellungen → Allgemein → Darstellung ausdrücklich **Hell** gewählt hat, behält das. Die helle Darstellung heißt jetzt „Hell“
- Browser- und App-Leiste (PWA) in den Farben des Website-Designs

## 0.43.0 – 25.11.2026

### Neu
- **Alternativ-Modus „Website-Design“:** Unter Einstellungen → Allgemein → **Darstellung** lässt sich die App auf den Look von parkhandling.de und dem Rechner umstellen: dunkelgrau, Logo in der Kopfzeile, Überschriften in Montserrat, Text in Mulish, eckige Karten, Rot als Akzent und Hauptknöpfe mit Reifenprofil, weißem Innenrahmen und rotem Pfeil. Standard bleibt das bisherige helle Layout
  - Gilt je Gerät (im Browser gespeichert), ohne Neuladen umschaltbar
  - Status- und Fälligkeitsfarben (Lageplan, Badges, Hinweise) haben dunkle Gegenstücke mit ausreichendem Kontrast
  - QR-Codes, Unterschriftenfeld und Schlüsselfach-Etiketten bleiben weiß
  - **Scanner** im selben Look: Anmeldeseite `/scanner` (und die anderen Anmeldeseiten) mit Logo und Knopf im Reifenprofil; Kamera-Ansicht mit eckigem Sucher und roten Ecken. Unter der Anmeldung lässt sich die Darstellung direkt umschalten, weil Scanner- und Tageszugänge keine Einstellungen sehen

## 0.42.0 – 25.11.2026

### Neu
- **QR-Code im Fahrzeug-Detail** (Karte „QR-Code“, nicht bei stornierten Buchungen): zum Vorzeigen (**Groß anzeigen**), Abfotografieren oder Schicken an den Kunden (**Teilen** als Bild, am PC Download). Scannen startet die Annahme
  - Rechner-Buchungen: genau der Kunden-QR aus der Buchungsbestätigung
  - Buchungen mit Nummer `PH…` (z. B. Telefon): QR-Code mit der Buchungsnummer
  - übrige (z. B. Parkos): QR-Code `PF-BOOKING:<Buchungs-ID>`, den der Scanner ebenfalls erkennt

### Geändert (Einstellungen)
- **Team: Karten ausklappbar** (Benachrichtigungen, Tageszugang per QR, Scanner-PIN, Personal). Anfangs zugeklappt; welche offen ist, merkt sich das Gerät
- **„Letzte Benachrichtigungen“ als eigene Karte** (getrennt von Einstellungen & Geräte), **10 Einträge je Seite** mit „‹ Neuere“ / „Ältere ›“ und „Seite x von y“. Es wird nur die gezeigte Seite geladen

### Geändert (Scan-Seite)
- **Scan-Seite aufgeräumt:** über der Kamera nur noch „Kunden-QR-Code scannen“, die lange Erklärung und das Feld für Codes entfallen. Stellplatz-QR-Codes werden weiter erkannt
- **Buchung suchen** unter der Kamera, für Kunden ohne QR-Code (z. B. Telefonbuchung): Suche nach **Name**, **Kennzeichen** (auch ohne Stadtkürzel, z. B. „AB 1234“) oder **Buchungsnummer**. Angezeigt werden Buchungen, die noch nicht eingeparkt sind. Ein Tipp auf einen Treffer öffnet das **Annahmeprotokoll** (ist es schon abgeschlossen, direkt das Einparken)
- Kennzeichensuche beim Einchecken findet ebenfalls Teile des Kennzeichens

### Geändert (Annahme- und Übergabeprotokoll, im Scanner und im Dashboard gleich)
- **Basisdaten: Kennzeichen statt FIN.** Das Kennzeichen ist aus der Buchung vorbelegt und lässt sich korrigieren (Pflicht beim Abschließen). Eine Korrektur übernimmt auch die Buchung (Historie: Quelle „Protokoll“). Die FIN wird nicht mehr erfasst; ältere Protokolle behalten sie in der Datenbank
- **Zustand: Antrieb wählen** mit drei Knöpfen **Verbrenner · Hybrid · Elektro** (aus der Buchung vorbelegt, Pflicht beim Abschließen; eine Änderung übernimmt auch die Buchung). Danach:
  - Verbrenner: **Tankstand** in Achteln
  - Hybrid: **Tankstand** in Achteln und **Ladestand** in Prozent
  - Elektro: nur **Ladestand** in Prozent
- **Ladestand als Regler** 0–100 % statt Textfeld
- Übergabeprotokoll übernimmt Kennzeichen und Antrieb aus der Annahme
- PDF: Zeile **Antrieb** statt VIN; Kennzeichen aus dem Protokoll; Tank- bzw. Ladestand nur passend zum Antrieb
- Fahrzeug-Detail, Historie: Änderungen aus dem Protokoll mit Quelle „Protokoll“, Antrieb lesbar (z. B. „Elektro“)

### Datenbank
- Migration `20261125000500_scan_booking_id.sql` (live eingespielt am 25.11.2026): `find_booking_by_scan` versteht `PF-BOOKING:<ID>`
- Migration `20261125000400_protocol_vehicle.sql` (live eingespielt am 25.11.2026): `protocols.plate`, `protocols.fuel_type`, Ladestand 0–100, Trigger `protocols_sync_vehicle` (Kennzeichen/Antrieb → Buchung)

## 0.41.0 – 25.11.2026

### Neu
- **Scanner mit PIN und Namen:** Unter **parkhandling.fly.dev/scanner** meldet man sich mit einer gemeinsamen **4-stelligen PIN** und seinem **Namen** an, ohne Konto. Der Zugang gilt bis Tagesende und umfasst nur Scannen, Annahme, Einparken und Rückgabe. Der Name steht als Prüfer im Protokoll und wird auf dem Gerät für das nächste Mal gemerkt
  - Die PIN setzen **nur Admins** (Einstellungen → Team → **Scanner-PIN**), dort auch Adresse und QR-Code zum Aushängen. Ein PIN-Wechsel beendet laufende Zugänge nicht
  - Schutz gegen Durchprobieren: je Gerät 5 falsche Eingaben in 15 Minuten, insgesamt 20 je Stunde; die Einstellungen zeigen falsche Eingaben der letzten Stunde

### Geändert
- **QR-Freischaltung gibt jetzt Zugang zum ganzen Dashboard** (bis Tagesende), nicht mehr nur zum Scanner. Erzeugen dürfen sie weiterhin alle mit der Rolle Personal, aber nicht selbst Personen mit Tageszugang
- Liste **„Heute angemeldet (Tageszugänge)“** zeigt QR- und Scanner-Zugänge mit Art; beide lassen sich sperren
- Kopfzeile zeigt bei Tageszugängen „Scanner“ bzw. „Tageszugang“ mit Namen und einen Knopf **Abmelden** (für geteilte Geräte)
- Abgelaufener Tageszugang: Hinweis mit Knopf **Zum Scanner**

### Datenbank
- Migration `20261125000300_scanner_pin.sql` (live eingespielt am 25.11.2026): Tabellen `scanner_pin` (nur gesalzener Hash) und `scanner_login_attempts`, Funktionen `set_scanner_pin`, `scanner_pin_status`, `redeem_scanner_pin`; `redeem_helper_invite` vergibt `staff`; `is_personnel` nur noch für Konten ohne Ablaufdatum; `list_helpers` mit Art

## 0.40.0 – 25.11.2026

### Neu
- **Aushilfen per QR-Code freischalten:** Aushilfen brauchen kein eigenes Konto. Unter Einstellungen → Team → **Aushilfe freischalten** gibt jemand mit der Rolle Personal den Namen ein, die App zeigt einen QR-Code (15 Minuten gültig, nur einmal). Die Aushilfe scannt ihn mit der Kamera ihres eigenen Handys und ist ohne E-Mail und Passwort angemeldet
  - Zugang **bis Tagesende** (Berliner Zeit), danach „Zugang beendet“. Vorher jederzeit über **Sperren** beendbar; die Liste zeigt, wer heute freigeschaltet ist und von wem
  - Aushilfen sehen nur **Scannen** und **Einchecken** und können Annahme- und Übergabeprotokolle ausfüllen. Fahrzeugliste, Lageplan, Aufgaben, Shuttle und Einstellungen sind für sie gesperrt
  - Ihr Name steht automatisch als Prüfer im Protokoll
  - Aushilfen können keine weiteren Aushilfen freischalten; ein Gerät mit eigenem Konto wird nie zur Aushilfe umgebaut
- **Scan-Knopf wieder sichtbar** (Kopfzeile und Smartphone-Leiste) für Stellplatz- und Kunden-QR

### Datenbank
- Migration `20261125000200_helper_access.sql` (live eingespielt am 25.11.2026): Rolle `helper`, `profiles.access_until`, Tabelle `helper_invites` (nur Hash des Codes), Funktionen `create_helper_invite`, `redeem_helper_invite`, `list_helpers`, `revoke_helper`, `is_personnel`. `is_staff`/`is_member` berücksichtigen `access_until`
- Voraussetzung: In Supabase **Authentication → Sign In / Providers → „Allow anonymous sign-ins“** einschalten

## 0.39.0 – 25.11.2026

### Neu
- **Kunden-QR-Code im Dashboard:** Den QR-Code aus der Buchungsbestätigung des Rechners (Check-in-Ticket bei CarHandling) kann jetzt der Scan-Knopf der App lesen. Er öffnet direkt die **Annahme**: erst das Annahmeprotokoll, danach Einchecken mit Platzvorschlag. Steht das Fahrzeug schon, öffnet sich das Fahrzeug. Storniert, schon zurückgegeben oder unbekannt: Hinweis statt Weiterleitung
  - Auch die **Buchungsnummer** (`PH261215-OEC-SH-002`) kann im Scan eingetippt werden
  - Neue Einstiege für die Mitarbeiterseite des Rechners: `/annahme#<Ticket-Code>` (Annahme) und `/rueckgabe#<Ticket-Code>` (Übergabeprotokoll)
- **Annahme und Rückgabe an CarHandling melden:** Wird bei einer Rechner-Buchung das Annahme- bzw. Übergabeprotokoll abgeschlossen, meldet die neue Edge Function `carhandling-checkin` Check-in bzw. Check-out an CarHandling (`checkin-status`, Header `x-ref-secret` mit `CARHANDLING_REF_SECRET`). Ging die Meldung nicht durch (kein Netz, CarHandling nicht erreichbar), holt die Fahrzeugliste sie beim nächsten Öffnen nach. Solange CarHandling `checkin-status` nicht anbietet, bleibt es bei der Anzeige im Dashboard
- **Fahrzeug-Detail:** Zeile „Ticket CarHandling“ mit dem Check-in-Stand bei CarHandling (angenommen/ausgecheckt mit Zeitpunkt)

### Datenbank
- Migration `20261125000100_ticket_checkin.sql` (live eingespielt am 25.11.2026, alle 8 Rechner-Buchungen haben ihren Ticket-Code): Spalten `checkin_token_hash` (Ticket-Code nur als SHA-256), `carhandling_checked_in_at`, `carhandling_checked_out_at`; Funktion `find_booking_by_scan` (nur Mitarbeitende); `sync_external_booking` übernimmt Ticket-Code und Check-in-Stand aus dem Webhook. Bestehende Rechner-Buchungen bekommen den Ticket-Code aus dem Link in der Notiz
- Function `booking-sync` gibt Ticket-Code, `checked_in_at` und `checked_out_at` weiter (live als Version 5); `carhandling-checkin` live als Version 1 (mit JWT-Prüfung)

## 0.38.1 – 25.11.2026

### Behoben
- **Buchungsdetails ragten auf dem Handy rechts über den Rand**, wenn ein Wert lang und ohne Leerzeichen war (z. B. E-Mail-Adresse bei Rechnerbuchungen). Lange Werte werden jetzt umbrochen, die Karte bleibt in Bildschirmbreite. Gleiche Absicherung für die Einstellungen

## 0.38.0 – 24.11.2026

### Neu
- **Buchungsnummern für Telefonbuchungen** nach dem ParkHandling-Schema (`PH261220-OEC-SH-001`: Anreisetag, Platz + Tarif OEC/OE+/IB/IP, Service SH/SE/VA, laufende Nummer je Anreisetag). Die Nummer vergibt CarHandling aus demselben Zähler wie der Rechner, damit die Nummern fortlaufend sind und nie doppelt vorkommen
  - Neue Edge Function `booking-ref` (nur Mitarbeitende) fragt bei CarHandling (`next-booking-ref`) an und speichert die Nummer als Buchungsnummer. Beim Speichern einer neuen Telefonbuchung automatisch; war CarHandling nicht erreichbar, holt die Fahrzeugliste fehlende Nummern beim nächsten Öffnen nach. Abgeschlossene und stornierte Buchungen bekommen keine Nummer
  - Secret `CARHANDLING_REF_SECRET` (Header `x-ref-secret`); Function live als Version 2. Solange CarHandling `next-booking-ref` nicht anbietet, bleibt die Nummer leer
- **Tarif ist Pflicht bei neuen Buchungen** in der App (Telefon, übernommene Anfragen): Preis, Leistungen und Buchungsnummer wie beim Rechner. Beim Bearbeiten (z. B. Parkos) bleibt „Ohne Tarif“ möglich

## 0.37.0 – 24.11.2026

### Geändert
- **Fahrzeugliste zeigt die Buchungsnummer** klein unter dem Kennzeichen (Tabelle und Karten), sofern vorhanden (Parkos, Rechner, Website, Excel)
- **Chip „Telefon“** für Buchungen, die in der App angelegt wurden (`source = 'manual'`), wie die Chips Parkos, Website und Rechner

## 0.36.1 – 24.11.2026

### Behoben (Booking-Sync, abgeglichen mit der echten CarHandling-Tabelle `bookings`)
- **Noch nicht bezahlte Buchungen** (Stripe-Checkout offen oder abgebrochen, Status z. B. `pending` ohne `paid_at`) werden erst mit der Zahlung übernommen; abgelaufene Checkouts (`expired`, `failed`) stornieren eine schon übernommene Buchung
- **E-Auto laden** (Spalte `charging`) bucht die Leistung **Laden** mit 10,00 € Pauschale und Aufgabe, wie bei Website-Buchungen
- **Antrieb** auch in anderen Schreibweisen (Benzin, Diesel, Elektro, Plug-in-Hybrid …)
- **Protokoll ohne Fremdkennungen:** Fingerprint, Stripe-IDs und Check-in-Token werden nicht in der Prüfliste gespeichert (der Ticket-Link steht weiter in der Notiz)

### Datenbank
- Migration `20261124000200_booking_sync_pending_charging.sql` (live eingespielt am 24.11.2026; Function `booking-sync` Version 3)

## 0.36.0 – 24.11.2026

### Neu
- **Buchungen aus dem CarHandling-Backend im Dashboard:** Der Rechner bucht inzwischen im eigenen Supabase-Projekt von CarHandling (Stripe, Check-in, Tickets). Dessen Database Webhook schickt jede neue oder geänderte Buchung an die neue Edge Function `booking-sync`; sie legt eine Kopie an bzw. aktualisiert sie (Zahlung, Umbuchung, Storno). Das CarHandling-Backend bleibt führend
  - Fahrzeugliste: Kennzeichen **Rechner**, Fahrzeug-Detail: Quelle „Rechner (CarHandling-Backend)“, Tarif und enthaltene Leistungen wie bei Online-Buchungen
  - Kein Doppel bei wiederholten Aufrufen (eindeutig über Buchungsnummer); „bezahlt“ wird nie auf „offen“ zurückgesetzt
  - Jeder Vorgang steht in der **Prüfliste** (Kanal „CarHandling-Backend“); unvollständige Datensätze erscheinen dort als „Fehlgeschlagen“ mit Grund
  - Abgesichert über das Secret `BOOKING_SYNC_SECRET` (Header `x-sync-secret`). Einrichtung beider Seiten: `docs/carhandling-sync.md`
- Fahrzeug-Detail: Quelle „Website-Rechner“ für Buchungen mit `source = 'website'`

### Datenbank
- Migration `20261124000100_booking_sync.sql` (live eingespielt am 24.11.2026; Function `booking-sync` Version 1 ausgerollt, ohne JWT-Prüfung): Kanal `webhook` in `booking_imports`, Funktionen `apply_tariff_services` und `sync_external_booking`. Umbenannt von `20261123000100_…`, weil diese Versionsnummer schon von `manual_booking_tariff` belegt ist
- Tests 76 und 98 an die Premium-Leistungen aus 0.35.0 angepasst (Reinigung außen, CarCover, Check statt „Servicearbeiten“)

## 0.35.0 – 23.11.2026

### Geändert
- **Leistungen wie auf der Website** (www.parkhandling.de/buchen):
  - **Grundreinigung** heißt jetzt **Reinigung innen** (Website: „Reinigung innen inkl. Scheiben“). Economy weiter ohne, Economy +, Business und Premium mit
  - **Premium** bucht jetzt **Reinigung außen**, **CarCover Satin** und **Check Luftdruck & Flüssigkeiten** als eigene Leistungen mit eigener Aufgabe und Checkliste (vorher eine allgemeine „Servicearbeiten“-Aufgabe, ohne Außenreinigung)
  - Enthaltene Leistungen und Shuttle je Tarif wörtlich wie auf der Website; das Buchungsformular zeigt sie beim gewählten Tarif an (z. B. „Im Tarif Premium: … · Shuttle Direkt ohne Wartezeit“)

### Datenbank
- Migration `20261123000200_website_services.sql` (live eingespielt am 23.11.2026): neue Leistungen `AUSSEN`, `CARCOVER`, `CHECK` (Checklisten [ANNAHME]), Premium-Leistungen, Tariftexte, Name von `GRUND`. Bestehende Buchungen unverändert (keine offene Premium-Buchung betroffen)

## 0.34.0 – 23.11.2026

### Geändert
- **Buchungsformular wie auf der Website** (Preisrechner parkhandling-rechner.pplx.app). Abschnitte in derselben Reihenfolge: Tarif und Zeitraum · Fahrzeug · Transfer · Kontakt, danach Preis/Zahlung und Leistungen
  - **Tarif** statt „Parkplatz“: Economy · Outdoor, Economy + · Outdoor mit Car-Cover, Business · Indoor, Premium · Indoor. Die Stellplatzart ergibt sich aus dem Tarif. „Ohne Tarif“ bleibt für Parkos- und Excel-Buchungen, dann wird die Stellplatzart direkt gewählt
  - Beim Anlegen mit Tarif gelten dieselben Regeln wie bei Online-Buchungen: Premium bucht **Servicearbeiten** (Luftdruck, Betriebsflüssigkeiten, CarCover), Economy bekommt **keine Grundreinigung**. Das Formular zeigt das in der Leistungsliste an
  - **Preis laut Website** mit Aufschlüsselung und Knopf „Übernehmen“: Grundpreis bis 5 Tage + Tagespreis, Hol-/Bring-Service +24,50 €, Selbst bringen/abholen −10 % auf den Parkpreis, E-Auto laden +10,00 €. Anreise- und Abreisetag zählen voll
  - **Vorname und Nachname** getrennt (gespeichert wird wie bisher der ganze Name)
  - **E-Auto laden** mit Ladeziel (80 % empfohlen / 100 %) direkt unter Fahrzeug; bucht die Leistung „Laden“ mit 10,00 € Ladepauschale
  - **Kindersitze** (0–5) und **Gepäckstücke** (0–20) wie auf der Website; sie stehen wie bei Online-Buchungen in der Notiz („Kindersitze: 1 · Gepäckstücke: 2“) und werden beim Bearbeiten wieder in die Felder gelesen
  - Uhrzeiten in 5-Minuten-Schritten
- **Bezeichnungen wie auf der Website**, in der ganzen App:
  - Stellplatzart: **Outdoor** (vorher Außen), **Outdoor mit Car-Cover** (vorher Außen mit Plane), **Indoor** (vorher Halle). Die Bereiche des Lageplans (Halle, Außen A/B) heißen weiter so
  - Rückgabe: Shuttle, **Selbst bringen/abholen**, **Hol-/Bring-Service**
  - Antrieb: **Benzin/Diesel** (vorher Verbrenner), Elektro, Hybrid
  - Tarif „CarCover“ heißt **Economy +**

### Behoben (Website-Buchungen, Edge Function `booking-checkout`)
- **Hol-/Bring-Service-Buchungen der Website schlugen fehl**: Der Rechner sendet `valet`, das Backend kannte nur `pickup_delivery` und lehnte mit „Bitte eine Rückgabe wählen“ ab. `valet` wird jetzt als Hol-/Bring-Service übernommen
- **Betrag wie auf der Website angezeigt**: Bisher rechnete das Backend nur Grundpreis + Tage, der Kunde zahlte per PayPal also einen anderen Betrag als angezeigt. Jetzt für Website-Buchungen: Hol-/Bring-Service +24,50 €, Selbst bringen/abholen −10 % auf den Parkpreis, E-Auto laden +10,00 € Ladepauschale (die Leistung „Laden“ wird mit 10,00 € gebucht, Strom 0,69 €/kWh weiter bei Rückgabe). Die Landingpage (PayPal-Checkout, nicht live) rechnet unverändert
- **Kürzere Website-Buchungen**: Der Rechner bietet auch weniger als 5 Tage zum Grundpreis an, das Backend lehnte sie mit „Online buchbar ab 5 Tagen“ ab. Website-Buchungen sind jetzt ab 1 Tag möglich (Grundpreis); bei Abholung am Anreisetag muss die Abholzeit nach der Anreise liegen. Die Landingpage behält die Mindestdauer 5 Tage
- **Business-Grundpreis 79,00 €** wie auf der Website (vorher 89,00 € in der Datenbank)
- Live laufender Stand der Function (Version 16, Aktion `register`, Herkunftsprüfung) war nicht im Repo und ist jetzt übernommen; ausgerollt als Version 18. Tests an das Preismodell Grundpreis + Tagespreis angepasst

### Datenbank
- Migration `20261111123211_website_register.sql` ins Repo übernommen: war am 11.11.2026 nur direkt im Live-Projekt eingespielt (Preismodell Grundpreis + Tagespreis, `area_full`)
- Migration `20261123000100_manual_booking_tariff.sql` (live eingespielt am 23.11.2026): `upsert_booking` übernimmt `tariff_code` (create or replace, gleiche Signatur; ohne den Schlüssel bleibt der Tarif unverändert), Tarif `space` heißt „Economy +“, Business-Grundpreis 79,00 €

## 0.33.2 – 12.11.2026

### Behoben
- **Weiße Seite auf älteren iPhones/iPads** (Safari vor iOS 16.4): Die Kennzeichen-Erkennung beim Buchungsimport nutzte eine Regex-Schreibweise, die ältere Safari-Versionen nicht verstehen – dadurch lud die ganze App nicht. Umgeschrieben; außerdem wird der Code jetzt für Safari 15 übersetzt

### Geändert
- **Fahrzeugliste „Alle“ in drei Abschnitte geteilt**, jeweils mit feiner Trennlinie und Anzahl:
  1. **Abholung vorbei – Rückgabe offen** (rot, mit Warnzeichen): Fahrzeug ist da, die Abholzeit laut Buchung ist vorbei, aber es ist noch nicht mit Rückgabe-Protokoll übergeben. Jedes dieser Fahrzeuge trägt zusätzlich den Marker **Rückgabe offen** (auch in den anderen Filtern, z. B. „Heute raus“); die Karte ist rot umrandet, die Tabellenzeile leicht rot hinterlegt
  2. **Vor Ort**: alle übrigen Fahrzeuge auf dem Gelände, nach Abholung sortiert
  3. **Gebucht – noch nicht angekommen**: nach Ankunft sortiert, gestrichelt umrandet, mit Zeile **Ankunft** (orange mit „überfällig“, wenn die Ankunftszeit vorbei ist)
- **Halle, Außen, Heute raus, Offene Leistungen, Laden/Tanken** zeigen und zählen nur noch Fahrzeuge, die angekommen sind. Noch nicht angekommene Buchungen tauchen dort erst nach der Ankunft auf
- Die Reservierung (reservierter Stellplatz) noch nicht angekommener Buchungen steht nur im Fahrzeug-Detail, nicht mehr in der Liste
- Tabelle (Tablet/Desktop): gleiche Spaltenbreiten in allen Abschnitten
- Neue Filter **Rückgabe offen** (direkt nach „Alle“, rot mit Warnzeichen, solange es Fahrzeuge darin gibt) und **Gebucht** (noch nicht angekommen, nach Ankunft sortiert, vor „Storniert“). Beide lassen sich auch per Adresse öffnen (`/fahrzeuge?filter=overdue` bzw. `?filter=expected`)

## 0.33.0 – 29.10.2026

### Neu
- **Landingpage im Repo zusammengeführt** (`landing/`, eigene Fly-App und Workflow `deploy-landing.yml`; Änderungen nur dort bauen die App nicht neu). Version und Änderungsprotokoll der Landingpage stehen in `landing/`
- **Online-Buchungen der Website in der App:**
  - Fahrzeugliste zeigt das Kennzeichen **Website**, Fahrzeug-Detail die Quelle „Online-Buchung (Website)“ und den gebuchten **Tarif** (Economy, Cover, Business, Premium)
  - Flugnummern stehen in den Feldern **Flug hin / Flug zurück** (vorher nur in der Notiz); die Notiz enthält nur noch Wünsche, Kindersitze/Gepäck und die Zustimmungen
  - Im Tarif enthaltene Leistungen werden gebucht und erscheinen als Aufgabe. Premium: **Servicearbeiten** (Luftdruck und Betriebsflüssigkeiten prüfen, CarCover); Cover, Business und Premium bekommen wie jede Buchung die Grundreinigung, **Economy nicht** (keine Reinigung im Tarif). Zuordnung je Tarif in `booking_tariffs.included_services` und `excluded_services`
- **Anfragen von der Website:** Knopf **Anfragen** in der Fahrzeugliste (gelb mit Anzahl, wenn neue da sind). Je Anfrage Zeitraum, Parkplatz, Kontakt, Wünsche und Nachricht; Knöpfe **In Buchung übernehmen** (Buchungsformular vorbelegt, danach Status „Übernommen“ mit Link zur Buchung), **Kontaktiert**, **Ablehnen**
- **Widerruf sichtbar:** Ist für eine Online-Buchung ein Widerruf eingegangen, zeigt das Fahrzeug-Detail oben einen roten Hinweis mit Eingang, Frist und Begründung. Die Buchung wird nicht automatisch storniert


### Geändert
- **Einstellungen in drei Reitern** statt einer langen Seite: **Allgemein** (App & Version, Konto), **Team & Benachrichtigungen** (Benachrichtigungen auf diesem Gerät, Push-Verwaltung, Personal) und **Halle & Stellplätze** (Aufteilung Halle/Außenfläche, Stellplätze/QR-Codes). Auf dem Smartphone heißen sie kurz Allgemein · Team · Halle. Der Reiter steht in der Adresse (z. B. `/einstellungen?tab=halle`); „Zurück“ von den Stellplatz-QR-Codes führt dorthin. Reine Fahrer sehen den Reiter Halle nicht
- Hinweis „Leistungskatalog und Mail-Testadresse folgen in Phase 1“ entfernt
### Datenbank
- Migrationen der Landingpage (bisher nur auf dem Landing-Branch): `20261009000400_inquiries`, `20261020000100_booking_checkout`, `20261020000200_booking_withdrawals`, `20261020000300_checkout_confirmation_state`, `20261021000100_review_notes`, `20261029000100_tariff_texts`, `20261029000200_indoor_availability`
- Migration `20261029000300_landing_booking_fields.sql` (additiv): Spalte `bookings.tariff_code`, `booking_tariffs.included_services`, Trigger `bookings_tariff_services`; übernimmt Tarif und Flugnummern bestehender Online-Buchungen aus der Notiz
- Migration `20261029000400_tariff_without_default_services.sql` (additiv): `booking_tariffs.excluded_services` (Economy: `{GRUND}`), `after_booking_insert_defaults` lässt ausgeschlossene Standardleistungen aus (create or replace, gleiche Signatur); offene Grundreinigung bestehender Economy-Buchungen wird storniert
- Edge Function `booking-checkout` neu ausrollen (schreibt Tarif und Flugnummern in eigene Felder)

## 0.32.0 – 28.10.2026

### Neu
- **Parkos-Umbuchungen werden automatisch übernommen.** Die Mail „Eine Reservierung wurde geändert“ enthält den vollständigen neuen Stand und wird auf die bestehende Buchung (gleiche Reservierungsnummer) angewendet: z. B. neue Ankunftszeit oder Telefonnummer. Verlauf zeigt „Parkos“, die Push-Nachricht „Umbuchung“ geht raus, der Shuttle wird neu geplant. Bisher landete sie nur in der Prüfliste, und beim Abhaken blieb die Buchung unverändert
  - Von Hand geänderte Felder (z. B. korrigiertes Kennzeichen) überschreibt die Umbuchung nicht; weicht die Mail dort ab, bleibt der Import zur Prüfung offen und nennt die Felder
  - Umbuchung zu unbekannter, stornierter oder abgeschlossener Buchung sowie Stornomails bleiben wie bisher zur Prüfung

### Datenbank
- Migration `20261028000100_parkos_change_apply.sql` (additiv): `import_booking_mail` wendet Umbuchungen an (create or replace, gleiche Signatur)

## 0.31.1 – 28.10.2026

### Geändert
- **Fahrzeug-Detail, Karte „Buchung“ neu gegliedert** in drei Blöcke: Zeitraum · Ankunft Parkplatz · Landung / Abholung — Shuttle · Flüge — Kunde · Kontakt · Personen · Sprache · Parkplatz · Quelle · Zahlung — Notizen
- „Anreise“ heißt jetzt **Ankunft Parkplatz** (wie in der Parkos-Mail)
- Parkplatz (Halle/Außen) steht im Kundenblock zwischen Sprache und Quelle, Notizen als eigener Block am Ende
- Nicht mehr in der Übersicht: Firma, Antrieb, Transfer, Preis, Auszahlung. Die Werte bleiben gespeichert und sind über „Bearbeiten“ sichtbar
- **Einchecken mit Lageplan statt Kamera:** Der Schritt „Platz wählen“ zeigt den Lageplan (Halle, Außen, Arbeitsorte; startet passend zur Parkart). Freies Feld antippen, unten bestätigen. Der Vorschlag ist vorausgewählt und wird beim Öffnen angezeigt; belegte oder gesperrte Felder lassen sich nicht wählen. Der Stellplatz-QR-Scanner beim Einchecken entfällt
- **Scannen-Knopf vorerst ausgeblendet** (Kopfzeile Tablet und Mitte der Smartphone-Leiste, die jetzt fünf Einträge hat). Die Seite bleibt unter /scan erreichbar; wieder einschalten über `SCAN_ENABLED` in `src/components/navigation.ts`
- **Aufgaben erst ab Ankunft:** Aufgaben-Board und Dashboard („Offene Aufgaben“, „fällig heute“) zeigen keine Aufgaben von Fahrzeugen, die noch nicht angekommen sind (Status „Gebucht“). Sie erscheinen ab dem Einchecken; im Fahrzeug-Detail bleiben die gebuchten Leistungen sichtbar
- Offene Import-Hinweise (außer Kennzeichen) stehen als Hinweisbox über den Karten, weiter mit „Erledigt“

## 0.31.0 – 27.10.2026

### Neu
- **„Kennzeichen prüfen“ erledigen:** Fahrzeug-Detail zeigt bei unklarem Kennzeichen aus der Parkos-Mail oben einen Hinweis mit dem erkannten Kennzeichen und den Knöpfen **Kennzeichen stimmt** und **Korrigieren**. Wird das Kennzeichen über „Bearbeiten“ geändert, gilt es ebenfalls als geprüft. Danach verschwinden der Hinweis und das „prüfen“-Kennzeichen in der Fahrzeugliste; der Verlauf zeigt „Geprüft: …“
- Alle übrigen Import-Hinweise (z. B. „Telefon fehlt“) lassen sich in der Zeile **Import** einzeln mit **Erledigt** quittieren
- Fahrzeug-Detail zeigt neben der Abholung auch die **Ankunft Parkplatz** mit Uhrzeit (wie in der Parkos-Mail)
- **Parkos-Import: Zusatzleistungen als Aufgabe.** Gebuchte Extras aus der Preistabelle der Mail werden übernommen, z. B. „E-Ladeservice (exclusive Stromkosten) € 10,00“ → Leistung **Laden** mit Preis und Aufgabe. Zugeordnet werden Laden, Tanken, Innenreinigung und Außenwäsche; unbekannte Extras erscheinen als Hinweis „Zusatzleistung prüfen“. Die Import-Vorschau zeigt die erkannten Extras
  - auch bei **Umbuchungen**: neu gebuchte Extras kommen sofort an die bestehende Buchung, der Rest der Umbuchung bleibt wie bisher zur Prüfung
  - es wird nur ergänzt: von Hand gebuchte oder stornierte Leistungen bleiben unverändert

### Datenbank
- Migration `20261027000100_import_flag_confirm.sql` (additiv): Spalte `bookings.import_flags_confirmed`, Trigger `bookings_import_flags_filter` (bestätigte Hinweise kommen bei erneutem Import derselben Mail nicht zurück), Funktion `confirm_booking_import_flag`
- Migration `20261027000200_parkos_import_services.sql` (additiv): `import_booking_mail` übernimmt `services` aus dem Import, neue interne Funktion `add_import_services`

## 0.30.0 – 26.10.2026

### Geändert
- **Laden vereinfacht:** „Ladung starten – Ladepunkt scannen“ ist wieder entfernt. Stattdessen fragt die Aufgabe „Laden“ beim **Erledigt** die geladene Energie ab (kWh mit Komma, 0–500), gespeichert an der Aufgabe
- Aufgabe „Laden“ und Fahrzeug-Detail (Leistungen) zeigen die geladenen kWh
- **Abgebrochene Ladung:** Die Säule zählt nach dem Neu-Anstecken wieder ab 0. In der laufenden Aufgabe „Zwischenstand erfassen“ speichert den Stand des abgebrochenen Ladevorgangs; beim Erledigt lassen sich zusätzlich vergessene Ladevorgänge eintragen. Die App summiert alle Ladevorgänge und zeigt die Einzelwerte
- Entfernt aus 0.29.0: Ladepunkte mit QR-Aufklebern, Kempower-Abruf (Edge Function `charging-sync`), *Einstellungen → Laden*, Abrechnung pro kWh, Push „Ladung beendet“. Die Migration aus 0.29.0 wurde nie angewendet und ist entfernt; behebt den Fehler „Could not find the table public.charging_session_board“

### Datenbank
- Migration `20261026000200_task_energy_kwh.sql` (additiv): Spalte `tasks.energy_kwh numeric(10,3)` mit Prüfung 0–500
- Migration `20261026000300_task_energy_parts.sql` (additiv): Spalte `tasks.energy_parts jsonb` (einzelne Ladevorgänge), `energy_kwh` ist die Summe

## 0.29.0 – 26.10.2026

### Neu
- **Laden erfassen**: In der Aufgabe „Laden“ den QR-Aufkleber am Ladepunkt scannen, die App koppelt den Ladevorgang an Fahrzeug und Buchung
  - mit Kempower-Schnittstelle: Ladung wird automatisch erkannt, Energie (kWh), Ladestand, Leistung und Dauer laufen mit und werden bei Ladeende festgeschrieben
  - ohne Schnittstelle (Standard, bis der Zugang vorliegt) oder wenn die Säule nichts liefert: Werte von Hand eintragen (kWh mit Dezimalkomma, Ladestand von/bis, Beginn/Ende)
  - Hinweis, wenn das Fahrzeug nicht auf dem Ladeplatz steht, mit „Auf Ladeplatz umbuchen“
  - „Ladung trennen“ bei falschem Scan; der Code vom Display der Säule wird erkannt und abgelehnt (gilt nur für einen Ladevorgang)
- Fahrzeug-Detail: Abschnitt **Ladungen** mit allen Ladevorgängen und Summe kWh
- Zentraler Scan: Ladepunkt-Aufkleber öffnet die laufende Ladung
- *Einstellungen → Laden* (Admin): Schnittstelle an/aus, Abfrageintervall, Abrechnung (Pauschale oder pro kWh mit Preis), Aufgabe automatisch abschließen, „Verbindung testen“ mit Stationsliste, Ladepunkte anlegen/bearbeiten (Station-ID, Connector, eichrechtskonform), QR-Aufkleber drucken
- Abrechnung pro kWh: Betrag per Knopf in die Leistung „Laden“ der Buchung übernehmen, nur bei eichrechtskonformen Ladepunkten und Werten aus der Säule; Eintrag in der Buchungshistorie
- Push-Benachrichtigung **Ladung beendet** (an Personal; Geräte mit „Fahrzeug bereit“ erhalten sie automatisch)

### Datenbank
- Migration `20261026000100_charging.sql` (additiv): Tabellen `charge_points`, `charging_sessions`, `charging_sync_state`, View `charging_session_board`, Einstellung `charging`, Ereignis `charging_ended`, Funktionen `start_charging`, `save_manual_charging`, `cancel_charging`, `apply_charging_price`, `charging_status`, `request_charging_test` (App) sowie `charging_dispatch`, `charging_open_sessions`, `charging_apply`, `charging_sync_finished` u. a. (nur Edge Function), Cron-Job `charging-sync` (jede Minute, gedrosselt auf das Abfrageintervall)
- Seed: Ladepunkte `LP1`/`LP2` an Ladeplatz 1/2
- Edge Function `charging-sync` (Kempower ChargEye REST-API, Token-Cache, Aufruf nur aus der Datenbank)

## 0.28.0 – 26.10.2026

### Geändert
- Protokolle: Das Pflichtfoto „Fahrzeugschein“ ist ersetzt durch ein Foto der **Tank- bzw. Ladestandsanzeige** (Beschriftung nach Antriebsart: Tankanzeige, Ladestand oder Tank-/Ladestand), auch im PDF
- Bereits aufgenommene Fahrzeugschein-Fotos bleiben erhalten und erscheinen unter „Weitere Fotos“

## 0.27.1 – 25.10.2026

### Geändert
- Push-Benachrichtigungen brauchen keine eigenen Secrets an der Edge Function mehr: privater VAPID-Schlüssel und Aufruf-Secret liegen im Supabase Vault (`push_vapid_private_key`, `push_send_secret`), `push-send` liest sie mit dem Service-Zugang über `push_send_config()`. Gesetzte Function-Secrets haben weiter Vorrang

### Datenbank
- Migration `20261025000400_push_config_vault.sql` (additiv): Funktion `push_send_config()` (nur service_role), Einstellung `push_vapid_subject`

## 0.27.0 – 25.10.2026

### Neu
- Rolle **Fahrer** neben Admin und Personal; Rollen sind frei kombinierbar (z. B. Personal + Fahrer)
  - *Einstellungen → Personal*: Rollen je Person per Mehrfachauswahl, ebenso beim Einladen
  - Reiner Fahrer sieht nur *Shuttle* (Fahreransicht mit „Nur meine und noch offene Fahrten“) und die Einstellungen; alle anderen Seiten leiten zur Shuttle-Ansicht
  - Fahrerauswahl in der Dispo zeigt Konten mit Rolle Fahrer
- Benachrichtigungen: Empfänger je Ereignis als Mehrfachauswahl (Personal, Admins, Fahrer); „Shuttle fällig“ geht jetzt auch an Fahrer
- Konto zeigt alle Rollen

### Datenbank
- Migration `20261025000500_driver_role.sql` (additiv): Spalte `profiles.roles` (synchron mit `profiles.role` für ältere Versionen), Funktionen `is_member`, `is_driver`, `notify_roles`; `is_staff` gilt nur noch für Personal/Admins, reine Fahrer bekommen per RLS nur Fahrten, eigene Push-Geräte und Push-Einstellungen; Empfänger und Vorbelegung der Benachrichtigungen nach Rollenliste
- Edge Function `user-invite` nimmt mehrere Rollen an (die App setzt die Rollen nach der Einladung zusätzlich, funktioniert also auch mit der bisherigen Fassung)

## 0.26.1 – 25.10.2026

### Behoben
- Auslieferung auf Fly.io schlug seit 0.25.0 fehl: Der Docker-Build schloss den ganzen Ordner `supabase` aus, das Frontend importiert aber `supabase/functions/_shared/webpush.ts` (Web Push). Ausgeschlossen werden jetzt nur Migrationen, Tests und Seeds

## 0.26.0 – 25.10.2026

### Neu
- Hol- & Bringservice in der Dispo (*Shuttle*): Übergabe am Terminal
  - je Fahrzeug zwei Aufträge: „Übernahme am Terminal“ zur Ankunftszeit und „Rückgabe am Terminal“ 30 min nach der Landung
  - eigene Aufträge statt Sammel-Slot, ohne Platzanzeige; „Zeit ändern“ statt „Umsetzen“
  - Fahreransicht zeigt „Terminal: Auto übernehmen → Platz“ bzw. „Platz → Terminal: Auto übergeben“
  - Umbuchung, Storno und Wechsel zwischen Shuttle und Hol- & Bring planen automatisch neu
- Fahrzeug-Detail zeigt Übernahme und Rückgabe am Terminal
- Terminal aus der Flugnummer (Lufthansa-Gruppe und Star Alliance → T2, sonst T1), angezeigt bei jedem Fahrgast und als Treffpunkt der Hol- & Bring-Aufträge; Zuordnung in den Einstellungen (`airport_terminal_map`)
- Hol- & Bring-Aufträge zeigen, mit welchem Shuttle der Fahrer zum Terminal und wieder zurück fährt

### Datenbank
- Migration `20261025000300_valet_terminal.sql` (additiv): Auftragsart `pickup_delivery`, Einstellungen `valet_return_after_landing_minutes`, `valet_handover_minutes`, `shuttle_transfer_minutes`, `airport_terminal_map`, Funktionen `terminal_for_flight`, `shuttle_slot_before`, `valet_driver_shuttle_at`, `transport_board` mit Terminal und Fahrer-Shuttle, `plan_booking_transport` und `move_transport_passenger` erweitert; bestehende Hol- & Bring-Buchungen werden eingeplant

## 0.25.0 – 25.10.2026

### Neu
- Push-Benachrichtigungen für das Personal, auch bei geschlossener App (*Einstellungen → Benachrichtigungen auf diesem Gerät*)
  - Ereignisse: neue Buchung, Umbuchung/Storno, Import prüfen (nur Admins), Umsetzen nötig (Regal-Konflikt und Erinnerung vor Fälligkeit), Ankunft bald, Abholung bald, Fahrzeug bereit, Shuttle fällig (an den eingeteilten Fahrer, sonst an alle)
  - Pro Gerät: Gerätename, Ereignisse einzeln an/aus, „Testbenachrichtigung senden“, Abmelden
  - Tippen auf die Benachrichtigung öffnet die passende Ansicht (Fahrzeug, Aufgaben, Shuttle)
  - Bei geöffneter App erscheint ein Hinweis unten statt einer Systembenachrichtigung
  - Wer eine Buchung selbst anlegt oder ändert, wird darüber nicht benachrichtigt
  - Inhalte ohne Kundennamen und Kontaktdaten (nur Kennzeichen, Zeiten, Platz, Status)
  - iPhone/iPad: Hinweis „Zum Home-Bildschirm hinzufügen“, wenn die App nicht installiert ist
- Admin: Ereignisse global an/aus, Empfänger (alle / nur Admins), Vorlaufzeiten (Ankunft, Abholung, Umsetzen, Shuttle), angemeldete Geräte (abmelden/aktivieren) und die letzten 50 Meldungen mit Status
- App-Updates werden weiterhin nur per Banner gemeldet, nicht per Push

### Technik
- Web Push ohne Drittanbieter: Verschlüsselung (RFC 8291) und VAPID (RFC 8292) mit WebCrypto in `supabase/functions/_shared/webpush.ts`, gegengeprüft mit `http_ece`/`web-push`
- Edge Function `push-send` (Aufruf nur aus der Datenbank per Secret-Header); `npm run push:keys` erzeugt die Schlüssel
- Service Worker bindet `push-handler.js` per `importScripts` ein; der Aktualisierungs-Flow (Prompt, Zurückhalten bei offenem Protokoll) ist unverändert

### Datenbank
- Migration `20261025000200_push_notifications.sql` (additiv): Tabellen `push_subscriptions` und `notifications` (Outbox mit `dedupe_key`, RLS), Einstellungen `notifications` und `push_vapid_public_key`, Trigger auf Buchungen, Importen und Umsetz-Aufgaben, Funktionen `enqueue_notification`, `enqueue_due_notifications`, `dispatch_push`, `claim_push_batch`, `finish_push`, `save_push_subscription`, `set_push_events`, `remove_push_subscription`, `send_test_push`; Cron-Jobs `push-due-notifications` (5 min) und `push-dispatch` (1 min); Demo-Daten lösen keine Meldungen aus

## 0.24.0 – 25.10.2026

### Neu
- Shuttle-Dispo (*Shuttle* in der Navigation, am Smartphone in der unteren Leiste)
  - Fahrten entstehen automatisch aus Buchungen mit Shuttle: Hinfahrt im nächsten Slot nach Ankunft am Platz (+15 min Annahme), Rückfahrt im nächsten Slot nach der Landung (+30 min Gepäck)
  - Halle (Premium) und Zeiten außerhalb der Betriebszeiten (05:00–23:00) werden Fahrten „auf Abruf“ zur genauen Uhrzeit
  - Umbuchung, Storno, geänderte Personenzahl oder geänderte Einstellungen planen automatisch neu; leere Fahrten verschwinden
  - Tagesansicht Heute/Morgen mit Vor/Zurück, getrennt nach „Zum Flughafen“ und „Vom Flughafen“
  - Pro Fahrt: Uhrzeit, Personen/Plätze mit Warnung „überbucht“, Fahrer einteilen, Losfahren → Erledigt
  - Pro Fahrgast: Kennzeichen (zum Fahrzeug), Personen, Flugnummer, Ankunft bzw. Landung, Wartezeit am Terminal, Anrufen
  - Umsetzen in eine andere Fahrt oder eine neue Fahrt auf Abruf; „von Hand ↺“ gibt den Fahrgast wieder an die Automatik
  - Fahreransicht: nur Uhrzeit, Route, Kennzeichen, Personen und der nächste Schritt; „Nur meine Fahrten“
- Fahrzeug-Detail zeigt die Shuttle-Fahrten der Buchung mit Link in die Dispo
- Dashboard warnt, wenn ein Shuttle heute oder morgen überbucht ist

### Datenbank
- Migration `20261025000100_shuttle_planning.sql` (additiv): Spalte `transport_passengers.manual`, Einstellungen `shuttle_checkin_minutes` und `shuttle_pickup_after_landing_minutes`, Funktionen `plan_booking_transport`, `shuttle_slot_at`, `replan_transport`, `move_transport_passenger`, `reset_transport_passenger`, `transport_board`, `booking_transport`, `list_drivers`, Trigger auf Buchungen und Einstellungen; bestehende Shuttle-Buchungen werden eingeplant

## 0.23.0 – 22.10.2026

### Neu
- Parkos-Mail importieren (*Fahrzeuge → Parkos-Mail*): Mailtext einfügen oder `.eml`/`.html` hochladen, Vorschau mit allen Feldern und Hinweisen, dann „Buchung übernehmen“
  - liest Reservierungsnummer, Name, Telefon (nicht die Betriebsnummer aus dem Abschnitt „Parkplatz“), Sprache, Fahrzeug, Kennzeichen, Personen, Parkform, Transfer, Flüge, Ankunft, Landung, Preis, Auszahlung und „im Voraus bezahlt“
  - Abholung = Landung + Puffer aus den Einstellungen (60 min), korrekt über die Zeitumstellung
  - Kennzeichen „M MM 3839“ wird zu „M-MM 3839“; nicht eindeutige Kennzeichen werden markiert
  - erneuter Import derselben Reservierung aktualisiert statt zu duplizieren (Änderungen in der Buchungshistorie)
  - Umbuchungen, Stornos, unbekannte Mails, unbekannte Parkformen und fremde Absender werden nicht automatisch übernommen, sondern zur Prüfung abgelegt
- Prüfliste „n prüfen“ in der Fahrzeugliste: eingelesene Mails mit Status, Rohtext und „Als erledigt markieren“
- Fahrzeugliste: Hinweis „Parkos“ und „prüfen“ am Kennzeichen; Fahrzeug-Detail zeigt Auszahlung und Import-Hinweise
- Buchungsformular nutzt den Puffer aus den Einstellungen

### Geändert
- „Anzahl Tage“ zählt Kalendertage inklusive (wie Parkos), nicht mehr angefangene 24-Stunden-Blöcke

### Datenbank
- Migration `20261022100000_parkos_mail_import.sql`: Tabelle `booking_imports` (Rohtext, Parse-Ergebnis, Status, RLS), Spalten `bookings.portal_payout` und `bookings.import_flags`, Einstellungen `return_buffer_minutes` und `parkos_product_map`, Funktionen `import_booking_mail` und `resolve_booking_import`; `upsert_booking` auch für den Service-Zugang (späterer IMAP-Abruf); Fahrzeugliste mit neuen Spalten
- Gemeinsamer Unterbau für den späteren automatischen IMAP-Abruf: derselbe Parser (ohne Browser-Funktionen) und dieselbe Datenbankfunktion

## 0.22.0 – 22.10.2026

### Neu
- Buchungen haben Flug- und Transferangaben: Flug hin, Flug zurück, Landung Rückflug, Sprache, Transfer (erste Quelle: Parkos-Testbuchung #494PHBR)
- Fahrzeug-Detail zeigt Flüge, Landung, Transfer und Sprache; Quelle „Parkos“ wird benannt
- Formular „Buchung anlegen/bearbeiten“: neuer Abschnitt „Flug & Transfer“. Ist eine Landung eingetragen, schlägt die App die Abholung am Platz vor (Landung + 60 min) und übernimmt sie auf Tippen
- Flugnummern werden vereinheitlicht („lh 123“ → „LH123“), Änderungen an den neuen Feldern erscheinen in der Buchungshistorie

### Datenbank
- Migration `20261022083159_booking_flight_fields.sql`: Spalten `flight_out`, `flight_return`, `return_flight_at`, `customer_language`, `transfer_note` (additiv, bereits auf Prod und Staging angewendet)
- Migration `20261022083534_booking_flight_fields_upsert.sql`: `upsert_booking` speichert die neuen Felder, `after_booking_update_history` protokolliert sie

## 0.21.0 – 17.10.2026

### Neu
- Einstellungen → „Stellplätze: Halle & Außenfläche“ (nur Admin): Größe per +/− einstellen
  - Halle: Regale × Ebenen, z. B. 4 Regale × 2 Ebenen (1–30 Regale, 1–5 Ebenen)
  - Außen A (mit Plane) und Außen B (ohne Plane): Reihen × Plätze je Reihe (1–9 Reihen, 1–99 Plätze)
- Vorschau zeigt, welche Plätze dazukommen oder wegfallen; steht auf einem wegfallenden Platz ein Fahrzeug oder ist er reserviert, ist die Umstellung gesperrt, bis umgesetzt ist
- Wegfallende Plätze werden deaktiviert, nicht gelöscht: sie verschwinden aus Lageplan, Platzvorschlägen und Etiketten und kommen beim Vergrößern mit demselben QR-Code zurück
- Lageplan Halle zeigt so viele Ebenen, wie eingestellt sind (vorher fest E1–E3)

### Datenbank
- Funktionen `set_hall_layout(Regale, Ebenen)` und `set_outdoor_layout(Bereich, Reihen, Plätze)`, Ebenen 1–5 erlaubt. Migration `20261017000100_site_layout.sql`

## 0.20.1 – 11.10.2026

### Geändert
- Übergabeprotokoll: nur noch ein Feld „Kilometerstand“, vorbelegt mit dem Stand der Annahme; darunter „Annahme: … km · +… km“ (Hinweis „bitte prüfen“ bei mehr als 5 km oder weniger als bei der Annahme). „Annahme-Stand übernehmen“ setzt den Stand zurück

## 0.20.0 – 11.10.2026

### Geändert
- Übergabeprotokoll: Kilometerstand der Annahme wird übernommen und ausgegraut angezeigt; erfasst werden nur die seither gefahrenen Kilometer („+ seither gefahren“), der KM-Stand der Übergabe wird daraus berechnet. Hinweis ab mehr als 5 km, bei Abweichung (z. B. Tippfehler in der Annahme) lässt sich der Stand weiterhin direkt eingeben

## 0.19.0 – 09.10.2026

### Geändert
- Auschecken/Umsetzen: Ziele „Aufbereitung 1/2“ und „Ladeplatz 1/2“ entfernt
- Auschecken in die Übergabezone fragt danach „Übergabeprotokoll jetzt erstellen?“ und öffnet auf Wunsch direkt das Übergabeprotokoll
- „Übergeben (verlässt das Gelände)“ öffnet das Übergabeprotokoll direkt bei den Unterschriften (veralteter Hinweis „folgt in Schritt 10“ entfernt)
- Übergabeprotokoll in der Übergabezone vorbereiten: „Entwurf speichern – Unterschrift bei Übergabe“ sichert den Entwurf und führt zurück zum Fahrzeug
- „Abschließen & Fahrzeug übergeben“: mit dem Abschluss des Übergabeprotokolls wird das Fahrzeug ausgecheckt und die Buchung abgeschlossen; „Fahrzeug übergeben“ bleibt als Rückfall, falls das Auschecken fehlschlägt
- Aufgabe: Popup schließt sich nach Klick auf „Erledigt“ automatisch

## 0.18.0 – 09.10.2026

### Geändert (Issue #16)
- Schlüsselkonzept: 1 Schlüsselfach pro Stellplatz, Fach-Code = Stellplatz-Code. Die App erfasst keine Schlüssel. Hinweise lauten jetzt „Schlüssel ins Fach R1-E1 legen“, „Schlüssel mitnehmen: Fach R1-E1 → Fach R4-E2“ bzw. „Schlüssel aus Fach R1-E1 nehmen, er geht mit dem Fahrzeug“ (Aufbereitung, Ladeplatz, Puffer, unterwegs)
- Einparken vom Stellplatz aus: Scan eines freien Stellplatzes öffnet das Einchecken mit diesem Platz, dort Fahrzeug zuordnen und bestätigen. Scan eines belegten Platzes öffnet das Fahrzeug
- Fahrzeugliste: Spalte „Stellplatz / Fach“; steht das Fahrzeug nicht auf einem Stellplatz, steht dort der Ort (z. B. „in Aufbereitung“)
- Umsetz-Aufgaben enthalten „Schlüssel mitnehmen: Fach [alt] → Fach des neuen Stellplatzes“
- Einstellungen → Betrieb → „Stellplätze/QR-Codes“: Fachliste mit Code, Stellplatz, Bereich und Fahrzeug; Etiketten mit QR-Code (`PF-LOC`) für Stellplatz-Schild und Fach. Ersetzt den Druckbogen für Schlüsselanhänger

### Datenbank
- Tabelle `keys` gelöscht, `move_vehicle` erfasst keine Schlüssel mehr (Parameter `p_key_code` wird ignoriert, ältere Tablets funktionieren weiter). Migration `20261009000300_key_slot_per_location.sql`

## 0.17.1 – 09.10.2026

### Behoben
- Protokoll: Schlägt das Speichern in der Datenbank fehl, erscheint eine Meldung mit dem Grund und „Erneut versuchen“. Bisher blieb nur der Hinweis „Entwurf auf dem Gerät gesichert“ stehen (Issue #9, Befund 2)
- „Entwurf gespeichert“ erscheint nur, wenn die Datenbank den Stand bestätigt hat. Offline zeigt die Kopfzeile „Offline: Entwurf auf dem Gerät gesichert“
- Schadenskarte: Nach „Speichern“ zeigt die Karte „✓ Schaden gespeichert“, sobald die Datenbank den Stand bestätigt hat (bzw. „Offline“ oder „Nicht gespeichert“)

## 0.17.0 – 09.10.2026

### Geändert
- Schlüsselanhänger tragen den Stellplatz-Code: Jeder Platz in Halle und Außenfläche hat einen fest gedruckten Anhänger (z. B. R1-E1) mit QR-Code `PF-KEY:R1-E1`. Die Schlüsselfächer K-001 bis K-150 entfallen
- Einchecken ohne eigenen Schlüssel-Schritt. Nach dem Einlagern zeigt die App „Schlüssel an den Anhänger R1-E1 hängen“
- Umsetzen und Auschecken zeigen, was mit dem Schlüssel zu tun ist (umhängen, abnehmen, übergeben)
- Fahrzeugdetail zeigt als Schlüssel den Anhänger des aktuellen Platzes bzw. „beim Fahrzeug“
- Scan eines Schlüsselanhängers öffnet das Fahrzeug auf diesem Platz, bei freiem Platz den Lageplan

### Neu
- Druckbogen „Schlüsselanhänger drucken“ (Einstellungen → Betrieb): ein Etikett je Stellplatz mit Code und QR-Code, 3 × 7 Etiketten (63,5 × 38,1 mm) je A4-Bogen, filterbar nach Bereich

## 0.16.0 – 09.10.2026

### Neu
- Ladestand im Annahme- und Übergabeprotokoll wieder erfassbar: Textfeld in Prozent (1–100). Elektro erfasst den Ladestand, Hybrid Tankstand-Slider und Ladestand, Verbrenner nur den Tankstand
- Ladestand ist Pflicht zum Abschließen (Elektro und Hybrid), erscheint im Vergleich mit der Annahme und im PDF als „80 %“ (Feld „Batterie“)

### Datenbank
- Neue Spalte `protocols.charge_level` (`smallint`, Prozent 1–100), Migrationen `20261009000100_charge_level.sql` und `20261009000200_charge_level_percent.sql` (nur additiv). Die bis 0.14.0 erfassten Akkustände in Prozent sind nicht wiederherstellbar

## 0.15.1 – 09.10.2026

### Neu
- Personal-Verwaltung in den Einstellungen (nur Admins): Liste mit Rolle und Status, Rolle ändern, aktivieren und deaktivieren
- Konten nur per Admin-Einladung: Edge Function `user-invite` versendet den Einladungslink, der Eingeladene vergibt sein Passwort auf `/passwort` (mindestens 12 Zeichen)
- Der letzte aktive Admin kann nicht deaktiviert oder herabgestuft werden (Datenbank-Trigger `guard_last_admin`)

### Geändert
- Eingeladene Personen müssen beim ersten Login ein eigenes Passwort festlegen, bevor sie die App nutzen
- Profile speichern die E-Mail-Adresse; Profile werden nicht mehr gelöscht, nur deaktiviert

## 0.14.0 – 08.10.2026

### Neu
- Dashboard (vormals „Heute“) mit Datumsauswahl: Heute, Morgen und Woche, Vor- und Zurück-Navigation über Tage bzw. Wochen. Warnungen für heute und morgen bleiben immer sichtbar
- Schadensfotos in hoher Auflösung (längste Kante 2400 px, WebP 0,85); Lightbox mit Pinch-to-Zoom und Doppeltippen für alle Fotos
- Tankstand als Slider mit 8 Segmenten (Verbrenner und Hybrid)

### Geändert
- Vallet entfällt, Leistung heißt „Hol- & Bringservice“ (`return_mode` `pickup_delivery`). Bestehende Buchungen werden umgeschrieben; Vallet-Fahrten aus dem Shuttle-Bereich entfernt
- Kilometerstand mit einer Nachkommastelle: Eingabe mit Dezimalkomma (z. B. 84213,5), Speicherung mit Punkt
- Akkustand entfällt im Protokoll und im PDF
- Schadenskarte mit Speichern-Button pro Eintrag. Ungespeicherte Schäden blockieren das Abschließen; bereits hochgeladene Fotos bleiben erhalten
- Stellplatz-Label im Lageplan zeigt das Abholdatum („Abholung dd.mm.“)
- Im PDF erscheint der Tankstand als „x/8“, der Kilometerstand mit Tausendertrennzeichen (z. B. „84.213,5 km“)

### Behoben
- Bestehende Tankstände (10/25/50/75/100 %) wurden beim Migrieren auf Segmente umgerechnet (1/2/4/6/8)

## 0.13.2 – 08.10.2026

### Behoben
- Protokoll-PDFs mit vielen Fotos passen immer unter das Upload-Limit von 1,5 MB: Ist das PDF zu groß, werden die Fotos darin stufenweise kleiner gerechnet (bisher wurde ein PDF mit z. B. 23 Fotos 1,7 MB groß und vom Server abgelehnt)

## 0.13.1 – 08.10.2026

### Behoben
- PDF: Fehlender Tank- oder Akkustand erscheint als „– %“ statt „? %“
- PDF: Anführungszeichen („ “ ’), Gedankenstriche, € und … in Bemerkungen und Schadensbeschreibungen werden nicht mehr zu „?“; nicht darstellbare Zeichen werden lesbar ersetzt (→ wird ->, č wird c), Emojis entfallen
- PDF: Beschriftungen mit echten Umlauten („Erfasste Schäden“, „Fahrzeug-Übergabeprotokoll“, „Vorläufiger Entwurf“)

## 0.13.0 – 08.10.2026

### Geändert
- Protokolle ohne Checkliste (Sauberkeit/Zubehör): Die Karte entfällt im Formular, der Abschnitt entfällt im PDF; die folgenden Abschnitte rücken nach
- Schäden werden mit einem Freitext beschrieben statt mit Art und Intensität; das PDF zeigt eine Spalte „Beschreibung“. Ältere Einträge werden automatisch übernommen („Kratzer, Mittel“)
- Vergleich zur Annahme: Als neu gilt ein Schaden an einer Position, an der bei der Annahme keiner erfasst war

### Behoben
- PDF: Mehrzeilige Bemerkungen ragen nicht mehr aus ihrem Rahmen

## 0.12.0 – 08.10.2026

### Neu
- Passender Stellplatz direkt nach der Annahme: Das abgeschlossene Annahmeprotokoll zeigt den empfohlenen Platz mit Begründung, „Einchecken auf …“ übernimmt ihn ins Einchecken
- Einchecken zeigt den empfohlenen Platz schon beim Schlüssel-Schritt und wählt ihn vor

## 0.11.0 – 07.10.2026

### Neu
- Schadenskarte aus dem ADE Fleet Manager in Annahme- und Übergabeprotokoll: Position wird in der Fahrzeuggrafik (Oben, Vorne, Hinten, Links, Rechts, Innenraum) angetippt statt aus einer Liste gewählt; Positionen weiterer Schäden sind rot markiert, Reiter mit Schäden tragen einen roten Punkt
- Abgeschlossene Protokolle zeigen die Grafik nur zur Ansicht

## 0.10.3 – 06.10.2026

### Intern
- Automatisches Deployment: Jeder Merge auf `main` wird geprüft (Typecheck, Tests, Build) und auf Fly.io ausgeliefert (GitHub-Workflow, Secret `FLY_API_TOKEN`)

## 0.10.2 – 06.10.2026

### Dokumentation
- Mail-Dienst als zurückgestellt vermerkt (ANNAHMEN.md); Protokolle und PDFs funktionieren ohne ihn

## 0.10.1 – 06.10.2026

### Dokumentation
- README vollständig: Einrichtung (Umgebungsvariablen, Migrationen, Seed- und Demo-Befehl, Konten freischalten, Edge Functions und Mail-Secrets), Prüfbefehle und Testablauf für die Abnahme von Phase 1

## 0.10.0 – 06.10.2026

### Neu
- Heute-Ansicht nach Klick-Prototyp: Kennzahlen Ankünfte, Abholungen (davon Halle), offene Aufgaben (fällig heute) und Umsetzen nötig
- Ablauf heute: Ankünfte und Abholungen nach Uhrzeit mit Status (erledigt, erwartet, überfällig, bereit, „n offen“), Rückgabeart, Stellplatz, offene Leistungen und Hinweis „Zahlung offen“; Tippen öffnet das Fahrzeug
- „Braucht Aufmerksamkeit“: Abholungen heute/morgen mit offenen Leistungen, Umsetz-Konflikte im Regal, nicht angekommene Anreisen, offene Zahlungen vor Abholung
- Belegung Halle / Außen A / Außen B; Live-Aktualisierung über Realtime und jede Minute
- Fahrzeugliste und Aufgaben-Board lassen sich per Link vorfiltern (`?filter=`)

## 0.9.0 – 06.10.2026

### Neu
- Annahme- und Übergabeprotokoll nach Klick-Prototyp: Basisdaten, Kilometerstand, Tankstand (Res./¼/½/¾/voll) bzw. Akkustand nach Antriebsart, Bedingungen, Checkliste Sauberkeit/Zubehör, Fotos vorne/hinten/links/rechts/Fahrzeugschein, Schäden mit Position, Art, Intensität und Foto, weitere Fotos, Bemerkung
- Unterschrift Kunde und Mitarbeiter per Finger/Stift, als PNG über den Media-Service gespeichert
- Übergabeprotokoll zeigt den Vergleich zur Annahme (KM, Tank/Akku, neue Schäden) und übernimmt FIN und Zubehör
- PDF im Layout der Vorlage aus Vehicle Protocol Pro V2 (fahrzeug-protokolle-v2), wird beim Abschließen erzeugt, gespeichert und kann geteilt bzw. heruntergeladen werden; Vorschau als Entwurf mit Wasserzeichen
- Versand des PDFs per E-Mail über die Edge Function, im Prototyp nur an die Testadresse; Versandstatus wird angezeigt, erneutes Senden möglich
- Entwürfe werden automatisch gesichert (sofort auf dem Gerät, kurz danach in der Datenbank) und nach Neuladen wiederhergestellt; App-Updates warten, solange ein Protokoll offen ist
- Nach der Annahme „Weiter zum Einchecken“, nach der Übergabe „Fahrzeug übergeben“
- Fahrzeug-Detail: Protokolle mit Status, Starten/Fortsetzen/PDF; Verlauf zeigt unterschriebene Protokolle
- Check-in: Schritt „Protokoll“ zeigt, ob das Annahmeprotokoll fehlt, angefangen oder unterschrieben ist

## 0.8.1 – 06.10.2026

### Intern
- Datenbank für Protokolle vorbereitet: Entwurf/abgeschlossen, Prüfer, Ort, FIN, Bedingungen, Checkliste, Kunden-Unterschrift, Mail-Status; abgeschlossene Protokolle sind unveränderlich (Trigger), je Buchung höchstens ein Annahme- und ein Übergabeprotokoll
- Medien erhalten einen Foto-Slot (z. B. vorne, schaden_0, signature); Media-Service kann PDFs hochladen
- Edge Function `protocol-mail` vorbereitet: versendet das Protokoll-PDF im Prototyp nur an die Testadresse, ohne eingerichteten Mail-Dienst wird „nicht eingerichtet“ vermerkt
- Datenbank-Test `60_protocols`

## 0.8.0 – 06.10.2026

### Neu
- Aufgaben-Board nach Klick-Prototyp: Spalten Offen / In Arbeit / Erledigt heute (Smartphone als Tabs), Filter Aufbereitung, Laden/Tanken, Umsetzen, Service, „Nur heute fällig“, sortiert nach Fälligkeit, überfällige Fristen rot, Live-Aktualisierung über Realtime
- Aufgabe öffnen (Board oder Fahrzeug-Detail): Teilschritte abhaken (erster Haken startet die Aufgabe), Fotos aufnehmen über den Media-Service (Komprimierung, Offline-Queue, nur Thumbnails in der Liste), Notiz, Starten / Erledigt / Wieder öffnen
- Wer eine Aufgabe begonnen bzw. erledigt hat, wird mit Zeit gespeichert und auf den Karten angezeigt
- Umsetz-Aufgaben zeigen Anzahl Bewegungen und verlinken in den Lageplan
- Sind alle Leistungsaufgaben erledigt, wechselt das Fahrzeug automatisch auf „bereit“
- View `task_board` (Aufgabe mit Fahrzeug, Ort, Leistung, Personen, Fotoanzahl)

## 0.7.0 – 06.10.2026

### Neu
- Lageplan nach Klick-Prototyp: Halle als Regalraster (Tablet R1–R8 × E3–E1, Smartphone je Regal eine Zeile), Außen A/B als Reihen mit Platznummern, Arbeitsorte/Puffer/unterwegs mit Auslastung; Farben nach Abholdatum, freie Plätze gestrichelt, „nur mit Umsetzen“ grau; Kapazitätsanzeige Halle/Außen; Konflikt-Banner je Regalspalte; Live-Aktualisierung über Realtime
- Detailpanel rechts (Tablet) bzw. als Bottom-Sheet (Smartphone) mit Auschecken, Umsetzen, Details; freie Plätze mit „Fahrzeug hier einchecken“
- Einchecken in Schritten: Fahrzeug wählen → Schlüssel scannen oder freies Fach wählen → Platzvorschlag (Halle über Regal-Logik, Außen nach Abdeckplane) → bestätigen per Button oder Stellplatz-QR; Hinweis bei offenen Leistungen mit „Erst Aufbereitung“; Abweichung vom Vorschlag wird als Warnung angezeigt; App-Updates werden während des Check-ins zurückgehalten
- Auschecken/Umsetzen/Übergeben mit Zielauswahl (Aufbereitung, Ladeplatz, Übergabezone, Vallet unterwegs, anderer Stellplatz, Übergabe); Regelverstöße meldet die Datenbank im Klartext
- Scannen: Schlüssel frei → Einchecken, Schlüssel belegt → Fahrzeug, Stellplatz → Lageplan; Kamera über BarcodeDetector bzw. jsQR (iPad/iPhone), manuelle Eingabe immer möglich
- Fahrzeug-Detail: Einchecken bzw. Umsetzen/Auschecken direkt im Bereich „Ort & Schlüssel“, Link „Im Lageplan zeigen“

## 0.6.0 – 05.10.2026

### Neu
- Regal-Logik Halle (Abschnitt 5) als Datenbankfunktionen mit Tests:
  - `suggest_hall_location`: Platzvorschlag „passt“ / „nicht geeignet“ / „nur mit Umsetzen (N Bewegungen)“, Pufferplatz als Ausweichmöglichkeit
  - `check_column`: Konflikte einer Regalspalte inkl. Anzahl Umsetzvorgänge
  - Automatische Umsetz-Aufgaben bei Konflikten (auch nach Umbuchung), fällig vor der früheren Abholung; aufgelöste Konflikte schließen ihre Aufgabe
- `move_vehicle`: einziger Weg für Ein-/Auschecken und Umsetzen – prüft „Einlagern von oben, Auslagern von unten“, Belegung und Kapazität, setzt Status (eingelagert, unterwegs, übergeben), ordnet Schlüsselfach zu bzw. gibt es frei, warnt bei offenen Leistungen auf E2/E3 und bei Abweichung von der Sollreihenfolge
- View `location_board` (Belegung je Ort für den Lageplan)

## 0.5.0 – 05.10.2026

### Neu
- Anmeldung (E-Mail + Passwort) mit Freischaltprüfung; Konto und Abmelden in den Einstellungen
- Fahrzeugliste nach Klick-Prototyp: Suche (Kennzeichen, Kunde, Firma, Buchungs-Nr.), Filter-Chips mit Anzahl (Halle, Außen, Heute raus, Offene Leistungen, Laden/Tanken, Storniert), Abholung mit Farbpunkt nach Datum, Leistungs-Chips, Spalte Zahlungsstatus; Smartphone als Karten mit Farbbalken
- Fahrzeug-Detail: Buchung, Ort & Schlüssel, Leistungen mit Fortschritt, Protokolle (Platzhalter), Verlauf aus Bewegungen und Buchungshistorie; Bearbeiten und Stornieren
- Hinweis bei importierten Buchungen mit unsicherem Kennzeichen
- Datenbank-View `booking_list` für die Liste (eine Abfrage, RLS des Aufrufers)
- Testdatei `docs/testdaten/Buchungsliste_Test_5_Zeilen.xlsx` im Format der Vorlage

### Behoben
- Excel-Uhrzeiten werden auf Minuten gerundet (Excel liefert 07:00 als 06:59:59.999)

### Geändert
- Öffentliche Supabase-Werte (URL, Publishable Key) stehen in der eingecheckten `.env`; Fly-Deploy ohne Build-Argumente

## 0.4.1 – 05.10.2026

### Behoben
- Migrationen laufen auch auf einem Projekt mit vorhandenem Altschema: Login-Trigger wird ersetzt statt neu angelegt, Storage-Policies werden nur angelegt, wenn sie fehlen
- Neues Schema, Stammdaten und Demo-Buchungen im Supabase-Projekt eingespielt; Altschema liegt in `legacy_v1`

## 0.4.0 – 05.10.2026

### Neu
- Buchungsadapter für die Excel-Vorlage „ParkHandling_Buchungsliste“ (Sheet „Buchungseingänge“): Kopfzeile wird auch unter Titelzeilen gefunden, Kennzeichen und Fahrzeug werden getrennt (unsichere Fälle bleiben im Kennzeichen und werden mit „⚠ Kennzeichen prüfen“ markiert), Preise mit Dezimalkomma, Zahlungsstatus, Aufbereitung/Pflege, Hol- & Bringservice, Transfer und Storno werden übernommen; „Anzahl Tage“ wird berechnet statt importiert
- Buchungsformular für Anlegen und Bearbeiten mit Firma, Antrieb, Gesamtpreis, Zahlungsstatus und individuellen Preisen/Beschreibungen je Leistung
- Stornieren setzt den Status „storniert“, es wird nichts gelöscht
- `upsert_booking` kann bestehende Buchungen gezielt per id bearbeiten

## 0.3.0 – 05.10.2026

### Neu
- Media-Service mit Speicher-Abstraktion `MediaStore` (`src/lib/media/`), erste Implementierung Supabase Storage; die Datenbank speichert nur provider/bucket/path
- Bild-Pipeline im Browser (Web Worker): WebP-Vollbild max. 1600 px (~250 KB) und Thumbnail 320 px (~20 KB), EXIF-Ausrichtung berücksichtigt, GPS/EXIF entfernt; JPEG-Fallback ohne WebP-Encoder; Unterschriften als verkleinertes PNG
- Direkter Upload vom Gerät per Signed Upload URL (Edge Function `media-sign`) mit Größen- und Rate-Limit pro Gerät
- Offline-Queue in IndexedDB mit automatischem Hochladen, Backoff und sichtbarem Upload-Status
- Thumbnails mit Lazy Loading, Vollbild erst in der Lightbox; Signed URLs werden gebündelt und bis kurz vor Ablauf wiederverwendet

## 0.2.0 – 05.10.2026

### Neu
- Datenmodell als Supabase-Migrationen (Abschnitt 3): Buchungen inkl. Eingang, Firma, Gesamtpreis, Zahlungsstatus und Hol- & Bringservice; Leistungen mit optionalem Preis, Beschreibung und Teilschritten; Aufgaben mit Checkliste; Medien, Orte, Bewegungen, Schlüsselfächer, Protokolle, Shuttle, Historie, Einstellungen
- Trigger: Grundreinigung wird immer gebucht, je Leistung eine Aufgabe (mit Teilschritten), alle erledigt → „bereit“, Stornos ohne Löschen, Bewegungen pflegen aktuellen Ort und Platzstatus (Halle: „nur mit Umsetzen“), Buchungshistorie
- Buchungsschnittstelle `upsert_booking`: idempotent über Quelle + Buchungs-Nr., Umbuchungen, individuelle Preise bleiben bei Re-Import erhalten
- RLS für Rollen staff/admin, Realtime für Stellplätze, Aufgaben und Transportaufträge, Indizes laut Abschnitt 11.5
- Private Storage-Buckets mit Größenlimit, Speicherverbrauch-Abfrage
- Stammdaten laut ANNAHMEN.md (Halle 8×3, Außen A/B je 2×24, Arbeitsorte, Schlüsselfächer K-001–K-150, Leistungskatalog) und 40 Demo-Buchungen inkl. falsch sortierter Regalspalte R6
- Datenbank-Tests (`npm run test:db`)

## 0.1.0 – 05.10.2026

### Neu
- Projekt-Setup mit React 19, TypeScript, Vite, Tailwind CSS 4 und Supabase-Client
- PWA (installierbar, offlinefähige App-Hülle) über vite-plugin-pwa mit `registerType: 'prompt'`
- Aktualisierungs-Flow: Prüfung beim Start, bei Rückkehr in den Vordergrund und alle 10 Minuten über Service Worker und `version.json`
- Update-Banner mit Link zum Änderungsprotokoll; Pflicht-Dialog bei Major-Versionen
- Updates werden zurückgehalten, solange ein Protokoll, eine Unterschrift oder ein Check-in offen ist; Formularentwürfe werden in IndexedDB gesichert
- App-Hülle mit Seitenleiste (Tablet) und Bottom-Bar mit zentralem Scan-Button (Smartphone), Versionsanzeige in Footer und Einstellungen
- Deployment-Konfiguration für Fly.io (statisches Frontend, Auto-Stop)
