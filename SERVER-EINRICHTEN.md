# STEMMWERK auf eigenem Server – Einrichtung und Stand

Diese Datei ist das „Gedächtnis“ für den Server: was gebaut ist, was Frank tun muss, was danach passiert.

## Ziel
- Frank nutzt STEMMWERK auf iPhone und Windows-Rechner mit **denselben Daten** (Abgleich über den Server, ca. alle 6 Sekunden).
- Kollegen bekommen zum Testen einen **eigenen Zugang mit eigenen Daten**. Sie sehen nichts von Franks Daten und Frank nichts von ihren.
- Später kann ein Kollege auch ins **gleiche** Konto (gemeinsame Baustellen): dann unter „Team“ einladen statt eigenem Zugang.

## Was fertig programmiert und getestet ist (Stand 14.12.2026)
- Server mit Anmeldung ohne Passwort (Link per E-Mail), Daten und Dateien je Konto getrennt.
- **Betreiber-Seite** `/betreiber.html` (nur für `BETREIBER_EMAIL`): Kollegen-Zugang anlegen, Liste aller Zugänge. In der App oben „👥 Zugänge verwalten“.
- Automatische Einrichtung: `server/deploy/stemmwerk-server.yml` (Cloud-Config für Hetzner). Klont die App, erzeugt Geheimschlüssel, startet alles mit HTTPS, legt Franks Konto an.
- Jede Nacht: Kopie der Datenbank auf dem Server (14 Tage), danach automatische Aktualisierung auf den neuesten Stand von `main` (Änderungen von Claude kommen also von selbst auf den Server).
- Umzug der alten Daten: In der alten BauPilot-App „Alle Daten exportieren (ZIP)“, in STEMMWERK auf dem Server „Sicherung wiederherstellen“. Nachträge, Adressbuch und Einstellungen sind dabei.
- Übersetzung ohne KI-Schlüssel (Google, wie im Probelauf), Wetter, Teilen-Ziel für Android.
- **Ablage (15.12.2026):** Jedes PDF/Excel, das in der App gespeichert, geteilt (WhatsApp) oder per E-Mail gesendet wird, liegt automatisch in der Rubrik „🗂 Ablage“ (Sammlung `ablage`, Datei im Dateispeicher). Suchen, nach Rubrik/Baustelle filtern, öffnen, erneut senden, speichern, löschen. Ist in der ZIP-Sicherung enthalten. Test: `server/test/ui/ablage-e2e.mjs`.
- **WhatsApp am Windows-Rechner (15.12.2026):** Am Rechner öffnet jeder Teilen-/WhatsApp-Knopf ein eigenes Fenster: Empfänger aus gespeicherten Nummern (`config/whatsapp`, auf allen Geräten), Text vorausgefüllt, Bild der Druckvorschau in der Zwischenablage (Strg+V), PDF in „Downloads“; öffnet WhatsApp für Windows (`whatsapp://`) oder WhatsApp Web im richtigen Chat. Handy/Tablet behalten das normale Teilen-Menü.
- Getestet mit echtem Docker-Aufbau und Browser: Wiederherstellen, iPhone ↔ Rechner, Kollege sieht nichts von Frank, Kollege kann keine Zugänge anlegen.

## Ablauf (neu: ohne eigene Domain und ohne Postfach)
Was nur Frank tun kann (eigenes Konto, Zahlung, Vertrag):
1. Bei hetzner.com → Cloud ein Konto anlegen und Zahlungsdaten hinterlegen.
2. In der Hetzner Cloud Console ein Projekt „STEMMWERK“ anlegen → Sicherheit → **API-Tokens** → Token mit „Lesen & Schreiben“ erzeugen und in das sichere Eingabefeld eintragen, das Claude anzeigt (nicht in den Chat).
3. Den **AV-Vertrag** bei Hetzner online abschließen.

Was Claude dann macht:
- `python3 tools/hetzner-server.py anlegen cx22 nbg1` → Server in Nürnberg, Ubuntu 24.04, Backups an, Cloud-Config aus `server/deploy/stemmwerk-server.yml` mit zufälligem Einricht-Schlüssel.
- Adresse ohne Domain: `https://<IP-mit-Bindestrichen>.sslip.io` (HTTPS-Zertifikat automatisch). Eine eigene Domain kann später ergänzt werden (DOMAIN in `.env`, A-Eintrag setzen).
- Frank bekommt den **ersten Anmelde-Link** (einmal nutzbar, 14 Tage). Weitere Geräte: in der App „📱 Weiteres Gerät“ → QR-Code. Kollegen: „👥 Zugänge verwalten“ → Link per WhatsApp.
- Anmeldung bleibt bestehen, solange das Gerät die App mindestens einmal im Jahr öffnet (Sitzung verlängert sich bei Nutzung selbst).

Kosten ca. 5–6 € im Monat (Server + Backups). Ohne Postfach werden keine E-Mails verschickt; Mailversand aus der App (Protokolle usw.) braucht später ein Postfach (SMTP in `.env`).

## Technik (für Claude)
- Server-Ordner auf dem Server: `/opt/bau`, Einstellungen `/opt/bau/server/deploy/.env`, Protokoll `/var/log/stemmwerk.log`.
- Update von Hand: `stemmwerk-update --immer`. Datenbank-Kopien im Docker-Volume unter `/data/sicherung-*.db`.
- Zugang für Claude ist nicht nötig: Änderungen gehen über `main` und werden nachts eingespielt.
