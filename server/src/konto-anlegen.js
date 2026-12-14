// Konto für den eigenen Betrieb anlegen – ohne Shop und ohne Stripe (z. B. AWR intern).
// Aufruf (auf dem Server, im Ordner server):
//   node src/konto-anlegen.js --firma "AWR Abbruch GmbH" --name "Frank Dieterle" --email frank@firma.de \
//        [--nutzer 10] [--strasse "Am Guten Mann 1"] [--plz 56218] [--ort "Mülheim-Kärlich"] \
//        [--tel "..."] [--fax "..."] [--mail info@firma.de] [--web www.firma.de] [--belegvorlage awr]
// Danach meldet sich die Person auf der Anmeldeseite mit ihrer E-Mail an (Link per E-Mail, kein Passwort)
// und legt unter „Team“ weitere Nutzer an. Jeder Nutzer sieht nur die Daten seines Kontos.
import { db } from './db.js';

const jetzt = () => Date.now();
const norm = s => String(s ?? '').trim().replace(/\s+/g, ' ');

export function kontoAnlegen(o) {
  const f = { firma: norm(o.firma), name: norm(o.name), email: norm(o.email).toLowerCase(), nutzer: Math.floor(+(o.nutzer || 10)) };
  if (f.firma.length < 2) throw new Error('--firma fehlt');
  if (f.name.length < 2) throw new Error('--name fehlt');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) throw new Error('--email fehlt oder ist ungültig');
  if (!(f.nutzer >= 1 && f.nutzer <= 500)) throw new Error('--nutzer muss zwischen 1 und 500 liegen');
  if (db.prepare("SELECT 1 FROM nutzer WHERE kontakt=?").get(f.email)) throw new Error('Diese E-Mail hat schon einen Zugang');
  const fd = { name: f.firma };
  for (const k of ['strasse', 'plz', 'ort', 'tel', 'fax', 'mail', 'web', 'belegvorlage']) if (norm(o[k])) fd[k] = norm(o[k]);
  const kid = db.prepare("INSERT INTO konto(status,firma,strasse,plz,ort,nutzer,ki_gebucht,erstellt) VALUES('aktiv',?,?,?,?,?,0,?)")
    .run(f.firma, fd.strasse || '', fd.plz || '', fd.ort || '', f.nutzer, jetzt()).lastInsertRowid;
  db.prepare('UPDATE konto SET firmendaten=? WHERE id=?').run(JSON.stringify(fd), kid);
  const nid = db.prepare("INSERT INTO nutzer(konto,name,kontakt,rolle,variante,ki,erstellt) VALUES(?,?,?,'chef','bauleiter',0,?)").run(kid, f.name, f.email, jetzt()).lastInsertRowid;
  return { konto: Number(kid), nutzer: Number(nid) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : '1';
  try { const r = kontoAnlegen(o); console.log(`Konto ${r.konto} angelegt (aktiv, ohne Abo). Zugang für ${o.email}: auf der Anmeldeseite E-Mail eingeben.`); }
  catch (e) { console.error('Fehler: ' + e.message); process.exit(1); }
}
