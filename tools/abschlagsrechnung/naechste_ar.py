#!/usr/bin/env python3
"""Nächste Abschlagsrechnung (Leistungsstandfeststellung „Gesamt“) aus der vorherigen erzeugen.

Grundsatz: Die Excel der letzten AR (Format Peter Mues / AWR) wird 1:1 weiterverwendet.
Es werden nur Werte geändert und Zeilen ergänzt – Aufbau, Schrift, Rahmen, Spalten bleiben gleich.

  python3 naechste_ar.py <vorherige_AR_Gesamt.xlsx> <daten.json> <ausgabe.xlsx>

Was das Programm macht (Angaben aus daten.json):
  * Kopf: „Ermittlung Leistungsanteil ARnn“, Leistungsstand, Stand
  * A Pauschale: neue Zeile „n. Abschlagsrechnung …“ = Pauschale gesamt − Summe der Vorgänger
  * B Stundenlöhne: je LV-Position (09.2, 09.4 …) die neuen Tagelohnnachweise als Zeilen
    unter die vorhandenen (wie in der AR) und die Menge-Formel um die neuen Stunden erweitert
  * C Nachträge: neue Nachträge als Block (Kopf, Positionen mit Aufmaß, Menge, E.P., G.P., Summe)
  * Schluss: Gesamtsumme, „Summe AR (n−1)“, „Zuwachs AR n“
  * Anlagen als weitere Blätter im selben Vordruck: Aufmaß mit Preisen, Stundenlohn mit Preisen
"""
import copy, json, re, sys
import openpyxl

def rows_with(ws, pat, col=1):
    rx = re.compile(pat)
    return [c.row for c in ws[openpyxl.utils.get_column_letter(col)] if isinstance(c.value, str) and rx.search(c.value)]

def copy_row_style(ws, src, dst, cols=6):
    for c in range(1, cols + 1):
        s, d = ws.cell(src, c), ws.cell(dst, c)
        if s.has_style:
            d.font, d.border, d.fill = copy.copy(s.font), copy.copy(s.border), copy.copy(s.fill)
            d.number_format, d.alignment, d.protection = s.number_format, copy.copy(s.alignment), copy.copy(s.protection)
    ws.row_dimensions[dst].height = ws.row_dimensions[src].height

def snapshot(ws, r, cols=6):
    out = []
    for c in range(1, cols + 1):
        s = ws.cell(r, c)
        out.append((copy.copy(s.font), copy.copy(s.border), copy.copy(s.fill), s.number_format, copy.copy(s.alignment)))
    return out, ws.row_dimensions[r].height

def apply(ws, r, snap, cols=6):
    st, h = snap
    for c in range(1, cols + 1):
        d = ws.cell(r, c); d.font, d.border, d.fill, d.number_format, d.alignment = copy.deepcopy(st[c - 1][0]), copy.deepcopy(st[c - 1][1]), copy.deepcopy(st[c - 1][2]), st[c - 1][3], copy.deepcopy(st[c - 1][4])
    ws.row_dimensions[r].height = h

def tln_zeile(nr, datum, text, breite=82):
    """Zeile wie in der AR: 'Tagelohnnachweis Nr 07 vom 03.11.2026' + Abstand + '1,00 h Polier' (rechtsbündig auf gleiche Breite)"""
    links = f'Tagelohnnachweis Nr {nr:02d} vom {datum}'
    return links + ' ' * max(2, breite - len(links) - len(text)) + text

def zeile(links, rechts, breite):
    return links + ' ' * max(2, breite - len(links) - len(rechts)) + rechts

def de(x, n=2):
    return f'{x:,.{n}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')

def main(vorlage, daten, ziel):
    D = json.load(open(daten, encoding='utf-8'))
    n, alt = D['nr'], D['nr'] - 1
    wb = openpyxl.load_workbook(vorlage)
    ws = wb.worksheets[0]

    # ---- Kopf
    for r in rows_with(ws, r'^Ermittlung Leistungsanteil AR'):
        ws.cell(r, 1).value = f'Ermittlung Leistungsanteil AR{n:02d}'
    for row in ws.iter_rows():
        for c in row:
            if isinstance(c.value, str) and c.value.startswith('Leistungsstand:'): c.value = 'Leistungsstand: ' + D['datum']
            elif isinstance(c.value, str) and c.value.startswith('Stand:'): c.value = 'Stand: ' + D['datum']

    # ---- A: Pauschale
    ar_rows = rows_with(ws, r'^\d+\. Abschlagsrechnung Erbrachte Leistungen')
    last = ar_rows[-1]; neu = last + 1
    copy_row_style(ws, last, neu)
    ws.cell(neu, 1).value = f'{n}. Abschlagsrechnung Erbrachte Leistungen {D["zeitraum"]}'
    ws.cell(neu, 2).value = ws.cell(last, 2).value; ws.cell(neu, 4).value = '---'
    ws.cell(neu, 5).value = f'={D["pauschale_gesamt"]}-SUM(E{ar_rows[0]}:E{last})'
    sa = rows_with(ws, r'^Abrechnungssumme A')[0]
    ws.cell(sa, 1).value = re.sub(r'AR\s?\d+', f'AR{n:02d}', ws.cell(sa, 1).value)
    ws.cell(sa, 5).value = f'=SUM(E{ar_rows[0]}:E{neu})'

    # ---- B: Stundenlöhne – neue Tagelohnnachweise unter die Position
    for pos in D.get('stundenlohn', []):
        r = rows_with(ws, '^' + re.escape(pos['pos']) + r'\s')[0]
        a = ws.cell(r, 1)
        alt_z = [z for z in (a.value or '').split('\n') if z.startswith('Tagelohnnachweis')]
        breite = len(alt_z[-1]) if alt_z else 82
        neu_txt = [tln_zeile(t['tln'], t['datum'], t['text'], breite) for t in pos['eintraege']]
        al = copy.copy(a.alignment); al.wrap_text = True; al.vertical = ws.cell(rows_with(ws, r'^09\.2 ')[0], 1).alignment.vertical; a.alignment = al
        a.value = (a.value or '').rstrip() + '\n' + '\n'.join(neu_txt)
        b = ws.cell(r, 2).value
        add = '+'.join(t['formel'] for t in pos['eintraege'] if t.get('formel'))
        if not add: pass
        elif b in (None, '', '=0', 0, '0'): ws.cell(r, 2).value = '=' + add
        elif isinstance(b, str) and b.startswith('='): ws.cell(r, 2).value = b + '+' + add
        else: ws.cell(r, 2).value = f'={b}+{add}'
        if 'betrag' in pos:  # Sonstiges in € (psch)
            d = ws.cell(r, 4).value
            ws.cell(r, 4).value = (d if isinstance(d, str) and d.startswith('=') else f'={d}') + '+' + '+'.join(str(x) for x in pos['betrag'])
        ws.row_dimensions[r].height = 13.2 * (a.value.count('\n') + 1)

    # ---- Bezeichnungen „AR 03“ → „AR 04“ in B/C/Schluss
    for row in ws.iter_rows():
        for c in row:
            if isinstance(c.value, str) and re.search(rf'AR\s?0?{alt}\b', c.value) and c.row > sa:
                c.value = re.sub(rf'AR\s?0?{alt}\b', lambda m: f'AR {n:02d}' if ' ' in m.group(0) else f'AR{n:02d}', c.value)

    # ---- C: Nachträge – Block vor „Abrechnungssumme C“ einfügen, Schluss neu setzen
    rc = rows_with(ws, r'^Abrechnungssumme C')[0]
    na_kopf = rows_with(ws, r'^Nachtrag Nr\.')[0]
    pos_rows = rows_with(ws, r'^Pos\. NA')
    na_sum = rows_with(ws, r'Gesamtsumme\s+NA', col=4)
    S = {k: snapshot(ws, r) for k, r in dict(kopf=na_kopf, sp=na_kopf + 1, pos=pos_rows[0], sp2=na_sum[0] - 1, summe=na_sum[0], leer=na_sum[0] + 1,
                                              c=rc, l1=rc + 1, l2=rc + 2, ges=rc + 3, l3=rc + 4, ar=rc + 5, zu=rc + 6).items()}
    alt_summen = [f'E{x}' for x in na_sum]
    gesamt_alt = ws.cell(rc + 3, 1).value
    for rr in range(rc, ws.max_row + 1):
        for cc in range(1, 7): ws.cell(rr, cc).value = None
    r = rc
    neue_summen = []
    for na in D.get('nachtraege', []):
        apply(ws, r, S['kopf']); ws.cell(r, 1).value = na['titel']; ws.cell(r, 5).value = na.get('info', ''); r += 1
        apply(ws, r, S['sp']); r += 1
        p0 = r
        for p in na['positionen']:
            apply(ws, r, S['pos'])
            ws.cell(r, 1).value = p['text'] + '\n' + zeile(p['aufmass'], p.get('aufmass_rechts', ''), D.get('breite_aufmass', 91))
            ws.cell(r, 2).value = p['menge']; ws.cell(r, 3).value = p['einheit']; ws.cell(r, 4).value = p['ep']
            ws.cell(r, 5).value = f'=ROUND(B{r}*D{r},2)'
            ws.row_dimensions[r].height = 13.2 * (ws.cell(r, 1).value.count('\n') + 2)
            r += 1
        apply(ws, r, S['sp2']); r += 1
        apply(ws, r, S['summe']); ws.cell(r, 4).value = na['summe_text']; ws.cell(r, 5).value = f'=SUM(E{p0}:E{r-2})'; neue_summen.append(f'E{r}'); r += 1
        apply(ws, r, S['leer']); r += 1
    apply(ws, r, S['c']); ws.cell(r, 1).value = f'Abrechnungssumme C - AR {n:02d}: Nachträge '; ws.cell(r, 5).value = '=' + '+'.join(alt_summen + neue_summen); rcn = r; r += 1
    apply(ws, r, S['l1']); r += 1; apply(ws, r, S['l2']); r += 1
    rb = rows_with(ws, r'^Abrechnungssumme B')[0]
    apply(ws, r, S['ges']); ws.cell(r, 1).value = f'Gesamtabrechnungssumme Pos. A+B+C - AR {n:02d}'; ws.cell(r, 5).value = f'=ROUND(E{rcn}+E{rb}+E{sa},2)'; rg = r; r += 1
    apply(ws, r, S['l3']); r += 1
    apply(ws, r, S['ar']); ws.cell(r, 4).value = f'Summe AR {alt}'; ws.cell(r, 5).value = D['summe_vorher']; rv = r; r += 1
    apply(ws, r, S['zu']); ws.cell(r, 4).value = f'Zuwachs AR {n}'; ws.cell(r, 5).value = f'=E{rg}-E{rv}'

    from openpyxl.worksheet.pagebreak import Break
    bk = rows_with(ws, r'^B: Leistungen')
    for rr in bk[1:] + rows_with(ws, r'^C: Leistungen'):
        ws.row_breaks.append(Break(id=rr - 1))

    # ---- Anlagen im selben Vordruck
    for anl in D.get('anlagen', []):
        wa = wb.copy_worksheet(ws); wa.title = anl['blatt'][:31]
        kopf_tab = rows_with(wa, r'^Leistungsbeschreibung')[0]
        tab = snapshot(ws, kopf_tab); grp = snapshot(ws, rows_with(ws, r'^09 Stundenlöhne')[0]); po = snapshot(ws, rows_with(ws, r'^09\.2 ')[0])
        sm = snapshot(ws, rows_with(ws, r'Summe  Titel 09 - Personalkosten', col=4)[0]); ge = snapshot(ws, rg); sp = snapshot(ws, kopf_tab - 1)
        for rr in range(12, wa.max_row + 1):
            for cc in range(1, 7): wa.cell(rr, cc).value = None
            wa.row_dimensions[rr].height = None
        for rr in range(12, wa.max_row + 1): apply(wa, rr, snapshot(ws, 25))
        r = 12
        apply(wa, r, snapshot(ws, 12)); wa.cell(r, 1).value = anl['titel']; r += 1
        apply(wa, r, sp); r += 1
        apply(wa, r, tab); [wa.cell(r, i + 1, v) for i, v in enumerate(['Leistungsbeschreibung', 'Menge', 'Einheit', 'E.P.', 'G.P.'])]; r += 2
        gsum = []
        for g in anl['gruppen']:
            apply(wa, r, grp); wa.cell(r, 1).value = g['titel']; r += 1
            g0 = r
            for z in g['zeilen']:
                apply(wa, r, po); wa.cell(r, 1).value = z['text']; wa.cell(r, 2).value = z.get('menge'); wa.cell(r, 3).value = z.get('einheit')
                if z.get('ep') is not None:
                    wa.cell(r, 4).value = z['ep']; wa.cell(r, 5).value = f'=ROUND(B{r}*D{r},2)'
                else:
                    wa.cell(r, 4).value = z.get('ep_text')
                wa.row_dimensions[r].height = 13.2 * (str(z['text']).count('\n') + 1); r += 1
            apply(wa, r, sm); wa.cell(r, 4).value = g['summe_text']
            if 'menge' in g:   # Aufmaß: Summe Menge x E.P. (wie in der AR gerechnet)
                apply(wa, r, po); wa.cell(r, 1).value = g['summe_text']; f = copy.copy(wa.cell(r, 1).font); f.b = True; wa.cell(r, 1).font = f
                wa.cell(r, 2).value = g['menge']; wa.cell(r, 3).value = g['einheit']; wa.cell(r, 4).value = g['ep']; wa.cell(r, 5).value = f'=ROUND(B{r}*D{r},2)'
            else:
                wa.cell(r, 5).value = f'=SUM(E{g0}:E{r-1})'
            gsum.append(f'E{r}'); r += 2
        apply(wa, r, ge); wa.cell(r, 1).value = anl['gesamt_text']; wa.cell(r, 5).value = '=' + '+'.join(gsum)
        wa.print_title_rows = ws.print_title_rows or '1:11'

    wb.save(ziel)
    print(ziel)

if __name__ == '__main__':
    main(*sys.argv[1:4])
