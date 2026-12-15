/* WhatsApp am Windows-Rechner (und anderen Rechnern ohne Handy-Teilen):
   Überall, wo die App „Per WhatsApp senden“ / „Teilen“ anbietet, öffnet sich am Rechner ein eigenes Fenster:
   - Empfänger aus der eigenen WhatsApp-Liste wählen (Nummer wird gemerkt) oder Chat in WhatsApp auswählen,
   - Text wird vorausgefüllt, Bild (Druckvorschau-Seite) liegt in der Zwischenablage → im Chat nur Strg+V,
   - PDF wird in „Downloads“ gespeichert → aus der Download-Leiste in den Chat ziehen,
   - öffnet WhatsApp Desktop (whatsapp://) oder WhatsApp Web direkt im richtigen Chat.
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
  var alsPng = function (blob) { // Zwischenablage nimmt nur PNG
    if (blob.type === 'image/png') return Promise.resolve(blob);
    return createImageBitmap(blob).then(function (bm) { var c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); return new Promise(function (ok) { c.toBlob(ok, 'image/png'); }); });
  };
  var speichern = function (f) {
    return use('downloads').then(function (dl) {
      if (dl && dl.save) return dl.save({ filename: f.name, data: f });
      var u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 3000);
    });
  };
  var ablegen = function (files, weg) { try { if (window.__ablage) files.forEach(function (f) { window.__ablage.merke(f, f.name, weg); }); } catch (e) {} };
  var oeffne = function (nr, text) {
    var q = (nr ? 'phone=' + nr + '&' : '') + 'text=' + encodeURIComponent(text || '');
    if (conf.weg === 'web') { window.open('https://web.whatsapp.com/send?' + q, 'whatsapp'); return; }
    var a = document.createElement('a'); a.href = 'whatsapp://send?' + q; document.body.appendChild(a); a.click(); a.remove();
  };

  var origShare = navigator.share ? navigator.share.bind(navigator) : null;
  var box = null, lauf = null;
  function zu(ergebnis) { if (box) { box.remove(); box = null; } if (lauf) { var l = lauf; lauf = null; ergebnis === true ? l.ok() : l.no(ergebnis || Object.assign(new Error('Abgebrochen'), { name: 'AbortError' })); } }

  W.senden = function (data) {
    data = data || {};
    var files = Array.prototype.slice.call(data.files || []);
    var bilder = files.filter(istBild), andere = files.filter(function (f) { return !istBild(f); });
    var text = [data.text, data.url].filter(Boolean).join('\n') || (files.length ? (data.title || '') : '');
    zu(false);
    return new Promise(function (ok, no) {
      lauf = { ok: ok, no: no };
      var pngs = bilder.map(function (b) { return alsPng(b).catch(function () { return null; }); });
      box = document.createElement('div');
      box.className = 'panel'; box.style.zIndex = 50;
      var kopts = conf.kontakte.map(function (k, i) { return '<option value="' + i + '"' + (String(conf.letzter) === String(i) ? ' selected' : '') + '>' + esc(k.name + ' – +' + k.nr) + '</option>'; }).join('');
      box.innerHTML = '<div class="box" role="dialog" aria-modal="true" style="max-width:640px;align-self:center">' +
        '<h2>Per WhatsApp senden' + (W.windows ? ' (Windows)' : ' (Rechner)') + '</h2>' +
        '<label for="waAn">Empfänger</label><select id="waAn"><option value="">– Chat in WhatsApp selbst auswählen –</option>' + kopts + '<option value="neu">+ Neue Nummer eingeben …</option></select>' +
        '<div id="waNeu" hidden style="margin-top:8px" class="grid2"><div><label for="waNName">Name</label><input type="text" id="waNName" placeholder="z. B. Polier Müller"></div><div><label for="waNNr">Handynummer</label><input type="text" id="waNNr" inputmode="tel" placeholder="0171 2345678"></div></div>' +
        '<label for="waText" style="margin-top:10px;display:block">Nachricht</label><textarea id="waText" style="min-height:90px">' + esc(text) + '</textarea>' +
        (files.length ? '<div style="margin-top:10px"><b>Anhang</b>' + files.map(function (f, i) {
          var bi = bilder.indexOf(f);
          return '<div class="prow" style="margin:6px 0;align-items:center;flex-wrap:wrap;gap:6px"><span style="flex:1;min-width:180px;overflow-wrap:anywhere">' + (istBild(f) ? '🖼 ' : '📄 ') + esc(f.name) + '</span>' +
            (bi >= 0 ? '<button class="btn small" type="button" data-wakopie="' + bi + '">📋 Bild kopieren</button>' : '') +
            '<button class="btn small" type="button" data-wasave="' + i + '">⬇ Speichern</button></div>';
        }).join('') + '</div>' : '') +
        '<div style="margin-top:10px"><b>Öffnen mit</b><div class="prow" style="margin-top:4px;flex-wrap:wrap">' +
        '<label style="display:flex;gap:6px;align-items:center"><input type="radio" name="waWeg" value="app"' + (conf.weg === 'app' ? ' checked' : '') + '> WhatsApp-Programm (Desktop)</label>' +
        '<label style="display:flex;gap:6px;align-items:center"><input type="radio" name="waWeg" value="web"' + (conf.weg === 'web' ? ' checked' : '') + '> WhatsApp Web (Browser)</label></div></div>' +
        '<div class="prow" style="margin-top:14px;flex-wrap:wrap;gap:8px"><button class="btn primary" type="button" id="waGo" style="background:#25D366;color:#073b1a;border-color:#25D366;font-weight:700">WhatsApp öffnen</button>' +
        (origShare ? '<button class="btn" type="button" id="waSys">Windows-Teilen …</button>' : '') +
        '<button class="btn" type="button" id="waZu">✕ Schließen</button></div>' +
        '<p class="hint" id="waHint" style="margin:10px 0 0">' + (bilder.length ? 'Beim Öffnen liegt das Bild' + (bilder.length > 1 ? ' von Seite 1' : '') + ' in der Zwischenablage: im Chat <b>Strg+V</b> und Enter.' + (bilder.length > 1 ? ' Weitere Seiten mit „📋 Bild kopieren“ nacheinander einfügen.' : '') : '') +
        (andere.length ? ' Das PDF wird in „Downloads“ gespeichert: aus der Download-Leiste des Browsers in den Chat ziehen (oder im Chat 📎 → Dokument).' : '') +
        (!files.length ? 'Der Text steht schon im Chat, nur noch Enter drücken.' : '') + '</p></div>';
      document.body.appendChild(box);
      var $ = function (s) { return box.querySelector(s); };
      var hint = function (h) { var e = $('#waHint'); if (e) e.innerHTML = h; };
      var kopiere = function (i) {
        if (!navigator.clipboard || !window.ClipboardItem) return Promise.reject(new Error('Zwischenablage nicht verfügbar'));
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': pngs[i].then(function (b) { if (!b) throw new Error('Bild nicht lesbar'); return b; }) })]);
      };
      $('#waAn').onchange = function () { $('#waNeu').hidden = this.value !== 'neu'; if (this.value === 'neu') $('#waNName').focus(); };
      box.querySelectorAll('input[name=waWeg]').forEach(function (r) { r.onchange = function () { conf.weg = this.value; sichern(); }; });
      box.addEventListener('click', function (ev) {
        var t = ev.target.closest('button'); if (!t) { if (ev.target === box) zu(false); return; }
        if (t.dataset.wakopie !== undefined) { var i = +t.dataset.wakopie; kopiere(i).then(function () { hint('✓ Seite ' + (i + 1) + ' kopiert – im Chat Strg+V drücken.'); }).catch(function (e) { hint('Kopieren nicht möglich (' + esc(e.message || e) + '). Bitte „Speichern“ und die Datei in den Chat ziehen.'); }); return; }
        if (t.dataset.wasave !== undefined) { var f = files[+t.dataset.wasave]; speichern(f).then(function () { hint('✓ ' + esc(f.name) + ' gespeichert (Downloads).'); }).catch(function () {}); return; }
        if (t.id === 'waZu') return zu(false);
        if (t.id === 'waSys') { var p = origShare(data); zu(true); p.catch(function () {}); return; }
        if (t.id !== 'waGo') return;
        var nr = '', v = $('#waAn').value;
        if (v === 'neu') {
          nr = nummer($('#waNNr').value); var nm = $('#waNName').value.trim();
          if (nr.length < 8) { hint('<b style="color:#b3261e">Bitte eine gültige Handynummer eingeben.</b>'); $('#waNNr').focus(); return; }
          var gibt = conf.kontakte.findIndex(function (k) { return k.nr === nr; });
          if (gibt < 0) { conf.kontakte.push({ name: nm || ('+' + nr), nr: nr }); conf.kontakte.sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); }); speichereKontakte(); gibt = conf.kontakte.findIndex(function (k) { return k.nr === nr; }); }
          conf.letzter = gibt;
        } else if (v !== '') { var k = conf.kontakte[+v]; nr = k ? k.nr : ''; conf.letzter = +v; } else conf.letzter = '';
        sichern();
        var schritte = [];
        if (bilder.length) schritte.push(kopiere(0).then(function () { return '✓ Bild in der Zwischenablage – im Chat <b>Strg+V</b>, dann Enter.'; }, function () { return 'Bild konnte nicht kopiert werden – bitte „⬇ Speichern“ und in den Chat ziehen.'; }));
        andere.forEach(function (f) { schritte.push(speichern(f).then(function () { return '✓ ' + esc(f.name) + ' in Downloads – in den Chat ziehen.'; }, function () { return ''; })); });
        oeffne(nr, $('#waText').value);
        ablegen(files, 'WhatsApp' + (nr ? ' an ' + (conf.kontakte.find(function (k) { return k.nr === nr; }) || { name: '+' + nr }).name : ''));
        Promise.all(schritte).then(function (m) {
          hint(m.filter(Boolean).join('<br>') + (m.length ? '<br>' : '') + 'WhatsApp wurde geöffnet. ' + (conf.weg === 'app' ? 'Falls sich nichts öffnet: WhatsApp für Windows aus dem Microsoft Store installieren oder oben „WhatsApp Web“ wählen.' : '') +
            '<div class="prow" style="margin-top:8px"><button class="btn primary" type="button" id="waFertig">Fertig</button></div>');
          var b = $('#waFertig'); if (b) b.onclick = function () { zu(true); };
        });
      });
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
