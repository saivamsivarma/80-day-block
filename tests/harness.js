/* Opens index.html in a phone-sized Chrome with a fake clock and made-up data, and checks what the app does.
   Nothing here touches your real log, your phone or Supabase: every request that isn't a file from this folder is refused. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const L = (ex, w, r, o) => Object.assign({ex, w, r}, o || {});
const rep = (ex, w, rs) => rs.map(r => L(ex, w, r));

/* Invented training history: four weeks before the plan starts on Sat Dec 19, 2026, then its first three days */
function sample(){
  const days = {}, put = (k, o) => { days[k] = Object.assign({lifts:[], u:1}, o); if (o.bw) days[k].bw = Math.round(o.bw * 10) / 10; };
  const push = a => [].concat(rep('DB lateral raise', 15 + a, [15, 14, 12, 12]), rep('Seated DB shoulder press', 45 + a, [10, 9, 8]), rep('Incline machine press', 110 + a * 2, [8, 7, 6]), rep('Flat machine chest press', 130, [10, 9]), rep('Machine preacher curl', 60, [10, 9, 8]), rep('Hammer curl', 30, [12, 10]));
  const legs = a => [].concat(rep('Hack squat', 180 + a * 2, [10, 9, 8]), rep('RDL', 155 + a, [10, 10, 8]), rep('Leg extension', 120, [12, 11]), rep('Seated leg curl', 110, [12, 11, 10]), rep('Standing calf raise', 160, [15, 14, 12]), rep('Hanging leg raise', 0, [12, 11, 10]), rep('Ab wheel rollout', 0, [10, 9, 8]));
  const pull = a => [].concat(rep('Pull-up', 0, [8, 7, 6]), rep('Wide grip lat pulldown', 120 + a, [12, 10, 9]), rep('Chest-supported row', 90, [10, 10, 9]), rep('Rear delt fly', 70, [15, 14, 12]), rep('Overhead cable triceps extension', 45, [12, 11, 10]));
  ['2026-11-21', '2026-11-28', '2026-12-05', '2026-12-12'].forEach((k, i) => put(k, {lifts:push(i * 2.5), dur:56, bw:72.4 - i * .3}));
  ['2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13'].forEach((k, i) => put(k, {lifts:legs(i * 5), dur:63, bw:72.3 - i * .3}));
  ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'].forEach((k, i) => put(k, {lifts:pull(i * 2.5), dur:58, bw:72.4 - i * .3}));
  ['2026-11-25', '2026-12-02', '2026-12-09', '2026-12-16'].forEach((k, i) => put(k, {run:{dist:2 + i * .25, sec:Math.round((2 + i * .25) * (800 - i * 10)), eff:3}}));
  ['2026-11-27', '2026-12-04', '2026-12-11', '2026-12-18'].forEach((k, i) => put(k, {run:{dist:1.5, sec:1130 - i * 12, eff:4}}));
  put('2026-12-19', {lifts:push(10), dur:55, gymIn:'09:10', gOut:'10:05', bw:71.1, pr:148, so:2});
  put('2026-12-20', {lifts:legs(20), dur:64, gymIn:'10:00', gOut:'11:04', bw:71.0, pr:155, so:2});
  put('2026-12-21', {lifts:pull(10), dur:58, gymIn:'17:40', gOut:'18:38', bw:70.9, pr:90, so:3});
  return {version:7, settings:{u:1, start:'2026-12-19', units:{lift:'lb', dist:'mi', body:'kg'}, goal:70, deload:6, ov:{}, rest:120, autoRest:true, notify:false, exset:{}, program:null, pv:20, protein:150, ramp:'', race:'', k5:'', preset:4, season:'half'}, days};
}

const list = [];
/* test('what should be true', {now, w, h, theme, settings, days, empty}, async t => { … }) */
const test = (name, opt, fn) => list.push({name, opt, fn});

async function run(browser, {name, opt, fn}){
  const o = Object.assign({now:'2026-12-22T07:00:00-08:00', w:390, h:844, theme:'light'}, opt), errors = [];
  const ctx = await browser.newContext({viewport:{width:o.w, height:o.h}, hasTouch:true, isMobile:true, colorScheme:o.theme, timezoneId:'America/Los_Angeles', serviceWorkers:'block'});
  try {
    const page = await ctx.newPage(); page.setDefaultTimeout(4000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== 'https://blocks.test') return r.request().url().includes('fonts.googleapis') ? r.fulfill({contentType:'text/css', body:''}) : r.abort(); const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : path.normalize(u.pathname)); return fs.existsSync(f) ? r.fulfill({path:f}) : r.fulfill({status:404, body:''}); });
    await page.clock.install({time:new Date(o.now)});
    const doc = sample(); Object.assign(doc.settings, o.settings); Object.assign(doc.days, o.days);
    if (!o.empty) await page.addInitScript(d => { if (!localStorage.getItem('blocks.v2')) localStorage.setItem('blocks.v2', JSON.stringify(d)); }, doc);
    await page.addInitScript(() => { window.__said = []; if (window.speechSynthesis) speechSynthesis.speak = u => window.__said.push(u.text); });
    const start = async () => { await page.clock.runFor(600); if (!o.home) await page.evaluate(() => { if (view === 'home') setView('today'); }); }; /* the app opens on Home; most tests are about Today */
    await page.goto('https://blocks.test/'); await start();
    const t = {
      page, assert, doc,
      wait:ms => page.clock.runFor(ms), jump:ms => page.clock.fastForward(ms),
      js:(f, a) => page.evaluate(f, a), tap:async q => { await page.click(q); await page.clock.runFor(350); },
      text:q => page.$eval(q, e => e.hidden ? '' : e.innerText.trim().replace(/\s*\n+\s*/g, ' / ')).catch(() => ''),
      tab:async v => { await page.click('.tab[data-view=' + v + ']'); await page.clock.runFor(350); },
      day:k => page.evaluate(k => data.days[k] || null, k), plan:k => page.evaluate(k => { const p = planFor(parseKey(k)); return {title:p.title, dist:p.run ? p.run.dist : 0, kind:p.run ? p.run.kind : '', sets:p.ex.reduce((a, e) => a + e.s, 0)}; }, k),
      quiet:() => page.evaluate(() => { delete timers.rest; tfOpen = false; renderTimer(); renderGym(); }),
      reload:async () => { await page.reload(); await start(); }
    };
    await fn(t); assert.deepStrictEqual(errors, [], 'the page threw an error');
  } finally { await ctx.close(); }
}
const launch = () => chromium.launch(Object.assign({args:['--no-sandbox']}, process.env.CHROME ? {executablePath:process.env.CHROME} : {}));
module.exports = {test, list, run, sample, L, rep, launch};
