const {test} = require('./harness');
const titles = (t, a, n) => t.js(([a, n]) => Array.from({length:n}, (_, i) => planFor(addDays(parseKey(a), i)).title.split(' · ')[0]), [a, n]);
const off = (a, b, w) => ({off:[{a, b, w:w || 'travel', p:{}}]});

test('the default week, in order', {}, async t => t.assert.deepStrictEqual(await titles(t, '2026-12-19', 7), ['Push', 'Legs & Abs', 'Pull', 'Easy run', 'Long run', 'Rest', 'Interval run']));
test('swap two days, undo, restore', {}, async t => {
  await t.tab('week'); await t.tap('#wkMove'); await t.tap('[data-sw="2026-12-23"]'); await t.tap('[data-sw="2026-12-24"]'); t.assert.deepStrictEqual(await titles(t, '2026-12-23', 2), ['Rest', 'Long run']);
  await t.tap('#toastBtn'); t.assert.deepStrictEqual(await t.js(() => S().ov), {});
});
test('logged days and race days cannot be moved', {now:'2027-04-18T06:00:00-07:00'}, async t => { await t.tab('week'); await t.tap('#wkMove'); t.assert.ok(await t.page.$eval('[data-sw="2027-04-18"]', b => b.disabled)); });
test('time off: the week picks up where it stopped', {}, async t => {
  await t.tap('#toolOff'); await t.page.fill('#offA', '2026-12-22'); await t.page.dispatchEvent('#offA', 'change'); await t.page.fill('#offB', '2026-12-23'); await t.page.dispatchEvent('#offB', 'change');
  const x = await t.text('#offBox'); t.assert.match(x, /2 days off/); t.assert.match(x, /Back Thu, Dec 24 with Easy run/); t.assert.match(x, /Dropped: Interval run/); t.assert.match(x, /right where you left off/);
  t.assert.deepStrictEqual(await titles(t, '2026-12-22', 4), ['Easy run', 'Long run', 'Rest', 'Interval run'], 'nothing changes before you save');
  await t.tap('[data-offgo="1"]'); t.assert.deepStrictEqual(await titles(t, '2026-12-22', 5), ['Time off', 'Time off', 'Easy run', 'Long run', 'Push']); t.assert.match(await t.text('#tFocus'), /Travel\. Back Thu, Dec 24 with Easy run/);
  await t.reload(); t.assert.deepStrictEqual(await titles(t, '2026-12-22', 4), ['Time off', 'Time off', 'Easy run', 'Long run']);
});
test('time off: undo puts everything back', {}, async t => { await t.tap('#toolOff'); await t.tap('[data-offgo="1"]'); await t.tap('#toastBtn'); t.assert.deepStrictEqual(await titles(t, '2026-12-22', 4), ['Easy run', 'Long run', 'Rest', 'Interval run']); t.assert.strictEqual(await t.js(() => S().off === undefined && Object.keys(S().ov).length), 0); });
test('time off on a rest day costs nothing', {}, async t => { const r = await t.js(() => tryOff({a:'2026-12-24', b:'2026-12-24', w:'busy', old:null})); t.assert.deepStrictEqual(r.lost, []); t.assert.deepStrictEqual(r.ov, {}); });
test('time off: back early gives today its session back', {settings:off('2026-12-22', '2026-12-27'), now:'2026-12-24T08:00:00-08:00'}, async t => {
  t.assert.match(await t.text('#tTitle'), /Time off/); await t.tap('#toolOff'); await t.tap('[data-offgo=end]'); t.assert.match(await t.text('#toast'), /Welcome back\. Today is Easy run/); t.assert.deepStrictEqual(await titles(t, '2026-12-23', 3), ['Time off', 'Easy run', 'Long run']);
});
test('a week off: easier runs, no hard run, lighter weights once', {settings:off('2026-12-26', '2027-01-01'), now:'2027-01-02T08:00:00-08:00'}, async t => {
  const full = await t.js(() => { const o = S().off; delete S().off; const r = [4, 6].map(i => planFor(addDays(TODAY, i)).run.dist); S().off = o; return r; }), back = await Promise.all(['2027-01-06', '2027-01-08', '2027-01-15'].map(k => t.plan(k)));
  t.assert.ok(back[0].dist < full[0] && back[0].dist >= full[0] * 0.7); t.assert.strictEqual(back[1].kind, 'Easy run'); t.assert.strictEqual(back[2].kind, 'Intervals');
  t.assert.match(await t.text('#tNote'), /10% lighter/); t.assert.match(await t.text('#secLift'), /About 10% lighter: first time back/);
  const w = await t.js(() => { const a = suggest('Flat machine chest press', {lo:8, hi:10, sec:false}, 0); data.days['2027-01-02'] = {lifts:[1, 2].map(() => ({ex:'Flat machine chest press', w:a.w, r:9})), u:1}; const c = cur; cur = parseKey('2027-01-09'); const b = suggest('Flat machine chest press', {lo:8, hi:10, sec:false}, 0); cur = c; return [a.w, b.w, b.why]; }); t.assert.deepStrictEqual(w, [115, 130, 'full']);
});
test('longer breaks get a longer way back, and being ill counts for more', {}, async t => t.assert.deepStrictEqual(await t.js(() => [['2026-12-22', '2026-12-24', 'busy'], ['2026-12-22', '2026-12-24', 'sick'], ['2026-12-22', '2027-01-04', 'busy'], ['2026-12-22', '2027-01-20', 'busy']].map(([a, b, w]) => { const p = backPlan({a, b, w}); return p ? p.m.length : 0; })), [0, 1, 2, 3]));
test('time off: races stay, bad dates are refused', {}, async t => {
  t.assert.match(await t.js(() => offBad({a:'2026-12-20', b:'2026-12-23', old:null})), /You logged Legs/); t.assert.match(await t.js(() => offBad({a:'2026-12-25', b:'2026-12-23', old:null})), /before the first/); t.assert.match(await t.js(() => offBad({a:'2026-12-25', b:'2027-06-23', old:null})), /60 days/);
  await t.js(() => { S().off = [{a:'2027-04-15', b:'2027-04-20', w:'busy', p:{}}]; }); t.assert.strictEqual((await t.plan('2027-04-18')).kind, 'Race'); t.assert.strictEqual((await t.plan('2027-04-17')).title, 'Time off');
});
test('time off never counts as missed', {settings:off('2026-12-22', '2026-12-23'), now:'2026-12-24T08:00:00-08:00'}, async t => { t.assert.strictEqual(await t.text('#tMiss'), ''); t.assert.match(await t.text('#tStreak'), /^3 sessions in a row/); });
test('this week is held against the same days last week', {days:{'2026-12-22':{lifts:[], run:{dist:1.5, sec:1200}, u:1}}}, async t => {
  await t.tab('week'); t.assert.match(await t.text('#wkCmp'), /last week up to Tuesday/); t.assert.match(await t.text('#wkTot'), /^3\/3 \/ lifts \/ same .* mi run \/ \+1\.5 .* sets \/ same$/);
  await t.tap('#wkNext'); t.assert.strictEqual(await t.text('#wkCmp'), ''); await t.tap('#wkPrev'); await t.tap('#wkPrev'); t.assert.match(await t.text('#wkCmp'), /the week before/);
});
test('Month view reaches the last race', {}, async t => { await t.tab('week'); await t.tap('[data-wm=month]'); for (let i = 0; i < 12 && !await t.page.$eval('#wkNext', b => b.disabled); i++) await t.page.click('#wkNext'); t.assert.match(await t.text('#wkTitle'), /September 2027/); });
