/* WhatsApp am Windows-Rechner (und anderen Rechnern ohne Handy-Teilen):
   Überall, wo die App „Per WhatsApp senden“ / „Teilen“ anbietet, entsteht am Rechner immer ein PDF
   (Seiten der Druckvorschau bzw. Bilder werden zu einem PDF zusammengefasst). Dann zwei Wege:
   1. PDF direkt über „Teilen“ von Windows an WhatsApp für Windows geben → dort Gruppe(n) wählen.
   2. PDF in „Downloads“ speichern und WhatsApp für Windows öffnen → Gruppe öffnen, PDF hineinziehen.
   Auf Handy/Tablet bleibt das normale Teilen-Menü. Geladen nach ablage.js. */
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  var mobil = (navigator.userAgentData && navigator.userAgentData.mobile) || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var W = window.__wa = { rechner: !mobil, windows: /Windows/i.test(ua) };
  if (mobil) return;

  var LS = 'stw_wa', conf; try { conf = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { conf = {}; }
  conf.kontakte = Array.isArray(conf.kontakte) ? conf.kontakte : []; conf.weg = conf.weg === 'web' ? 'web' : 'app';
  var sichern = function () { try { localStorage.setItem(LS, JSON.stringify(conf)); } catch (e) {} };
  var use = function (n) { return window.claude && window.claude.use ? window.claude.use(n) : Promise.resolve(null); };
  // Kontakte zusätzlich in der App speichern (alle Geräte), lokal als Zwischenspeicher
  var ladeKontakte = function () {
    use('db').then(function (db) { if (!db) return null; return db.doc('config/whatsapp').get(); }).then(function (d) {
      if (d && d.exists) { var x = d.data() || {}; if (Array.isArray(x.kontakte)) { conf.kontakte = x.kontakte; sichern(); } }
    }).catch(function () {});
  };
  var speichereKontakte = function () { sichern(); use('db').then(function (db) { if (db) return db.doc('config/whatsapp').set({ kontakte: conf.kontakte }); }).catch(function () {}); };
  setTimeout(ladeKontakte, 1500);

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // Nummer ins internationale Format ohne + (0171… → 49171…)
  var nummer = function (s) { var n = String(s || '').replace(/[^\d+]/g, ''); if (n.indexOf('+') === 0) n = n.slice(1); else if (n.indexOf('00') === 0) n = n.slice(2); else if (n.indexOf('0') === 0) n = '49' + n.slice(1); return n.replace(/\D/g, ''); };
  var istBild = function (f) { return /^image\//.test(f.type || '') || /\.(jpe?g|png|webp)$/i.test(f.name || ''); };

  var speichern = function (f) {
    return use('downloads').then(function (dl) {
      if (dl && dl.save) return dl.save({ filename: f.name, data: f });
      var u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 3000);
    });
  };
  var ablegen = function (files, weg) { try { if (window.__ablage) files.forEach(function (f) { window.__ablage.merke(f, f.name, weg); }); } catch (e) {} };
  // WhatsApp für Windows (Desktop-Programm) starten; Gruppe wählt man dort selbst
  var oeffne = function () { var a = document.createElement('a'); a.href = 'whatsapp://'; document.body.appendChild(a); a.click(); a.remove(); };

  var origShare = navigator.share ? navigator.share.bind(navigator) : null;
  var origCanShare = navigator.canShare ? navigator.canShare.bind(navigator) : null;
  var box = null, lauf = null;
  function zu(ergebnis) { if (box) { box.remove(); box = null; } if (lauf) { var l = lauf; lauf = null; ergebnis === true ? l.ok() : l.no(ergebnis || Object.assign(new Error('Abgebrochen'), { name: 'AbortError' })); } }
  // Bilder (z. B. Seiten der Druckvorschau, Fotos) zu einem PDF zusammenfassen: WhatsApp bekommt am Rechner immer ein PDF.
  function bilderAlsPdf(bilder, name) {
    if (!window.jspdf) return Promise.resolve(null);
    var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    return bilder.reduce(function (p, b, i) {
      return p.then(function () {
        return createImageBitmap(b).then(function (bm) {
          var c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0);
          var r = Math.min(210 / bm.width, 297 / bm.height), w = bm.width * r, h = bm.height * r;
          if (i) pdf.addPage(); pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', (210 - w) / 2, (297 - h) / 2, w, h);
        });
      });
    }, Promise.resolve()).then(function () { return new File([pdf.output('blob')], name, { type: 'application/pdf' }); });
  }
  var pdfName = function (data, bilder) {
    var t = String(data.title || (bilder[0] && bilder[0].name) || 'Dokument').replace(/(_Seite\d+)?\.(jpe?g|png|webp)$/i, '').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Dokument';
    return t + '.pdf';
  };
  var kannTeilen = function (files) { try { return !!(origShare && (!origCanShare || origCanShare({ files: files }))); } catch (e) { return false; } };

  W.senden = function (data) {
    data = data || {};
    var files = Array.prototype.slice.call(data.files || []);
    var bilder = files.filter(istBild), andere = files.filter(function (f) { return !istBild(f); });
    var text = String(data.text || data.url || '');
    zu(false);
    return new Promise(function (ok, no) {
      lauf = { ok: ok, no: no };
      box = document.createElement('div'); box.className = 'panel'; box.style.zIndex = 50;
      box.innerHTML = '<div class="box" role="dialog" aria-modal="true" style="max-width:640px;align-self:center"><h2>PDF per WhatsApp senden</h2><p class="hint" id="waHint">PDF wird erstellt …</p></div>';
      document.body.appendChild(box);
      var fertigPdf = bilder.length ? bilderAlsPdf(bilder, pdfName(data, bilder)).then(function (p) { return p ? [p].concat(andere) : files; }) : Promise.resolve(files);
      fertigPdf.then(function (liste) {
        if (!box) return;
        var pdfs = liste;
        var teilen = pdfs.length && kannTeilen(pdfs);
        box.querySelector('.box').innerHTML = '<h2>PDF per WhatsApp senden</h2>' +
          (pdfs.length ? '<div style="margin:6px 0 10px">' + pdfs.map(function (f, i) {
            return '<div class="prow" style="margin:6px 0;align-items:center;flex-wrap:wrap;gap:6px"><span style="flex:1;min-width:180px;overflow-wrap:anywhere">📄 <b>' + esc(f.name) + '</b> <small>(' + Math.max(1, Math.round(f.size / 1024)) + ' KB)</small></span>' +
              '<button class="btn small" type="button" data-wasave="' + i + '">⬇ Nur speichern</button></div>';
          }).join('') + '</div>' : '') +
          '<label for="waText">Nachricht dazu <small>(optional)</small></label><textarea id="waText" style="min-height:70px">' + esc(text) + '</textarea>' +
          '<div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">' +
          '<button class="btn primary" type="button" id="waGo" style="padding:14px;background:#25D366;color:#073b1a;border-color:#25D366;font-weight:700">PDF speichern und WhatsApp öffnen</button>' +
          '<span class="hint" style="margin:-4px 0 0">Dann in WhatsApp die <b>Gruppe</b> öffnen → <b>📎 (bzw. +) → Dokument</b> → im Ordner <b>„Downloads“</b> das PDF wählen → Senden. Oder das PDF aus der Download-Anzeige des Browsers (oben rechts) in den Chat ziehen.</span>' +
          '<div id="waZiehen" style="display:none;border:2px dashed #25D366;border-radius:10px;padding:10px;background:#f2fbf5"><b>Oder direkt ziehen:</b> WhatsApp daneben öffnen und diese Kachel mit der Maus in den Gruppen-Chat ziehen:' +
            pdfs.map(function (f, i) { return '<div draggable="true" data-wadrag="' + i + '" style="margin-top:8px;padding:10px;border:1px solid #9ad;border-radius:8px;background:#fff;cursor:grab">📄 ' + esc(f.name) + '</div>'; }).join('') + '</div>' +
          (teilen ? '<button class="btn" type="button" id="waTeilen" style="padding:12px">Über Windows „Teilen“ (nur wenn WhatsApp dort angezeigt wird)</button>' : '') +
          '<button class="btn" type="button" id="waZu">✕ Schließen</button></div>' +
          '<p class="hint" id="waHint" style="margin:10px 0 0"></p>';
        var el = box, $ = function (s) { return el.querySelector(s); };
        var hint = function (h) { var e = $('#waHint'); if (e) e.innerHTML = h; };
        var urls = pdfs.map(function (f) { try { return URL.createObjectURL(f); } catch (e) { return ''; } });
        if (/Chrome|Edg\//.test(navigator.userAgent) && urls.every(Boolean)) $('#waZiehen').style.display = 'block';
        el.addEventListener('dragstart', function (ev) {
          var d = ev.target.closest && ev.target.closest('[data-wadrag]'); if (!d) return;
          var f = pdfs[+d.dataset.wadrag]; ev.dataTransfer.effectAllowed = 'copy';
          ev.dataTransfer.setData('DownloadURL', (f.type || 'application/pdf') + ':' + f.name.replace(/:/g, '_') + ':' + urls[+d.dataset.wadrag]);
          ablegen([f], 'WhatsApp');
        });
        el.addEventListener('click', function (ev) {
          var t = ev.target.closest('button'); if (!t) { if (ev.target === box) zu(false); return; }
          if (t.dataset.wasave !== undefined) { var f = pdfs[+t.dataset.wasave]; speichern(f).then(function () { hint('✓ ' + esc(f.name) + ' gespeichert (Downloads).'); ablegen([f], 'gespeichert'); }).catch(function () {}); return; }
          if (t.id === 'waZu') return zu(false);
          if (t.id !== 'waTeilen' && t.id !== 'waGo') return;
          var nachricht = $('#waText').value.trim();
          if (t.id === 'waTeilen') {
            var d = { files: pdfs }; if (nachricht) d.text = nachricht;
            origShare(d).then(function () { ablegen(pdfs, 'WhatsApp'); zu(true); }, function (e) {
              if (e && e.name === 'AbortError') return;
              hint('Windows-Teilen hat nicht geklappt (' + esc(e && e.message || e) + '). Bitte den 2. Weg nehmen.');
            });
            return;
          }
          if (t.id !== 'waGo') return;
          var schritte = pdfs.map(function (f) { return speichern(f).then(function () { return '✓ ' + esc(f.name) + ' in „Downloads“ gespeichert.'; }, function () { return 'Speichern von ' + esc(f.name) + ' fehlgeschlagen.'; }); });
          if (nachricht && navigator.clipboard) schritte.push(navigator.clipboard.writeText(nachricht).then(function () { return '✓ Nachricht kopiert – im Chat mit Strg+V einfügen.'; }, function () { return ''; }));
          oeffne();
          ablegen(pdfs, 'WhatsApp');
          Promise.all(schritte).then(function (m) {
            hint(m.filter(Boolean).join('<br>') + '<br><b>Jetzt in WhatsApp die Gruppe öffnen und das PDF hineinziehen.</b> ' + 'Falls sich WhatsApp nicht öffnet: WhatsApp für Windows aus dem Microsoft Store installieren.' +
              '<div class="prow" style="margin-top:8px"><button class="btn primary" type="button" id="waFertig">Fertig</button></div>');
            var b = $('#waFertig'); if (b) b.onclick = function () { zu(true); };
          });
        });
      }).catch(function (e) { if (box) box.querySelector('#waHint').textContent = 'PDF konnte nicht erstellt werden: ' + (e && e.message || e); });
    });
  };
  // Alle Teilen-Knöpfe der App (Druckvorschau „Per WhatsApp senden“, „Als PDF teilen“, Ablage …) laufen am Rechner hierüber.
  var neu = function (data) { return W.senden(data); };
  neu.__ablage = true;
  try { navigator.share = neu; navigator.canShare = function () { return true; }; } catch (e) {}
  // Verwaltung der gespeicherten WhatsApp-Nummern
  W.kontakte = function () { return conf.kontakte.slice(); };
  W.loeschen = function (nr) { conf.kontakte = conf.kontakte.filter(function (k) { return k.nr !== nr; }); speichereKontakte(); };
})();
