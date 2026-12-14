# STEMMWERK auf eigenem Server – Einrichtung und Stand

Diese Datei ist das „Gedächtnis“ für den Server: was gebaut ist, was Frank tun muss, was danach passiert.

## Aktueller Stand (14.12.2026)
- **Sofort-Lösung ohne Server:** Die Claude-App „STEMMWERK“ (früher BauPilot, https://claude.ai/artifact/DnKQtsFhyThiPab2mngM5q) hat jetzt den kompletten STEMMWERK-Stand (`tools/artifact-quelle.html`). Daten liegen im Claude-Konto und sind auf iPhone und Windows-Rechner gleich. Neue Fassungen dort mit `publish_files` (index.html = tools/artifact-quelle.html) einspielen.
- Getrennte Zugänge für Kollegen gibt es erst mit dem eigenen Server (Hetzner).
- Alles programmiert, getestet und auf `main`. Server-Anlage per `tools/hetzner-server.py` vorbereitet.
- **Wartet auf:** gültigen Hetzner-API-Token (Projekt „STEMMWERK“, Lesen & Schreiben) im sicheren Eingabefeld für `api.hetzner.cloud`. Der bisher gespeicherte Wert wird von Hetzner abgelehnt (401).
- Danach: `python3 tools/hetzner-server.py anlegen cx22 nbg1` → `warten` → Frank den ersten Anmelde-Link geben → Umzug der Daten (ZIP aus alter App) begleiten.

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
