import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
process.env.DB_FILE = ':memory:'; process.env.STRIPE_MOCK = '1'; process.env.BASE_URL = 'http://t'; process.env.KI_MOCK = '1';
const { handler } = await import('../src/server.js');
const { db } = await import('../src/db.js');
const { kontoAnlegen } = await import('../src/konto-anlegen.js');
const srv = http.createServer(handler); await new Promise(r => srv.listen(0, r));
const port = srv.address().port;
async function call(m, p, body, cookie) {
  const r = await fetch(`http://127.0.0.1:${port}${p}`, { method: m, redirect: 'manual', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch {}
  return { s: r.status, j, h: r.headers };
}
// Anmeldung wie auf einem Gerät: Link per E-Mail anfordern und öffnen
async function anmelden(email) {
  const vor = db.prepare('SELECT COALESCE(MAX(id),0) m FROM postausgang').get().m;
  await call('POST', '/api/login', { email });
  const m = db.prepare('SELECT * FROM postausgang WHERE id>? AND an=? ORDER BY id DESC').get(vor, email);
  assert.ok(m, 'Login-Mail an ' + email);
  const v = await call('GET', '/api/login/verify?t=' + /verify\?t=([\w-]+)/.exec(m.text)[1]);
  assert.equal(v.s, 303); return v.h.get('set-cookie').split(';')[0];
}

test('Internes Konto ohne Shop: aktiv, Firmendaten gesetzt, doppelte E-Mail abgelehnt', () => {
  const r = kontoAnlegen({ firma: 'AWR Abbruch GmbH', name: 'Frank Dieterle', email: 'Frank@Firma.de', strasse: 'Am Guten Mann 1', plz: '56218', ort: 'Mülheim-Kärlich', belegvorlage: 'awr' });
  const k = db.prepare('SELECT * FROM konto WHERE id=?').get(r.konto);
  assert.equal(k.status, 'aktiv');
  assert.equal(JSON.parse(k.firmendaten).name, 'AWR Abbruch GmbH');
  assert.equal(JSON.parse(k.firmendaten).belegvorlage, 'awr');
  assert.throws(() => kontoAnlegen({ firma: 'X GmbH', name: 'Y Z', email: 'frank@firma.de' }), /schon/);
  kontoAnlegen({ firma: 'Fremdfirma GmbH', name: 'Max Fremd', email: 'max@fremd.de' });
});

test('Gleicher Nutzer auf iPhone und Windows-Rechner: Daten und Bilder abgeglichen, fremde Firma sieht nichts', async () => {
  const iphone = await anmelden('frank@firma.de'), rechner = await anmelden('frank@firma.de'), fremd = await anmelden('max@fremd.de');
  assert.equal((await call('GET', '/api/me', null, iphone)).j.name, 'Frank Dieterle');
  assert.equal((await call('GET', '/api/firma', null, rechner)).j.name, 'AWR Abbruch GmbH');
  // Foto auf dem iPhone hochladen und als Baustellenbild ablegen
  const up = await fetch(`http://127.0.0.1:${port}/api/asset`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', Origin: 'http://t', Cookie: iphone }, body: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });
  assert.equal(up.status, 200); const bild = await up.json();
  const pfad = 'projekte/p1/dokumente/bb1';
  assert.equal((await call('PUT', '/api/doc', { pfad, wert: { kat: 'Baustellenbilder', titel: 'Riss Achse 3', dateien: [{ id: bild.id, typ: 'img' }] } }, iphone)).s, 200);
  // am Rechner sichtbar
  const amRechner = await call('GET', '/api/doc?pfad=' + encodeURIComponent(pfad), null, rechner);
  assert.equal(amRechner.j.data.titel, 'Riss Achse 3');
  const liste = await call('GET', '/api/doc/liste?koll=' + encodeURIComponent('projekte/p1/dokumente'), null, rechner);
  assert.equal(liste.j.docs.length, 1);
  const datei = await fetch(`http://127.0.0.1:${port}/_blob/${bild.id}`, { headers: { Cookie: rechner } });
  assert.equal(datei.status, 200);
  // fremde Firma: weder Dokument noch Bild
  assert.equal((await call('GET', '/api/doc?pfad=' + encodeURIComponent(pfad), null, fremd)).j.vorhanden, false);
  assert.notEqual((await fetch(`http://127.0.0.1:${port}/_blob/${bild.id}`, { headers: { Cookie: fremd } })).status, 200);
  // ohne Anmeldung: nichts
  assert.equal((await call('GET', '/api/doc?pfad=' + encodeURIComponent(pfad))).s, 401);
  srv.close();
});
