/* Automatisches Wetter fürs Bautagebuch in der Web-App: holt die Werte des Deutschen Wetterdienstes (über Bright Sky)
   selbst im Browser und legt sie unter projekte/<id>/wetter/<Datum> ab. Die App übernimmt sie von dort in die Tage;
   von Hand geänderte Werte bleiben erhalten. Die Koordinaten zum Ort kommen von OpenStreetMap (Nominatim). */
(function () {
  'use strict';
  var me = window.__ME;
  if (!me || !me.name || (me.funktionen || []).indexOf('bautagebuch') < 0 || !window.claude) return;
  var PAUSE = 30 * 60 * 1000, zuletzt = {}, kette = Promise.resolve(), db = null;

  function zwei(n) { return (n < 10 ? '0' : '') + n; }
  function tag(versatz) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + versatz); return d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate()); }
  function json(url) { return fetch(url, { referrerPolicy: 'strict-origin', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }

  function koordinaten(ort) {
    var key = 'bp_geo:' + ort.toLowerCase(), c = null;
    try { c = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
    if (c) return Promise.resolve(c);
    var m = /^(\d{5})\s*(.*)$/.exec(ort), basis = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=de&';
    var url = basis + (m ? 'postalcode=' + m[1] : 'q=' + encodeURIComponent(ort));
    return json(url).then(function (a) {
      if (!a || !a.length) return null;
      var k = { lat: Number(a[0].lat).toFixed(3), lon: Number(a[0].lon).toFixed(3) };
      try { localStorage.setItem(key, JSON.stringify(k)); } catch (e) {}
      return k;
    });
  }

  function halb(stunden, von, bis, tempStunde) {
    var f = stunden.filter(function (s) { return s.h >= von && s.h <= bis; });
    var wolken = f.map(function (s) { return s.w; }).filter(function (v) { return v != null; });
    var temps = f.filter(function (s) { return s.t != null && (tempStunde === null || s.h === tempStunde); }).map(function (s) { return s.t; });
    if (!wolken.length || !temps.length) return null;
    var mittel = wolken.reduce(function (a, b) { return a + b; }, 0) / wolken.length;
    var himmel = mittel < 30 ? ['sonnig'] : mittel <= 75 ? ['sonnig', 'bewoelkt'] : ['bewoelkt'];
    if (f.reduce(function (a, s) { return a + (s.r || 0); }, 0) >= 0.5) himmel.push('regen');
    return { himmel: himmel, temp: Math.round(Math.max.apply(null, temps)) };
  }

  function auswerten(liste, ort) {
    var tage = {};
    (liste || []).forEach(function (w) {
      var d = String(w.timestamp).slice(0, 10), h = Number(String(w.timestamp).slice(11, 13));
      (tage[d] = tage[d] || []).push({ h: h, t: w.temperature, r: w.precipitation, w: w.cloud_cover });
    });
    var aus = {};
    Object.keys(tage).forEach(function (d) {
      if (d > tag(0) || new Date(d + 'T12:00:00').getDay() === 0) return;
      var vm = halb(tage[d], 7, 11, 7), nm = halb(tage[d], 12, 17, null);
      if (!vm || !nm) return;
      aus[d] = { vorm: vm.himmel, nachm: nm.himmel, tVorm: vm.temp, tNachm: nm.temp, ort: ort, quelle: 'DWD (Bright Sky)' };
    });
    return aus;
  }

  function gleich(a, b) { return !!a && ['vorm', 'nachm', 'tVorm', 'tNachm', 'ort'].every(function (k) { return JSON.stringify(a[k]) === JSON.stringify(b[k]); }); }

  function baustelle(id, ort) {
    return koordinaten(ort).then(function (k) {
      if (!k) return;
      return json('https://api.brightsky.dev/weather?lat=' + k.lat + '&lon=' + k.lon + '&date=' + tag(-7) + '&last_date=' + tag(1) + '&tz=Europe/Berlin').then(function (r) {
        var neu = auswerten(r.weather, ort), koll = 'projekte/' + id + '/wetter';
        return db.collection(koll).get().then(function (q) {
          var alt = {}; q.docs.forEach(function (d) { alt[d.id] = d.data(); });
          return Object.keys(neu).reduce(function (p, d) { return gleich(alt[d], neu[d]) ? p : p.then(function () { return db.doc(koll + '/' + d).set(neu[d]); }); }, Promise.resolve());
        });
      });
    });
  }

  function laufen(projekte) {
    projekte.forEach(function (p) {
      var ort = String((p.data() || {}).plzOrt || '').trim(), key = p.id + '|' + ort;
      if (!ort || Date.now() - (zuletzt[key] || 0) < PAUSE) return;
      zuletzt[key] = Date.now();
      // nacheinander und mit Abstand (Nutzungsregel des Kartendienstes: höchstens 1 Abfrage je Sekunde)
      kette = kette.then(function () { return baustelle(p.id, ort); })
        .catch(function () { delete zuletzt[key]; })
        .then(function () { return new Promise(function (ok) { setTimeout(ok, 1100); }); });
    });
  }

  window.claude.use('db').then(function (d) {
    if (!d) return;
    db = d;
    db.collection('projekte').onSnapshot(function (q) { laufen(q.docs); }, function () {});
    var erneut = function () { if (!document.hidden) db.collection('projekte').get().then(function (q) { laufen(q.docs); }).catch(function () {}); };
    document.addEventListener('visibilitychange', erneut);
    window.addEventListener('online', erneut);
    setInterval(erneut, PAUSE);
  });
})();
