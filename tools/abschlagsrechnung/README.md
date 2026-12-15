# Abschlagsrechnung (AR) – so wird sie aufgestellt

**Grundregel (Vorgabe Frank Dieterle, 15.12.2026):**
Jede neue AR wird **genau im Format der letzten AR** aufgestellt – keine eigenen Layouts, keine neuen Tabellen.
Die Excel der letzten AR („Leistungsstandfestst ARnn – Gesamt …“, Blatt „Rechnungskonzept“) wird kopiert,
und es werden nur Werte geändert und Zeilen ergänzt.

## Aufbau (wie AR03 von Peter Mues)
- **A Pauschale Hauptauftrag:** je AR eine Zeile „n. Abschlagsrechnung Erbrachte Leistungen <Zeitraum>“,
  Betrag = Pauschale gesamt laut Pauschale-Excel − Summe der Vorgänger. Prozentzahlen stehen in der
  separaten Pauschale-Excel („Leistungsstandfestst ARnn – Pauschale“), die Frank pflegt.
- **B Einheitspreise:** 02.8 Elektro Gutjahr; 09 Stundenlöhne je LV-Position (09.2 Polier, 09.3 Baufacharbeiter,
  09.4 Baufachwerker, 09.5 Bauleiter, 09.6 Kleingeräte, 09.7 Hubsteiger, 09.8 An/Abfahrt, 09.8 Radlader,
  09.9 Mobilbagger, 09.10 Sonstiges). Unter jeder Position stehen **alle** Tagelohnnachweise als Zeile
  („Tagelohnnachweis Nr 10 vom 04.12.2026 … 2 x 5,00 h Baufachw.“), die Menge ist eine Formel (=1+2*5+…),
  daneben E.P. und G.P.
- **C Nachträge:** je Nachtrag Kopf, Positionen mit Aufmaß-Zeile, Menge, Einheit, E.P., G.P., Summe.
- Schluss: Gesamt A+B+C, „Summe AR n−1“ (gestellter Betrag), „Zuwachs AR n“.
- **Anlagen** (weitere Blätter im selben Vordruck): Aufmaß mit Preisen, Stundenlohn je Tagelohnnachweis mit E.P./G.P.

## Zuordnung Rapport → LV-Position / Preise (Uhland-Quartier, KST 26044)
| Rapport | Position | E.P. |
|---|---|---|
| Polier | 09.2 Werkpolier | 64,50 €/h |
| Baufacharbeiter | 09.3 | 58,50 €/h |
| Helfer | 09.4 Baufachwerker | 44,50 €/h |
| Bauleiter | 09.5 Baustellenleiter | 94,50 €/h |
| Fuchsschwanz, Betonrüttler, Kleingerät | 09.6 Kleingeräte | 10,50 €/h |
| Hubsteiger/Scherenbühne | 09.7 | 25,50 €/h |
| An-/Abfahrt Hubsteiger | 09.8 | 225,00 €/Stk |
| Radlader | 09.8 | 93,60 €/h |
| Mobilbagger mit Bedienung | 09.9 | 119,50 €/h |
| Material, Entsorgung, Einkauf | 09.10 Sonstiges | nach Beleg |
| NA 01-1/-2/-3 | Nachtrag 01 | 120,00 / 20,00 / 110,00 € |
| NA 03-1 Aushub | Nachtrag 03 | 79,72 €/m³ |
| NA 03-2 Mineralbeton KFT | Nachtrag 03 | 46,63 €/t |

## Nächste AR erstellen
1. `daten.json` nach Vorlage `uhland_ar04.json` anlegen: neue Tagelohnnachweise je Position,
   neue Nachträge, Pauschale gesamt aus Franks Pauschale-Excel, Summe der letzten AR.
2. `python3 naechste_ar.py "<letzte AR Gesamt>.xlsx" daten.json "<neue AR Gesamt>.xlsx"`
3. Mit LibreOffice als PDF prüfen, Pauschale-Excel nur im Datum anpassen, beide Dateien an Frank.

## Stand AR04 (15.12.2026)
Gesamt 3.073.565,20 € netto, Summe AR 3 2.129.045,32 €, Zuwachs 944.519,88 €.
Offen: Preis Beton 16 m³ (Rapport 14). Hitzler hat AR3 auf 2.124.390,83 € gekürzt.
