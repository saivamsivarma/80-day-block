const {test} = require('./harness');

test('opening the app changes nothing you logged', {}, async t => { const strip = d => Object.fromEntries(Object.entries(d).map(([k, v]) => { const x = Object.assign({}, v); delete x.u; return [k, x]; })); t.assert.deepStrictEqual(strip(await t.js(() => data.days)), strip(t.doc.days)); });
test('new fields survive a save, a backup and a restore', {settings:{off:[{a:'2026-12-26', b:'2026-12-28', w:'sick', p:{'2026-12-29':null, '2026-12-30':4}}], ezr:'2026-12-25', shoes:[{id:'sa1', n:'Pair', m0:12.5}, {id:'sb2', n:'Old', m0:400, out:true}], shoe:'sa1'}, days:{'2026-12-22':{lifts:[{ex:'Cable crunch', w:60, r:15}], gymIn:'07:00', gOut:'07:20', gl:'07:20', ga:true, dur:20, run:{dist:1.5, sec:1200, hurt:['shin', 'hip'], shoe:'sa1'}, u:5}}}, async t => {
  const a = await t.js(() => { const c = clean(JSON.parse(JSON.stringify(data))); return {off:c.settings.off, ezr:c.settings.ezr, shoes:c.settings.shoes, shoe:c.settings.shoe, d:c.days['2026-12-22']}; });
  t.assert.deepStrictEqual(a, {off:t.doc.settings.off, ezr:'2026-12-25', shoes:t.doc.settings.shoes, shoe:'sa1', d:t.doc.days['2026-12-22']});
});
test('damaged data is dropped, not fatal', {settings:{off:[{a:'x', b:3}, null, {a:'2026-12-28', b:'2026-12-20'}], shoes:[{id:'BAD ID', n:'x'}, 5], shoe:'nope', ezr:'soon'}, days:{'2026-12-22':{lifts:[{ex:'', r:1}, {ex:'Curl', r:-2}], run:{dist:2, sec:900, hurt:['tail'], shoe:'<img>'}, ga:'yes', gl:'99:99', u:1}}}, async t => {
  t.assert.deepStrictEqual(await t.js(() => [S().off, S().shoes, S().shoe, S().ezr].map(x => x === undefined)), [true, true, true, true]); t.assert.deepStrictEqual((await t.day('2026-12-22')).run, {dist:2, sec:900, hurt:[]});
});
test('erase, then undo', {}, async t => { const n = await t.js(() => Object.keys(data.days).length); await t.js(() => { keepPrev(); replaceAll(blankDoc()); save(); }); t.assert.strictEqual(await t.js(() => Object.keys(data.days).length), 0); await t.js(() => undoPrev()); t.assert.strictEqual(await t.js(() => Object.keys(data.days).length), n); });
test('protein: bars, average and the tile that opens it', {}, async t => {
  await t.tab('prog'); await t.tap('[data-pfold=pnPro]'); t.assert.match(await t.text('#pnPro'), /1\/3 \/ logged days at goal \/ 131 g/); t.assert.strictEqual((await t.page.$$('#pPro [data-pro]')).length, 14); await t.tap('[data-pro="2026-12-20"]'); t.assert.match(await t.text('.prosay'), /Sun, Dec 20 155 g, goal hit/); t.assert.strictEqual(await t.page.$eval('#pSum [data-to=pnPro]', b => b.innerText.includes('Protein')), true);
});
test('a first-time user sees no errors on any page', {empty:true, now:'2026-12-19T08:00:00-08:00'}, async t => { for (const v of ['week', 'prog', 'set', 'today']) await t.tab(v); });
