#!/usr/bin/env python3
"""STEMMWERK-Server bei Hetzner über die Hetzner-Cloud-API anlegen (von Claude benutzt).
Der API-Schlüssel wird nicht hier eingetragen: der Netzwerk-Proxy setzt ihn für api.hetzner.cloud ein
(oder Umgebungsvariable HCLOUD_TOKEN).
Aufruf:  python3 tools/hetzner-server.py typen            -> verfügbare Servertypen/Standorte
         python3 tools/hetzner-server.py anlegen [TYP] [STANDORT]
         python3 tools/hetzner-server.py status
         python3 tools/hetzner-server.py warten           -> bis https://…/api/health antwortet (max. 25 Min.)
"""
import json, os, secrets, sys, urllib.request, urllib.error

API = 'https://api.hetzner.cloud/v1'
NAME = 'stemmwerk'
HIER = os.path.dirname(os.path.abspath(__file__))

def ruf(methode, pfad, daten=None):
    kopf = {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + os.environ.get('HCLOUD_TOKEN', 'proxy-setzt-den-schluessel')}
    req = urllib.request.Request(API + pfad, method=methode, headers=kopf, data=json.dumps(daten).encode() if daten is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            t = r.read(); return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        sys.exit(f'Hetzner meldet {e.code}: {e.read().decode()[:500]}')

def server():
    return next(iter(ruf('GET', f'/servers?name={NAME}')['servers']), None)

def typen():
    for t in ruf('GET', '/server_types?per_page=50')['server_types']:
        if t.get('deprecated') or t['architecture'] != 'x86': continue
        preis = next((p['price_monthly']['gross'] for p in t['prices'] if p['location'] in ('nbg1', 'fsn1')), '?')
        orte = ','.join(sorted(p['location'] for p in t['prices']))
        print(f"{t['name']:8} {t['cores']} CPU {t['memory']:>4} GB RAM {t['disk']:>4} GB  {preis} €/Monat  {orte}")

def anlegen(typ, ort):
    if server(): sys.exit('Es gibt schon einen Server „stemmwerk“. Nichts angelegt.')
    vorlage = open(os.path.join(HIER, '..', 'server', 'deploy', 'stemmwerk-server.yml'), encoding='utf-8').read()
    token = secrets.token_urlsafe(32)
    assert vorlage.count('EINRICHT_TOKEN=""') == 1
    user_data = vorlage.replace('EINRICHT_TOKEN=""', f'EINRICHT_TOKEN="{token}"')
    r = ruf('POST', '/servers', {'name': NAME, 'server_type': typ, 'location': ort, 'image': 'ubuntu-24.04',
                                 'user_data': user_data, 'start_after_create': True,
                                 'public_net': {'enable_ipv4': True, 'enable_ipv6': True},
                                 'labels': {'app': 'stemmwerk'}})
    s = r['server']; ip = s['public_net']['ipv4']['ip']
    ruf('POST', f"/servers/{s['id']}/actions/enable_backup", {})
    adresse = 'https://' + ip.replace('.', '-') + '.sslip.io'
    geheim = os.path.join(os.environ.get('GEHEIM_ORDNER', '.'), 'stemmwerk-erster-login.txt')
    with open(geheim, 'w') as f: f.write(f'{adresse}/api/login/verify?t={token}\n')
    os.chmod(geheim, 0o600)
    print(json.dumps({'id': s['id'], 'ip': ip, 'adresse': adresse, 'erster_login_datei': geheim}, ensure_ascii=False))

def status():
    s = server()
    if not s: print('kein Server'); return
    print(json.dumps({'id': s['id'], 'status': s['status'], 'ip': s['public_net']['ipv4']['ip'], 'typ': s['server_type']['name'],
                      'ort': s['datacenter']['location']['name'], 'backups': bool(s.get('backup_window'))}, ensure_ascii=False))

def warten(minuten=25):
    import time
    s = server()
    if not s: sys.exit('kein Server')
    url = 'https://' + s['public_net']['ipv4']['ip'].replace('.', '-') + '.sslip.io/api/health'
    ende = time.time() + minuten * 60
    while time.time() < ende:
        try:
            with urllib.request.urlopen(url, timeout=10) as r:
                if r.status == 200: print('läuft:', url); return
        except Exception: pass
        time.sleep(20)
    sys.exit('noch nicht erreichbar: ' + url)

if __name__ == '__main__':
    a = sys.argv[1:] or ['status']
    if a[0] == 'typen': typen()
    elif a[0] == 'anlegen': anlegen(a[1] if len(a) > 1 else 'cx22', a[2] if len(a) > 2 else 'nbg1')
    elif a[0] == 'warten': warten()
    else: status()
