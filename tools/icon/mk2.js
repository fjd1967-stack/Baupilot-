const { chromium } = require('playwright'); const fs = require('fs');
const BOGEN = fs.readFileSync('bogen.txt','utf8');
const S = (rund, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f26a1b"/><stop offset=".62" stop-color="#f8a066"/><stop offset="1" stop-color="#fde3cf"/></linearGradient></defs>
<rect width="512" height="512" rx="${rund}" fill="url(#g)"/>
<g transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="#2b2626">
<path d="${BOGEN}"/>
<text x="256" y="354" text-anchor="middle" font-family="DejaVu Serif" font-weight="700" font-size="270">S</text>
</g></svg>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const out = async (svg, name, size) => { await p.setViewportSize({ width: size, height: size }); await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`); await p.waitForTimeout(100); await p.screenshot({ path: name, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } }); };
  await out(S(96, 1), 'icon-512.png', 512);
  await out(S(96, 1), 'icon-192.png', 192);
  await out(S(0, 0.8), 'icon-maskable-512.png', 512);
  await out(S(0, 1), 'apple-touch-icon.png', 180);
  await out(S(96, 1), 'klein-48.png', 48);
  await b.close();
})();
