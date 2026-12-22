const {test, rep} = require('./harness');
const bw = (from, perWeek) => { const o = {}; for (let i = 0; i < 28; i++) { const d = new Date(Date.UTC(2026, 11, 22 - i)); o[d.toISOString().slice(0, 10)] = Math.round((from + perWeek * i / 7) * 100) / 100; } return o; };
const weigh = (t, m) => t.js(m => { for (const [k, v] of Object.entries(m)) (data.days[k] || (data.days[k] = {lifts:[], u:1})).bw = v; save(); }, m);

test('Progress opens as one short list and remembers what you open', {}, async t => {
  await t.tab('prog'); t.assert.ok(await t.js(() => document.documentElement.scrollHeight) <= 900); t.assert.strictEqual((await t.page.$$('#v-prog .pfb:not([hidden])')).length, 0);
  for (const id of ['pRace', 'pnBw', 'pnPro', 'pnRun', 'pnVol', 'pnRec']) { t.assert.ok((await t.text('#' + id + 'S')).length > 5, id); await t.tap('[data-pfold=' + id + ']'); t.assert.ok(await t.js(id => $('#' + id + 'B').offsetHeight, id) > 60, id); await t.tap('[data-pfold=' + id + ']'); }
  await t.tap('#pSum [data-to=pnBw]'); t.assert.strictEqual(await t.js(() => $('#pnBwB').hidden), false); await t.reload(); await t.tab('prog'); t.assert.strictEqual(await t.js(() => $('#pnBwB').hidden), false); t.assert.ok(await t.js(() => $('#pnBw svg.bwchart').getBoundingClientRect().width) > 250);
});
test('weeks to goal use how fast you are really losing', {}, async t => {
  await weigh(t, bw(71, 0.38)); await t.tab('prog'); t.assert.match(await t.text('#pnBwS'), /^1\.\d kg to go, about 3 weeks$/); await t.tap('[data-pfold=pnBw]'); t.assert.match(await t.text('#pnBw'), /about 3 weeks to go/);
  await weigh(t, bw(71.6, 0.5)); await t.tab('today'); await t.tab('prog'); t.assert.match(await t.text('#pnBwS'), /about 4 weeks$/);
});
test('an easy run does not stand in for the long run', {now:'2026-12-23T07:00:00-08:00', days:{'2026-12-22':{lifts:[], run:{dist:1.5, sec:1200}, u:1}}}, async t => {
  const ran = () => t.js(() => raceWeeks(seasonRaces()[0])[0].ran); t.assert.strictEqual(await ran(), 0); await t.js(() => saveRun({dist:2, sec:1600})); t.assert.strictEqual(await ran(), 2, 'a short long run still counts as what you ran');
  await t.js(() => { data.days['2026-12-23'] = {lifts:[], u:1}; data.days['2026-12-22'].run = {dist:3, sec:2400}; save(); }); t.assert.strictEqual(await ran(), 3, 'going long on another day counts');
});
test('one wording for reps left in the tank', {}, async t => {
  await t.js(() => { cur = parseKey('2026-12-26'); renderToday(); gymActivate('DB lateral raise', blankRec()); renderGym(); }); await t.wait(300); t.assert.doesNotMatch(await t.js(() => document.body.innerText), /\bRIR\b/); t.assert.match(await t.text('.excard.active'), /Reps left in the tank\?/);
  await t.tap('.rirseg [data-v="2"]'); await t.tap('.excard.active [data-gact=add]'); await t.quiet(); t.assert.match(await t.text('.excard.active'), /2 left/); t.assert.strictEqual((await t.day('2026-12-26')).lifts[0].rir, 2);
});
test('an old session opens from the lift history', {}, async t => {
  await t.tab('prog'); await t.tap('[data-pfold=pnRec]'); await t.js(() => { recAll = true; renderProgress(); }); await t.tap('#pRec [data-hist="Hack squat"]'); await t.tap('[data-goday="2026-12-06"]');
  t.assert.strictEqual(await t.js(() => [key(cur), view, $('.sheet:not([hidden])') ? 1 : 0].join()), '2026-12-06,today,0'); t.assert.match(await t.text('.excard.active'), /^Hack squat/);
});
test('one alert switch, which says when it works', {}, async t => {
  await t.js(() => { setView('set'); [...document.querySelectorAll('#v-set button')].find(x => /^Rest timer/.test(x.innerText.trim())).click(); }); await t.wait(400); t.assert.strictEqual((await t.page.$$('#swNotify, #swLock')).length, 0); t.assert.strictEqual((await t.page.$$('#swAlert')).length, 1);
  await t.js(() => { S().notify = true; saveSettings(); renderSettings(); }); t.assert.match(await t.js(() => $('#v-set').innerText), /still open in the background[\s\S]*turn on Cloud sync first/); await t.tap('#swAlert'); t.assert.strictEqual(await t.js(() => S().notify), false);
});
test('more chest and back sets: add with one tap, undo with another', {}, async t => {
  const was = await t.js(() => JSON.stringify(program())); await t.tab('prog'); await t.tap('[data-pfold=pnVol]'); t.assert.match(await t.text('#pBoost'), /Chest 5 → 9, Back 9 → 12/); await t.tap('[data-boost=add]'); t.assert.strictEqual(await t.text('#pBoost'), '');
  t.assert.strictEqual((await t.plan('2026-12-29')).sets, 3); t.assert.strictEqual((await t.plan('2027-01-02')).sets, 18); t.assert.strictEqual((await t.plan('2027-04-16')).sets, 0, 'none two days before a key race'); t.assert.strictEqual((await t.plan('2027-04-20')).sets, 0, 'none two days after');
  t.assert.strictEqual(await t.js(() => weekStats(0).lt), 3, 'a run day is still a run day'); await t.tab('today'); t.assert.ok(await t.js(() => $('#secRun').getBoundingClientRect().top < $('#secLift').getBoundingClientRect().top), 'run comes first'); await t.js(() => saveRun({dist:1.5, sec:1200})); await t.wait(300); t.assert.match(await t.text('#tNext'), /Incline machine press/);
  await t.js(() => { cur = addDays(TODAY, 4); renderToday(); }); t.assert.ok(await t.js(() => $('#secRun').hidden || $('#secLift').getBoundingClientRect().top < $('#secRun').getBoundingClientRect().top)); await t.tap('#toast button'); t.assert.strictEqual(await t.js(() => JSON.stringify(program())), was);
});
test('more chest and back sets: no thanks means no', {}, async t => { await t.tab('prog'); await t.tap('[data-pfold=pnVol]'); await t.tap('[data-boost=no]'); await t.reload(); await t.tab('prog'); t.assert.strictEqual(await t.text('#pBoost'), ''); t.assert.doesNotMatch(await t.text('#pnVolS'), /Suggestion/); });
test('more chest and back sets: a day that is already full is left alone', {}, async t => {
  await t.js(() => { const P = JSON.parse(JSON.stringify(program())); P[3].ex = [{n:'DB lateral raise', s:3, r:'12–20'}, {n:'Cable crunch', s:3, r:'10–15'}]; S().program = P; saveSettings(); }); const o = await t.js(() => boost().out.map(x => [x.i, x.n, x.s || 0]));
  t.assert.ok(!o.some(x => x[0] === 3), JSON.stringify(o)); t.assert.strictEqual(o.filter(x => x[0] === 6).length, 2); t.assert.ok(o.filter(x => x[0] === 6).reduce((a, x) => a + x[2], 0) <= 8);
});
