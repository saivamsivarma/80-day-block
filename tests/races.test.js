const {test} = require('./harness');
/* Every day of the season with this setup: what is wrong with it, if anything */
const sweep = t => t.js(() => {
  const bad = [], from = START(), end = addDays(from, 330);
  for (let d = from; d < end; d = addDays(d, 1)) { const p = planFor(d), k = key(d); if (!p || !p.title) { bad.push(k + ' no plan'); continue; } if (p.run) { if (!(p.run.dist > 0) || p.run.dist > 27) bad.push(k + ' distance ' + p.run.dist); if (/undefined|NaN/.test(p.run.note + p.title + (p.focus || ''))) bad.push(k + ' text'); const g = runTarget(p.run, d, p.title); if (g && !(g.time > 0)) bad.push(k + ' target'); } const r = seasonRaces().find(r => r.d === k); if (r && (p.run || {}).dist !== r.mi && r.mi !== 0) bad.push(k + ' race is ' + (p.run || {}).dist); }
  return bad;
});
const goal = async t => { await t.tab('set'); await t.js(() => [...document.querySelectorAll('#v-set button')].find(x => /^Run goal/.test(x.innerText.trim())).click()); await t.wait(400); };
const save = t => t.tap('[data-rs=save]');

test('your own run replaces the race plan, and the plan comes back', {}, async t => {
  const was = await t.plan('2027-02-02'); await t.js(() => { setView('set'); openEditor(3); }); await t.wait(300); t.assert.match(await t.text('.runwk'), /^This week: easy run, 1.5 mi/);
  await t.tap('[data-runby=own]'); await t.page.fill('[data-pr=dist]', '2.2'); await t.page.dispatchEvent('[data-pr=dist]', 'change'); await t.reload();
  for (const k of ['2026-12-22', '2027-02-02', '2027-04-13']) t.assert.strictEqual((await t.plan(k)).dist, 2.2, k); t.assert.notStrictEqual((await t.plan('2027-02-03')).dist, 2.2);
  await t.js(() => { setView('set'); openEditor(3); }); await t.wait(300); await t.tap('[data-runby=plan]'); t.assert.deepStrictEqual(await t.plan('2027-02-02'), was);
});
test('a run day can be turned into no run', {}, async t => {
  await t.js(() => { setView('set'); openEditor(6); }); await t.wait(300); await t.tap('[data-runby=own]'); await t.page.selectOption('[data-pr=kind]', ''); await t.wait(300); t.assert.strictEqual((await t.plan('2027-01-01')).dist, 0);
  for (const v of ['today', 'week', 'prog']) await t.tab(v); await t.js(() => { setView('set'); openEditor(6); }); await t.wait(300); t.assert.strictEqual(await t.page.$eval('[data-runby=own]', e => e.getAttribute('aria-pressed')), 'true'); await t.tap('[data-runby=plan]'); t.assert.ok((await t.plan('2027-01-01')).dist > 0);
});
test('races: nothing edited means nothing changed', {}, async t => { t.assert.deepStrictEqual(await sweep(t), []); t.assert.strictEqual(await t.js(() => seasonRaces().length), 6); t.assert.deepStrictEqual(await t.js(() => [S().rx, S().ra].map(x => x === undefined)), [true, true]); });
test('races: skip one, and its easy weeks turn back into training', {}, async t => {
  const was = await t.plan('2027-04-14'); await goal(t); await t.tap('[data-re="2027-04-18"]'); await t.tap('[data-rs=skip]'); await t.reload();
  t.assert.strictEqual(await t.js(() => seasonRaces().length), 5); t.assert.ok((await t.plan('2027-04-14')).dist > was.dist, 'long run is back'); t.assert.notStrictEqual((await t.plan('2027-04-18')).kind, 'Race'); t.assert.deepStrictEqual(await sweep(t), []);
  t.assert.match(await t.js(() => { setView('prog'); return $('#pRaceName').textContent; }), /Wicked|Napa|Yosemite/); await goal(t); await t.tap('[data-re="2027-04-18"]'); await t.tap('[data-rs=skip]'); t.assert.deepStrictEqual(await t.plan('2027-04-14'), was); t.assert.strictEqual(await t.js(() => S().rx === undefined), true);
});
test('races: skipping two in a row still leaves an easier week every month', {settings:{rx:{'2027-04-18':{x:true}, '2027-05-08':{x:true}}}}, async t => {
  const l = []; for (let i = 0; i < 6; i++) l.push((await t.plan(new Date(Date.UTC(2027, 3, 14 + i * 7)).toISOString().slice(0, 10))).dist); t.assert.deepStrictEqual(l, [7.5, 10, 10, 10, 7.5, 10]);
});
test('races: move one, with an easy week before and after the new date', {}, async t => {
  await goal(t); await t.tap('[data-re="2027-04-18"]'); await t.page.fill('#reD', '2027-05-01'); await save(t); t.assert.match(await t.text('#reBad'), /on that day already/); await t.page.fill('#reD', '2027-03-07'); await t.page.fill('#reT', '07:30'); await save(t); await t.reload();
  t.assert.strictEqual((await t.plan('2027-03-07')).kind, 'Race'); t.assert.notStrictEqual((await t.plan('2027-04-18')).kind, 'Race'); t.assert.strictEqual(await t.js(() => seasonRaces()[0].t), '7:30 AM');
  const [pre, post, far] = [await t.plan('2027-03-03'), await t.plan('2027-03-10'), await t.plan('2027-02-24')]; t.assert.ok(pre.dist < far.dist, 'shorter long run before: ' + pre.dist); t.assert.ok(post.dist <= 2, 'recovery after: ' + post.dist); t.assert.deepStrictEqual(await sweep(t), []);
});
test('races: your own goal time is used everywhere, and only for that distance', {settings:{season:'full'}}, async t => {
  await goal(t); await t.tap('[data-re="2027-08-22"]'); await t.page.fill('#reH', '4'); await t.page.fill('#reMi', '75'); await save(t); t.assert.match(await t.text('#reBad'), /59/); await t.page.fill('#reMi', '30'); await save(t); await t.reload();
  const time = () => t.js(() => { const d = parseKey('2027-08-22'), p = planFor(d); return Math.round(runTarget(p.run, d, p.title).time); }); t.assert.strictEqual(await time(), 16200); t.assert.match(await t.js(() => { openRacePlan(seasonRaces().find(r => r.id === '2027-08-22')); return $('#exBody').innerText.replace(/\n+/g, ' / '); }), /Your goal \/ 4:30/);
  await t.js(() => { closeExSheet(); S().season = 'half'; saveSettings(); }); t.assert.ok(await time() < 12000, 'half goes back to the training estimate');
});
test('races: add one, edit it, delete it', {}, async t => {
  await goal(t); await t.tap('[data-re=new]'); await save(t); t.assert.match(await t.text('#reBad'), /name/); await t.page.fill('#reN', 'Local 10K <b>'); await save(t); t.assert.match(await t.text('#reBad'), /distance/); await t.page.fill('#reM', '6.2'); await save(t); t.assert.match(await t.text('#reBad'), /date/);
  await t.page.fill('#reD', '2027-02-13'); await save(t); await t.reload(); t.assert.deepStrictEqual(await t.plan('2027-02-13').then(p => [p.kind, p.dist]), ['Race', 6.2]); t.assert.ok((await t.plan('2027-02-10')).dist <= 4); t.assert.deepStrictEqual(await sweep(t), []);
  await goal(t); t.assert.match(await t.text('#raceList'), /Local 10K <b>/); await t.tap('[data-re^=r]'); await t.page.fill('#reN', 'Park 10K'); await t.tap('#reA'); await save(t); t.assert.deepStrictEqual(await t.js(() => S().ra.map(r => [r.n, r.a])), [['Park 10K', 0]]);
  await t.tap('[data-re^=r]'); await t.tap('[data-rs=del]'); t.assert.strictEqual(await t.js(() => S().ra === undefined), true); await t.tap('#toast button'); t.assert.strictEqual(await t.js(() => S().ra.length), 1);
});
test('races: every one skipped still works on every page', {settings:{rx:Object.fromEntries(['2027-04-18', '2027-05-01', '2027-05-08', '2027-05-16', '2027-08-22', '2027-09-25'].map(k => [k, {x:true}]))}}, async t => {
  t.assert.strictEqual(await t.js(() => seasonRaces().length), 0); for (const v of ['today', 'week', 'prog', 'set']) await t.tab(v); for (const m of ['month', 'season']) await t.js(m => { setView('week'); wkMode = m; renderWeek(); }, m).catch(() => {}); t.assert.deepStrictEqual(await sweep(t), []); await goal(t); t.assert.match(await t.text('#raceList'), /Skipped/);
});
test('races: broken entries are dropped', {settings:{rx:{'2027-04-18':{d:'soon', t:5, g:-1}, nope:{x:true}}, ra:[{id:'r1', n:'', mi:3, d:'2027-01-02'}, {id:'r2', n:'OK', mi:3, d:'2027-01-02', g:'x', k:'odd'}, null]}}, async t => { t.assert.strictEqual(await t.js(() => S().rx === undefined), true); t.assert.deepStrictEqual(await t.js(() => S().ra), [{id:'r2', n:'OK', mi:3, d:'2027-01-02', a:0, k:'', t:''}]); });
test('races: any name you type shows as text on every screen', {now:'2027-02-10T07:00:00-08:00', settings:{ra:[{id:'r1', n:'<img src=x onerror=window.__x=1> & "Co"', mi:6.2, d:'2027-02-14', a:1, k:'', t:'8:00 AM'}]}}, async t => {
  const seen = []; const look = async (n, f) => { if (f) await t.js(f); await t.wait(400); const r = await t.js(() => [document.querySelectorAll('img[src=x]').length, window.__x || 0, document.body.innerText.includes('<img src=x')]); t.assert.deepStrictEqual(r.slice(0, 2), [0, 0], n); if (r[2]) seen.push(n); };
  await look('today'); for (const v of ['week', 'prog', 'set']) { await t.tab(v); await look(v); } await look('race open', () => { setView('prog'); pfSet('pRace', true); });
  for (const m of ['month', 'season']) await look(m, 'setView("week"); wkMode = "' + m + '"; renderWeek();'); await look('race plan', () => openRacePlan(seasonRaces()[0])); await look('edit', () => { closeExSheet(); openRaceEdit('r1'); });
  await look('race day', () => { closeExSheet(); wkMode = 'week'; TODAY = cur = parseKey('2027-02-14'); setView('today'); }); await look('race week', () => setView('week')); await look('timer', () => setView('today')); await t.tap('[data-ract=timer]'); await look('race mode'); t.assert.ok(seen.length >= 8, 'shown on: ' + seen.join(', '));
});
