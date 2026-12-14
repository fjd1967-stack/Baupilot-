import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
process.env.DB_FILE = ':memory:'; process.env.STRIPE_MOCK = '1'; process.env.BASE_URL = 'http://t'; process.env.KI_MOCK = '1'; process.env.BETREIBER_EMAIL = 'frank@firma.de'; process.env.EINRICHT_TOKEN = 'einricht-test-0123456789';
const { handler, einrichtTokenSetzen } = await import('../src/server.js');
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


test('Betreiber legt getrennten Zugang für Kollegen an: eigene Daten, keine gegenseitige Sicht', async () => {
  kontoAnlegen({ firma: 'AWR Abbruch GmbH', name: 'Frank Dieterle', email: 'frank@firma.de' });
  // Erster Start ohne E-Mail: Einricht-Schlüssel meldet Frank einmal an
  assert.equal(einrichtTokenSetzen(), true); assert.equal(einrichtTokenSetzen(), false);
  const v = await call('GET', '/api/login/verify?t=einricht-test-0123456789'); assert.equal(v.s, 303); assert.equal(v.h.get('location'), '/bau.html');
  const frank = v.h.get('set-cookie').split(';')[0];
  assert.equal((await call('GET', '/api/login/verify?t=einricht-test-0123456789')).s, 400);
  assert.equal((await call('GET', '/api/me', null, frank)).j.betreiber, true);
  // Weiteres Gerät per QR-Link
  const g = await call('POST', '/api/geraet-link', {}, frank); assert.equal(g.s, 200);
  const v2 = await call('GET', '/api/login/verify?t=' + /t=([\w-]+)/.exec(g.j.link)[1]); assert.equal(v2.s, 303);
  const iphone = v2.h.get('set-cookie').split(';')[0];
  assert.equal((await call('GET', '/api/me', null, iphone)).j.name, 'Frank Dieterle');
  assert.equal((await call('POST', '/api/geraet-link', {})).s, 401);
  // Frank legt Daten an
  assert.equal((await call('PUT', '/api/doc', { pfad: 'projekte/p1', wert: { baustelle: 'Herrenberg' } }, frank)).s, 200);
  // Zugang für Kollegen
  const r = await call('POST', '/api/betreiber/konto', { name: 'Peter Mues', email: 'Peter@Firma.de', firma: 'AWR Abbruch GmbH' }, frank);
  assert.equal(r.s, 200); assert.equal(typeof r.j.mail, 'boolean'); assert.match(r.j.link, /verify\?t=/);
  const pv = await call('GET', '/api/login/verify?t=' + /t=([\w-]+)/.exec(r.j.link)[1]); assert.equal(pv.s, 303);
  assert.equal((await call('POST', '/api/betreiber/konto', { name: 'Peter Mues', email: 'peter@firma.de' }, frank)).s, 400);
  const liste = await call('GET', '/api/betreiber', null, frank);
  assert.deepEqual(liste.j.konten.map(k => k.kontakt).sort(), ['frank@firma.de', 'peter@firma.de']);
  const peter = await anmelden('peter@firma.de');
  assert.equal((await call('GET', '/api/me', null, peter)).j.betreiber, false);
  assert.equal((await call('GET', '/api/me', null, peter)).j.rolle, 'chef');
  // Peter sieht Franks Baustelle nicht und hat eigene Daten
  assert.equal((await call('GET', '/api/doc?pfad=projekte/p1', null, peter)).j.vorhanden, false);
  assert.equal((await call('PUT', '/api/doc', { pfad: 'projekte/p1', wert: { baustelle: 'Peters Test' } }, peter)).s, 200);
  assert.equal((await call('GET', '/api/doc?pfad=projekte/p1', null, frank)).j.data.baustelle, 'Herrenberg');
  // Peter darf keine Zugänge anlegen, ohne Anmeldung auch niemand
  assert.equal((await call('GET', '/api/betreiber', null, peter)).s, 403);
  assert.equal((await call('POST', '/api/betreiber/konto', { name: 'X Y', email: 'x@y.de' }, peter)).s, 403);
  assert.equal((await call('GET', '/api/betreiber')).s, 401);
  srv.close();
});
