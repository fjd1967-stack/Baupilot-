// Ablage (alle erstellten Dokumente wieder holen) und WhatsApp am Rechner – Browser-Test mit echtem Server
process.env.DB_FILE=':memory:';process.env.STRIPE_MOCK='1';process.env.KI_MOCK='1';process.env.BASE_URL='http://localhost:4125';process.env.NODE_ENV='test';
const root=new URL('../../../',import.meta.url).pathname.replace(/\/$/,'');
const { handler } = await import(root+'/server/src/server.js');
const { db, jetzt } = await import(root+'/server/src/db.js');
const { hash } = await import(root+'/server/src/crypto.js');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/json','.woff':'font/woff'};
const srv=http.createServer((req,res)=>{ if(req.url.startsWith('/api/')||req.url.startsWith('/webhook')||req.url.startsWith('/_blob/')) return handler(req,res);
  let p=path.join(root,req.url.split('?')[0]==='/'?'index.html':req.url.split('?')[0]); if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.statusCode=404;return res.end()}
  res.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream');res.end(fs.readFileSync(p));});
await new Promise(r=>srv.listen(4125,r));
db.prepare("INSERT INTO konto(id,status,firma,strasse,plz,ort,nutzer,erstellt,firmendaten) VALUES(1,'aktiv','Muster Bau GmbH','Hauptstr. 1','77761','Schiltach',5,?,?)").run(jetzt(),JSON.stringify({name:'Muster Bau GmbH',strasse:'Hauptstr. 1',plz:'77761',ort:'Schiltach',tel:'07836 123',mail:'info@muster.de'}));
db.prepare("INSERT INTO nutzer(id,konto,name,kontakt,rolle,variante,sprache_gesetzt,erstellt) VALUES(1,1,'Frank Muster','f@x.de','chef','bauleiter',1,?)").run(jetzt());
db.prepare("INSERT INTO sitzung(hash,nutzer,ablauf) VALUES(?,?,?)").run(hash('tc'),1,jetzt()+1e9);
const { chromium, devices } = createRequire(import.meta.url)(process.env.PW);
const b=await chromium.launch();
const ergebnisse=[]; const ok=(n,c,info='')=>{ergebnisse.push([n,!!c]); console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+info));};
async function t(name,fn){ try{ await fn(); }catch(e){ ok(name,false,String(e.message).split('\n')[0]); } }
const kolls=k=>db.prepare("SELECT id,wert FROM dok WHERE koll=?").all(k).map(r=>({id:r.id,...JSON.parse(r.wert)}));
// Rechner (Windows) und Handy (iPhone)
const ctx=await b.newContext({viewport:{width:1280,height:900},acceptDownloads:true,userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',permissions:['clipboard-read','clipboard-write']});
await ctx.addCookies([{name:'sid',value:'tc',url:'http://localhost:4125'}]);
const pg=await ctx.newPage(); const errs=[]; pg.on('console',m=>{if(m.type()==='error'&&!/cdnjs|jsdelivr|ERR_|Failed to load resource|whatsapp:/.test(m.text()))errs.push(m.text())}); pg.on('pageerror',e=>errs.push(String(e)));
await pg.goto('http://localhost:4125/bau.html'); await pg.waitForTimeout(1500);
const zurueck=async()=>{ const h=await pg.$('#homeBtn'); if(h&&await h.isVisible()) await h.click(); await pg.waitForTimeout(250); };
const rub=async r=>{ await zurueck(); await pg.click('#rubs [data-rub='+r+']'); await pg.waitForTimeout(700); };
await t('Baustelle',async()=>{ await pg.click('#projBtn'); await pg.click('[data-newproj]'); await pg.fill('#baustelle','Teststraße Neubau'); await pg.fill('#kostenstelle','4711'); await pg.click('#saveProj'); await pg.waitForTimeout(1200); ok('Baustelle angelegt',kolls('projekte').length>=1); });
const jspdf=await pg.evaluate(()=>!!window.jspdf); ok('PDF-Bibliothek geladen',jspdf);
await t('Aufgabe als PDF',async()=>{
  await rub('todo'); await pg.fill('#tq_text','Schalung kontrollieren'); await pg.click('#tAdd'); await pg.waitForTimeout(1000);
  await pg.click('[data-topen]'); await pg.waitForTimeout(600);
  const dl=pg.waitForEvent('download'); await pg.click('#tPdf'); await dl; await pg.waitForTimeout(2000);
  const a=kolls('ablage'); ok('Aufgabe-PDF in der Ablage',a.length===1&&a[0].rubrik==='Aufgaben'&&a[0].baustelle==='Teststraße Neubau'&&/\.pdf$/.test(a[0].name),JSON.stringify(a).slice(0,300));
  const asset=a[0]&&db.prepare('SELECT typ,groesse FROM asset WHERE id=?').get(a[0].dateien[0].id); ok('PDF-Datei auf dem Server',asset&&asset.typ==='application/pdf'&&asset.groesse>1000,JSON.stringify(asset));
  const dl2=pg.waitForEvent('download'); await pg.click('#tPdf'); await dl2; await pg.waitForTimeout(2000);
  ok('Gleiches Dokument kurz danach: neue Fassung statt Doppel',kolls('ablage').length===1&&db.prepare('SELECT COUNT(*) n FROM asset').get().n===1);
});
await t('Mail mit Anhang',async()=>{ const r=await pg.evaluate(async()=>{ const m=await claude.use('mcp'); await m.callTool('Gmail','send_message',{to:'bauherr@b.de',subject:'Protokoll',body:'x',attachments:[{filename:'Besprechungsprotokoll_Nr1.pdf',mimeType:'application/pdf',content:btoa('%PDF-1.4 test')}]},{cache:false}); return 'ok'; }); await pg.waitForTimeout(1500);
  const a=kolls('ablage').find(x=>x.name==='Besprechungsprotokoll_Nr1.pdf'); ok('Per E-Mail gesendetes PDF in der Ablage',a&&a.wege.some(w=>/E-Mail an bauherr@b.de/.test(w)),JSON.stringify(a)); });
await t('WhatsApp am Rechner',async()=>{
  // Windows-Teilen simulieren: merkt sich, was an WhatsApp übergeben würde
  await pg.evaluate(()=>{ window.__geteilt=null; });
  await rub('todo'); await pg.click('[data-topen]'); await pg.waitForTimeout(500); await pg.click('#tPrev'); await pg.waitForTimeout(2500);
  await pg.click('[data-pvwa="img"]'); await pg.waitForTimeout(2000);
  const txt=await pg.evaluate(()=>document.querySelector('.panel .box h2')&&[...document.querySelectorAll('.panel .box')].map(b=>b.innerText).join(' '));
  ok('Rechner: WhatsApp bekommt ein PDF',/\.pdf/.test(txt)&&await pg.isVisible('#waGo'),txt.slice(0,300));
  let url=''; await pg.exposeFunction('__merkUrl',u=>{url=u;}); await pg.evaluate(()=>{ const c=HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click=function(){ if(/^whatsapp:/.test(this.href)) return window.__merkUrl(this.href); return c.call(this); }; });
  const dl=pg.waitForEvent('download'); await pg.click('#waGo'); const d=await dl; await pg.waitForTimeout(1500);
  ok('PDF in Downloads gespeichert',/\.pdf$/.test(d.suggestedFilename()),d.suggestedFilename());
  ok('WhatsApp für Windows geöffnet (Gruppe dort wählen)',url==='whatsapp://',url);
  ok('Per WhatsApp gesendetes PDF in der Ablage',kolls('ablage').some(x=>(x.wege||[]).includes('WhatsApp')),JSON.stringify(kolls('ablage').map(x=>x.wege)));
  await pg.click('#waFertig'); await pg.waitForTimeout(300);
  // 1. Weg: Windows-Teilen mit PDF-Datei
  await pg.click('[data-pvwa="pdf"]'); await pg.waitForTimeout(1500);
  ok('Zweites Senden öffnet wieder das PDF-Fenster',await pg.isVisible('#waGo'));
  await pg.click('#waZu');
});
await t('Ablage-Ansicht',async()=>{
  await pg.evaluate(()=>{ const p=document.getElementById('panel'); if(p) p.hidden=true; document.querySelectorAll('body>.panel').forEach(x=>{ if(x.id!=='panel') x.remove(); }); });
  await rub('ablage'); await pg.waitForTimeout(800);
  const txt=await pg.evaluate(()=>document.querySelector('#main').innerText); ok('Ablage listet Dokumente',/Besprechungsprotokoll_Nr1\.pdf/.test(txt)&&/Aufgaben/.test(txt),txt.slice(0,400));
  await pg.fill('#abQ','bauherr'); await pg.waitForTimeout(300); const n=await pg.$$eval('[data-abopen]',x=>x.length); ok('Suche filtert',n===1,String(n)); await pg.fill('#abQ','');
  const pop=pg.waitForEvent('popup'); await pg.click('[data-abopen]'); const p2=await pop; let geladen=''; p2.on('download',d=>{geladen='download:'+d.url();}); await p2.waitForURL(/^blob:/,{timeout:5000}).catch(()=>{}); await p2.waitForTimeout(500); if(/^blob:/.test(p2.url())) geladen=p2.url();
  // Headless-Chromium hat keinen PDF-Betrachter: dort kommt die Datei als Download im neuen Fenster an
  ok('Öffnen zeigt die Datei',/blob:/.test(geladen),geladen||p2.url()); await p2.close();
  const dl=pg.waitForEvent('download'); await pg.click('[data-absave]'); const d=await dl; ok('Wieder speichern',/\.pdf$/.test(d.suggestedFilename()));
  const vor=kolls('ablage').length; await pg.click('[data-abdel]'); await pg.click('[data-abdelja]'); await pg.waitForTimeout(1200); ok('Löschen',kolls('ablage').length===vor-1);
  await pg.reload(); await pg.waitForTimeout(1500); await rub('ablage'); await pg.waitForTimeout(1000); const n2=await pg.$$eval('[data-abopen]',x=>x.length); ok('Nach Neuladen weiter da',n2===vor-1,String(n2));
});
ok('Keine Skriptfehler (Rechner)',errs.length===0,JSON.stringify(errs).slice(0,400));
// Handy: normales Teilen bleibt
const m=await b.newContext({...devices['iPhone 13']}); await m.addCookies([{name:'sid',value:'tc',url:'http://localhost:4125'}]);
const mp=await m.newPage(); await mp.goto('http://localhost:4125/bau.html'); await mp.waitForTimeout(1500);
ok('Handy: kein Rechner-WhatsApp-Fenster',await mp.evaluate(()=>window.__wa&&window.__wa.rechner===false));
await m.close();
const f=ergebnisse.filter(x=>!x[1]).length; console.log('\n'+ergebnisse.length+' Prüfungen, '+f+' fehlgeschlagen');
await ctx.close(); await b.close(); srv.close(); process.exit(f?1:0);
