// Automatisches Wetter in der Web-App ohne Server; Wetter- und Kartendienst werden nachgestellt. Aufruf: PW=<playwright> node wetter-e2e.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const root=new URL('../../../',import.meta.url).pathname.replace(/\/$/,'');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'};
const srv=http.createServer((req,res)=>{ const p=path.join(root,req.url.split('?')[0]); if(req.url.startsWith('/api/')||!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.statusCode=404;return res.end();} res.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream'); res.end(fs.readFileSync(p)); });
await new Promise(r=>srv.listen(4125,r));
const { chromium } = createRequire(import.meta.url)(process.env.PW||'playwright');
const b=await chromium.launch(); const ctx=await b.newContext({serviceWorkers:'block',timezoneId:'Europe/Berlin'});
await ctx.addInitScript(()=>localStorage.setItem('bp_profil',JSON.stringify({name:'Test Polier',firma:'Muster Bau'})));
const aufrufe=[];
await ctx.route(/nominatim/,r=>{aufrufe.push(r.request().url()); r.fulfill({json:[{lat:'48.29',lon:'8.34'}],headers:{'access-control-allow-origin':'*'}});});
await ctx.route(/brightsky/,r=>{aufrufe.push(r.request().url()); const u=new URL(r.request().url()), w=[];
  for(let d=new Date(u.searchParams.get('date')+'T12:00:00Z'); d.toISOString().slice(0,10)<=u.searchParams.get('last_date'); d.setUTCDate(d.getUTCDate()+1))
    for(let h=0;h<24;h++) w.push({timestamp:d.toISOString().slice(0,10)+'T'+String(h).padStart(2,'0')+':00:00+01:00',temperature:h<12?3:8,precipitation:0,cloud_cover:10});
  r.fulfill({json:{weather:w},headers:{'access-control-allow-origin':'*'}});});
const pg=await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(String(e)));
let fehl=0; const ok=(n,c,i='')=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+i)); if(!c)fehl++;};
await pg.goto('http://localhost:4125/bau.html'); await pg.waitForTimeout(1500);
await pg.click('#projBtn'); await pg.click('[data-newproj]'); await pg.fill('#baustelle','Testbau'); await pg.fill('#plzOrt','77761 Schiltach'); await pg.click('#saveProj'); await pg.waitForTimeout(2500);
const home=await pg.$('#homeBtn'); if(home&&await home.isVisible()) await home.click();
await pg.click('#rubs [data-rub=bt]'); await pg.waitForTimeout(2500);
const sonntag=new Date().getDay()===0;
if(!sonntag){ ok('Temperatur vormittags eingetragen',await pg.inputValue('#tVorm')==='3',await pg.inputValue('#tVorm')); ok('Temperatur nachmittags eingetragen',await pg.inputValue('#tNachm')==='8');
  ok('sonnig angekreuzt',await pg.getAttribute('[data-w="vorm:sonnig"]','aria-pressed')==='true');
  await pg.fill('#tVorm','1'); await pg.waitForTimeout(1500); await pg.reload(); await pg.waitForTimeout(3000);
  const h=await pg.$('#homeBtn'); if(h&&await h.isVisible()) await h.click(); await pg.click('#rubs [data-rub=bt]'); await pg.waitForTimeout(1500);
  ok('Von Hand geänderter Wert bleibt',await pg.inputValue('#tVorm')==='1',await pg.inputValue('#tVorm')); }
ok('Ort und Wetter abgefragt',aufrufe.some(u=>u.includes('postalcode=77761'))&&aufrufe.some(u=>u.includes('brightsky')),aufrufe.join(' '));
ok('Keine Skriptfehler',!errs.length,JSON.stringify(errs));
await b.close(); srv.close(); process.exit(fehl?1:0);
