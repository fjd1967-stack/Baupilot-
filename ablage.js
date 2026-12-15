/* Ablage: Jede PDF- oder Excel-Datei, die in STEMMWERK erstellt und gespeichert, geteilt (WhatsApp) oder per E-Mail
   verschickt wird, bekommt automatisch eine Kopie in der App (Sammlung „ablage“, Datei im Dateispeicher).
   So lassen sich alle geschriebenen Aufgaben, Bautagebücher, Protokolle, Bestellungen usw. später wieder holen,
   öffnen, erneut senden oder speichern. Läuft auf dem Server und im Probelauf ohne Server (Speicher im Gerät).
   Muss nach claude-shim.js und vor dem Start der App geladen werden. */
(function () {
  'use strict';
  if (!window.claude || !window.claude.use) return;
  var use = window.claude.use;
  var ARCH = /\.(pdf|xlsx)$/i;
  var TYP = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
  var typVon = function (name, blob) { var e = (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1]; return (blob && blob.type) || TYP[(e || '').toLowerCase()] || 'application/octet-stream'; };
  var RUBRIK = { tag: 'Bautagebuch', verlauf: 'Bautagebuch', todo: 'Aufgaben', ae: 'Arbeitseinteilung', order: 'Bestellungen', info: 'Information', bl: 'To-do-Liste', doku: 'Dokumente', schrift: 'Schriftverkehr', anfr: 'Anfragen', belege: 'Belegesammlung', baustelle: 'Baustelle', bespr: 'Besprechungsprotokoll', intern: 'Protokoll intern', anw: 'Arbeitsanweisung' };
  var A = window.__ablage = { ruhe: 0, RUBRIK: RUBRIK };

  function kontext() { try { return (window.__ablageKontext && window.__ablageKontext()) || {}; } catch (e) { return {}; } }
  // Rubrik aus dem Dateinamen, falls die Ansicht nichts Genaueres weiß
  function rubrikAusName(n) {
    n = String(n || '').toLowerCase();
    var L = [[/bautagebuch/, 'Bautagebuch'], [/besprechung/, 'Besprechungsprotokoll'], [/protokoll/, 'Protokoll intern'], [/aufgabe/, 'Aufgaben'], [/arbeitseinteilung/, 'Arbeitseinteilung'], [/bestell/, 'Bestellungen'], [/info/, 'Information'], [/tagelohn|rapport/, 'Rapporte (Tagelohn)'], [/aufma/, 'Aufmaß'], [/nachtrag/, 'Nachträge'], [/beleg|barauslag/, 'Belegesammlung'], [/anfrage|angebot/, 'Anfragen'], [/to-?do/, 'To-do-Liste']];
    for (var i = 0; i < L.length; i++) if (L[i][0].test(n)) return L[i][1];
    return '';
  }
  var zufall = function () { return Date.now().toString(36) + Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(5)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); };
  var letzte = {}; // Dateiname -> {doc, asset, t, wege, erstellt}
  var kette = Promise.resolve();

  /* Eine Datei ablegen. Gleicher Dateiname innerhalb von 10 Minuten = neue Fassung desselben Dokuments (ersetzt die Datei). */
  A.merke = function (blob, name, weg) {
    if (A.ruhe || !blob || !name || !ARCH.test(name)) return Promise.resolve(null);
    var k = kontext();
    kette = kette.then(function () {
      return Promise.all([use('db'), use('assets')]).then(function (r) {
        var db = r[0], as = r[1]; if (!db || !as) return null;
        var typ = typVon(name, blob), jetzt = Date.now(), alt = letzte[name];
        var datei = blob instanceof File ? blob : new File([blob], name, { type: typ });
        return as.upload(datei, { type: typ }).then(function (up) {
          var gleich = alt && jetzt - alt.t < 10 * 60e3;
          var id = gleich ? alt.doc : zufall();
          var wege = (gleich ? alt.wege : []).concat(weg ? [weg] : []).filter(function (x, i, a) { return a.indexOf(x) === i; });
          var erstellt = gleich ? alt.erstellt : new Date(jetzt).toISOString();
          var rub = k.rubrik || rubrikAusName(name);
          var d = { name: name, typ: typ, groesse: datei.size || 0, dateien: [{ id: up.id, name: name, typ: typ }], erstellt: erstellt, geaendert: new Date(jetzt).toISOString(),
            rubrik: rub, projId: k.projId || '', baustelle: k.baustelle || '', kostenstelle: k.kostenstelle || '', ersteller: (window.__ME && __ME.name) || '', wege: wege };
          return db.doc('ablage/' + id).set(d).then(function () {
            if (gleich && alt.asset && alt.asset !== up.id) as.delete(alt.asset).catch(function () {});
            letzte[name] = { doc: id, asset: up.id, t: jetzt, wege: wege, erstellt: erstellt };
            return id;
          });
        });
      });
    }).catch(function (e) { console.warn('Ablage: nicht gespeichert', name, e); return null; });
    return kette;
  };

  var b64Blob = function (b64, typ) { var s = atob(String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '')), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type: typ }); };

  // Dienste der Laufzeit umhüllen: Speichern (downloads) und E-Mail (mcp) legen automatisch ab.
  var huelle = {};
  window.claude.use = function (n) {
    return use(n).then(function (s) {
      if (!s) return s;
      if (n === 'downloads') return huelle.dl || (huelle.dl = { roh: s, save: function (o) {
        return s.save(o).then(function (r) { if (o && o.data) A.merke(o.data, o.filename, 'gespeichert'); return r; });
      } });
      if (n === 'mcp') return huelle.mcp || (huelle.mcp = Object.assign({}, s, { callTool: function (server, tool, args) {
        var p = s.callTool.apply(s, arguments);
        if (/gmail/i.test(server) && tool === 'send_message' && args && args.attachments && args.attachments.length) {
          p.then(function () {
            var an = [].concat(args.to || []).join(', ');
            args.attachments.forEach(function (a) { try { var t = a.mimeType || typVon(a.filename); A.merke(b64Blob(a.content, t), a.filename, 'E-Mail' + (an ? ' an ' + an : '')); } catch (e) {} });
          }).catch(function () {});
        }
        return p;
      } }));
      return s;
    });
  };
  A.rohDownloads = function () { return use('downloads'); };

  // Teilen (WhatsApp, Mail-App …): geteilte PDF-/Excel-Dateien ablegen, sobald das Teilen geklappt hat.
  A.teilenUmhuellen = function () {
    if (!navigator.share || navigator.share.__ablage) return;
    var orig = navigator.share.bind(navigator);
    var neu = function (data) {
      return orig(data).then(function (r) {
        try { (data && data.files || []).forEach(function (f) { A.merke(f, f.name, 'geteilt'); }); } catch (e) {}
        return r;
      });
    };
    neu.__ablage = true;
    try { navigator.share = neu; } catch (e) {}
  };
  A.teilenUmhuellen();

  // ---------- Ansicht „Ablage“ ----------
  var docs = new Map(), ab = null, geladen = false, f = { q: '', rub: '', bs: '' }, frage = '', bereit = {};
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var groesse = function (b) { return b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; };
  var zeit = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ', ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); };
  var MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var toast = function (t, ms) { var s = document.getElementById('status'); if (!s) return; s.textContent = t; s.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { s.classList.remove('on'); }, ms || 2500); };
  var darfLoeschen = function (d) { return window.__ME && (__ME.rolle === 'chef' || (d.ersteller && d.ersteller === __ME.name)); };

  function hoeren() {
    if (ab) return;
    use('db').then(function (db) {
      if (!db) return;
      ab = db.collection('ablage').onSnapshot(function (s) {
        var m = new Map(); s.docs.forEach(function (d) { m.set(d.id, d.data()); }); docs = m; geladen = true;
        if (A.offen && !document.querySelector('#main :focus')) A.render();
        else if (A.offen) A.liste();
      }, function (e) { console.warn(e); });
    });
  }
  // Datei holen: vom Server bzw. aus dem Speicher dieses Geräts
  function hole(d) {
    var x = (d.dateien || [])[0]; if (!x) return Promise.reject(new Error('Datei fehlt'));
    if (bereit[x.id]) return Promise.resolve(bereit[x.id]);
    return fetch('_blob/' + x.id, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('Datei nicht gefunden (' + r.status + ')'); return r.blob(); })
      .catch(function (e) { // Probelauf ohne Server, Service Worker noch nicht aktiv: direkt aus IndexedDB
        if (!window.__LOKAL) throw e;
        return new Promise(function (ok, no) { var q = indexedDB.open('bp-lokal', 1); q.onsuccess = function () { var g = q.result.transaction('assets').objectStore('assets').get(x.id); g.onsuccess = function () { g.result ? ok(g.result.blob) : no(e); }; g.onerror = function () { no(e); }; }; q.onerror = function () { no(e); }; });
      })
      .then(function (b) { var file = new File([b], d.name || x.name || 'Dokument.pdf', { type: d.typ || b.type }); bereit[x.id] = file; return file; });
  }

  function gefiltert() {
    var q = f.q.trim().toLowerCase();
    return Array.from(docs.entries()).map(function (e) { return Object.assign({ id: e[0] }, e[1]); })
      .filter(function (d) { return (!f.rub || d.rubrik === f.rub) && (!f.bs || (d.baustelle || '') === f.bs) && (!q || [d.name, d.rubrik, d.baustelle, d.kostenstelle, d.ersteller, (d.wege || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return String(b.geaendert || b.erstellt || '').localeCompare(String(a.geaendert || a.erstellt || '')); });
  }
  A.liste = function () {
    var el = document.getElementById('abListe'); if (!el) return;
    var l = gefiltert(), monat = '', h = '';
    if (!geladen) h = '<div class="sec"><p class="hint" style="margin:0">Wird geladen …</p></div>';
    else if (!l.length) h = '<div class="sec"><p style="margin:0">' + (docs.size ? 'Nichts gefunden. Suche oder Filter ändern.' : 'Noch keine Dokumente abgelegt. Sobald ein PDF gespeichert, per WhatsApp geteilt oder per E-Mail gesendet wird, erscheint es hier.') + '</p></div>';
    l.forEach(function (d) {
      var dt = new Date(d.geaendert || d.erstellt), m = isNaN(dt) ? '' : MON[dt.getMonth()] + ' ' + dt.getFullYear();
      if (m !== monat) { monat = m; h += '<div class="sec" style="background:var(--band);padding:6px 16px"><b>' + esc(m) + '</b></div>'; }
      var info = [d.rubrik, d.baustelle, d.kostenstelle].filter(Boolean).join(' · ');
      var weg = (d.wege || []).join(', ');
      h += '<div class="sec" style="padding:10px 16px"><div style="overflow-wrap:anywhere"><b>' + esc(d.name) + '</b></div>' +
        '<div class="hint" style="margin:2px 0 8px">' + esc(zeit(d.geaendert || d.erstellt)) + (info ? ' · ' + esc(info) : '') + ' · ' + groesse(d.groesse || 0) + (weg ? '<br>' + esc(weg) : '') + (d.ersteller ? ' · von ' + esc(d.ersteller) : '') + '</div>' +
        '<div class="prow" style="margin:0;flex-wrap:wrap;gap:6px">' +
        '<button class="btn small primary" type="button" data-abopen="' + esc(d.id) + '">Öffnen</button>' +
        '<button class="btn small" type="button" data-abshare="' + esc(d.id) + '" style="background:#25D366;color:#073b1a;border-color:#25D366;font-weight:700">WhatsApp / Teilen</button>' +
        '<button class="btn small" type="button" data-absave="' + esc(d.id) + '">Speichern</button>' +
        (darfLoeschen(d) ? (frage === d.id ? '<button class="btn small danger" type="button" data-abdelja="' + esc(d.id) + '">Ja, endgültig löschen</button><button class="btn small" type="button" data-abdelnein="1">Abbrechen</button>' : '<button class="btn small" type="button" data-abdel="' + esc(d.id) + '">Löschen …</button>') : '') +
        '</div></div>';
    });
    el.innerHTML = h;
  };
  A.render = function () {
    A.offen = true; hoeren();
    var m = document.getElementById('main'); if (!m) return;
    var alle = Array.from(docs.values());
    var rubs = alle.map(function (d) { return d.rubrik; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort();
    var bss = alle.map(function (d) { return d.baustelle; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort();
    var opt = function (l, v, leer) { return '<option value="">' + leer + '</option>' + l.map(function (x) { return '<option value="' + esc(x) + '"' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); };
    m.innerHTML = '<div class="sheet"><div class="sec"><h2>Ablage – alle erstellten Dokumente</h2>' +
      '<p class="hint" style="margin:0 0 10px">Jedes PDF (Aufgaben, Bautagebuch, Protokolle, Information, Arbeitseinteilung, Bestellungen, Aufmaß, Rapporte, Nachträge …), das gespeichert, per WhatsApp geteilt oder per E-Mail gesendet wird, liegt hier automatisch' + (window.__LOKAL ? ' im Speicher dieses Geräts' : ' auf dem Server und ist auf allen Geräten abrufbar') + '. Die Einträge selbst bleiben zusätzlich in ihrer Rubrik gespeichert.</p>' +
      '<input type="search" id="abQ" placeholder="Suchen: Name, Baustelle, Empfänger …" value="' + esc(f.q) + '">' +
      '<div class="grid2" style="margin-top:8px"><div><label for="abRub">Rubrik</label><select id="abRub">' + opt(rubs, f.rub, 'Alle Rubriken') + '</select></div>' +
      '<div><label for="abBs">Baustelle</label><select id="abBs">' + opt(bss, f.bs, 'Alle Baustellen') + '</select></div></div>' +
      '<p class="hint" style="margin:8px 0 0">' + docs.size + ' Dokument' + (docs.size === 1 ? '' : 'e') + ' abgelegt.</p></div><div id="abListe"></div></div>';
    A.liste();
  };
  A.leave = function () { A.offen = false; frage = ''; };

  document.addEventListener('input', function (ev) { if (ev.target.id === 'abQ') { f.q = ev.target.value; A.liste(); } });
  document.addEventListener('change', function (ev) { if (ev.target.id === 'abRub') { f.rub = ev.target.value; A.liste(); } if (ev.target.id === 'abBs') { f.bs = ev.target.value; A.liste(); } });
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('button'); if (!t || !A.offen) return;
    var ds = t.dataset, id = ds.abopen || ds.abshare || ds.absave || ds.abdel || ds.abdelja, d = id && docs.get(id);
    if (ds.abdelnein) { frage = ''; A.liste(); return; }
    if (!d) return;
    if (ds.abopen) {
      var w = window.open('', '_blank');
      hole(d).then(function (file) { var u = URL.createObjectURL(file); if (w) w.location.href = u; else location.href = u; setTimeout(function () { URL.revokeObjectURL(u); }, 120000); })
        .catch(function (e) { if (w) w.close(); toast('Öffnen fehlgeschlagen: ' + (e.message || e), 4000); });
      return;
    }
    if (ds.absave) {
      A.ruhe++;
      Promise.all([hole(d), A.rohDownloads()]).then(function (r) { return r[1].save({ filename: d.name, data: r[0] }); }).then(function () { toast('✓ Gespeichert'); })
        .catch(function (e) { if (e && e.code === 'declined') return; toast('Speichern fehlgeschlagen', 3000); }).then(function () { A.ruhe--; });
      return;
    }
    if (ds.abshare) {
      var x = (d.dateien || [])[0], schon = x && bereit[x.id];
      var teilen = function (file) {
        if (!navigator.share) throw new Error('nofiles');
        A.ruhe++;
        return navigator.share({ files: [file], title: d.name.replace(/\.[a-z]+$/i, '') }).then(function () { toast('✓ Geteilt'); }, function (e) { if (e && e.name === 'AbortError') return; throw e; }).finally(function () { A.ruhe--; });
      };
      var nochmal = function (e) {
        if (e && e.name === 'NotAllowedError') { t.textContent = 'Jetzt teilen'; toast('Datei geladen – bitte noch einmal tippen', 3500); return; }
        toast('Teilen geht hier nicht – bitte „Speichern“ und die Datei selbst anhängen', 5000);
      };
      if (schon) { try { teilen(schon).catch(nochmal); } catch (e) { nochmal(e); } return; }
      t.textContent = 'Lädt …';
      hole(d).then(function (file) { t.textContent = 'WhatsApp / Teilen'; return teilen(file); }).catch(nochmal);
      return;
    }
    if (ds.abdel) { frage = id; A.liste(); return; }
    if (ds.abdelja) {
      frage = '';
      Promise.all([use('db'), use('assets')]).then(function (r) {
        return r[0].doc('ablage/' + id).delete().then(function () { (d.dateien || []).forEach(function (x) { if (r[1]) r[1].delete(x.id).catch(function () {}); }); });
      }).then(function () { docs.delete(id); A.liste(); toast('Gelöscht'); }).catch(function () { toast('Löschen fehlgeschlagen', 3000); });
    }
  });
})();
