/* Sprachen der App (Spiegel von server/src/sprachen.js).
   Neue Sprache: hier eine Zeile eintragen (Kürzel nach ISO 639-1, z. B. hr für Kroatisch) und im Server dieselbe Zeile.
   Danach erscheint sie automatisch in der Sprachwahl und bei den Übersetzungs-Knöpfen der Dokumente.
   Wörter in woerter.js sind optional: Was dort fehlt, übersetzt die App automatisch und merkt es sich.
   nativ = Name in der Sprache selbst, de = Name auf Deutsch, sr = Sprachcode für die Spracheingabe */
window.SPRACHEN = {
  de: { nativ: 'Deutsch', de: 'Deutsch', sr: 'de-DE' },
  sq: { nativ: 'Shqip', de: 'Albanisch', sr: 'sq-AL' },
  ro: { nativ: 'Română', de: 'Rumänisch', sr: 'ro-RO' },
  tr: { nativ: 'Türkçe', de: 'Türkisch', sr: 'tr-TR' },
  pl: { nativ: 'Polski', de: 'Polnisch', sr: 'pl-PL' },
  en: { nativ: 'English', de: 'Englisch', sr: 'en-GB' },
  el: { nativ: 'Ελληνικά', de: 'Griechisch', sr: 'el-GR' },
  bg: { nativ: 'Български', de: 'Bulgarisch', sr: 'bg-BG' },
  es: { nativ: 'Español', de: 'Spanisch', sr: 'es-ES' }
};
