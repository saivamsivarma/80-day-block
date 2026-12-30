const {test, launch} = require('./harness');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), TYPE = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json'};

/* A small server that can stall, break or publish a new version, so the real service worker is what gets tested */
test('opens on a dead or broken connection, and picks up a new version', {}, async t => {
  let mode = 'ok', ver = '';
  const srv = http.createServer((q, r) => {
    const u = q.url.split('?')[0], page = u === '/' || u === '/index.html', f = path.join(ROOT, page ? 'index.html' : path.basename(u)); if (mode === 'dead') return; if (mode === 'broken' && page) { r.statusCode = 500; return r.end('server error page'); }
    if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } let b = fs.readFileSync(f); if (ver && page) b = String(b).replace(/<title>[^<]*/, '$&' + ver); if (ver && u === '/sw.js') b = b + '\n// ' + ver;
    r.setHeader('content-type', TYPE[path.extname(f)] || 'text/plain'); r.setHeader('cache-control', 'no-store'); r.end(b);
  });
  await new Promise(ok => srv.listen(0, ok));
  const url = 'http://localhost:' + srv.address().port + '/', own = await launch(), p = await own.newPage(); /* its own browser: a service worker next to a page with a fake clock can crash Chrome */
  const open = async () => { const at = Date.now(); await p.goto(url, {waitUntil:'commit', timeout:12000}); await p.waitForSelector('.hhero h1', {timeout:12000}); return Date.now() - at; };
  try {
    await open(); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1000); await open();
    mode = 'dead'; const ms = await open(); t.assert.ok(ms < 6000, 'took ' + ms + ' ms with no signal'); mode = 'broken'; srv.closeAllConnections(); /* a real one times out */ await open(); t.assert.doesNotMatch(await p.title(), /error/);
    mode = 'ok'; ver = ' new'; await open(); await p.waitForFunction(() => /new version/i.test(document.querySelector('#toast').innerText), null, {timeout:12000}); await Promise.all([p.waitForNavigation(), p.click('#toastBtn')]); t.assert.match(await p.title(), / new$/);
  } finally { await own.close(); srv.closeAllConnections(); srv.close(); }
});
