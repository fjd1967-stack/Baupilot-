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
- Getestet mit echtem Docker-Aufbau und Browser: Wiederherstellen, iPhone ↔ Rechner, Kollege sieht nichts von Frank, Kollege kann keine Zugänge anlegen.

## Was nur Frank tun kann (Konten, Zahlung, Verträge)
1. **Domain** kaufen (ca. 1 €/Monat), z. B. bei IONOS oder Strato. Name z. B. `stemmwerk-awr.de`.
2. **Postfach** für die Anmelde-Links: beim Domain-Anbieter ein E-Mail-Postfach anlegen, z. B. `noreply@stemmwerk-awr.de`, und Passwort notieren. (SMTP mit SSL, Port 465.)
3. **Hetzner-Konto** anlegen (hetzner.com → Cloud), Zahlungsdaten hinterlegen.
4. **Server anlegen** in der Hetzner Cloud Console:
   - Standort: Nürnberg oder Falkenstein (Deutschland)
   - Image: **Ubuntu 24.04**
   - Typ: kleinster „Shared vCPU“ (z. B. CX22, ca. 4–5 €/Monat)
   - **Backups** einschalten (+20 %, ca. 1 €/Monat)
   - Unter „Cloud config“ den Inhalt von `server/deploy/stemmwerk-server.yml` einfügen und oben **DEINE ANGABEN** ausfüllen (Domain, eigene E-Mail, Postfach-Daten).
   - Erstellen. Die angezeigte **IPv4-Adresse** notieren.
5. **Domain auf den Server zeigen lassen**: beim Domain-Anbieter in den DNS-Einstellungen einen **A-Eintrag** für die Domain (und `www`) auf die IPv4-Adresse setzen.
6. **Auftragsverarbeitungsvertrag** bei Hetzner abschließen (Cloud Console → Konto → AV-Vertrag, online, ein paar Klicks).
7. Nach ca. 15 Minuten: `https://DOMAIN/login.html` öffnen, eigene E-Mail eingeben, Link öffnen. Fertig.

Kosten insgesamt ca. **6–7 € im Monat** (Server ca. 4–5 €, Backups ca. 1 €, Domain ca. 1 €).

## Danach
- Auf iPhone und Rechner jeweils `https://DOMAIN/login.html` → Link aus der E-Mail öffnen. Auf dem iPhone in Safari: Teilen → „Zum Home-Bildschirm“.
- Alte Daten einmal einlesen (nur an **einem** Gerät): ⚙ Baustelle → „Sicherung wiederherstellen“.
- Kollegen: oben „👥 Zugänge verwalten“ → Name + E-Mail → „Zugang anlegen“.

## Technik (für Claude)
- Server-Ordner auf dem Server: `/opt/bau`, Einstellungen `/opt/bau/server/deploy/.env`, Protokoll `/var/log/stemmwerk.log`.
- Update von Hand: `stemmwerk-update --immer`. Datenbank-Kopien im Docker-Volume unter `/data/sicherung-*.db`.
- Zugang für Claude ist nicht nötig: Änderungen gehen über `main` und werden nachts eingespielt.
