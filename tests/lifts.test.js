const {test, rep, L} = require('./harness');

test('every exercise in the swap lists is filed under the right muscle', {}, async t => {
  t.assert.deepStrictEqual(await t.js(() => Object.entries(ALTS).flatMap(([m, l]) => l.filter(n => muscleOf(n) !== m))), []);
  t.assert.strictEqual(await t.js(() => muscleOf('Flat machine chest press')), 'Chest');
});
test('an added lift uses the reps your program gives it', {}, async t => {
  const got = await t.js(() => ['Cable lateral raise', 'DB lateral raise', 'Hammer curl', 'Face pull', 'Plank', 'Bench press', 'Zottman curl'].map(n => gymPlan(TODAY, {lifts:[], gx:[n]}).find(x => x.n === n).r));
  const own = await t.js(() => program().flatMap(p => p.ex).filter(e => ['DB lateral raise', 'Hammer curl'].includes(e.n)).map(e => e.r));
  t.assert.strictEqual(got[1], own[0]); t.assert.strictEqual(got[2], own[1]); t.assert.deepStrictEqual(got.slice(3), ['12–20', '30–60 s', '6–10', '10–15']); t.assert.notStrictEqual(got[0], '8–12');
});
test('add a lift on a run day: search, pick, log', {}, async t => {
  await t.tap('[data-extra=secLift]'); await t.page.fill('#gAddNew', 'cable crunchs'); t.assert.match(await t.text('#gAddList'), /Cable crunch/);
  await t.tap('#gAddList button >> nth=0'); await t.page.fill('#gW', '60'); await t.tap('.excard.active [data-gact=add]');
  const d = await t.day('2026-12-22'); t.assert.strictEqual(d.lifts.length, 1); t.assert.strictEqual(d.lifts[0].ex, 'Cable crunch'); t.assert.ok(d.lifts[0].r > 0);
});
test('a brand-new exercise has its own Add button', {}, async t => {
  await t.tap('[data-extra=secLift]'); await t.page.fill('#gAddNew', 'Zercher carry'); await t.tap('#gAddList .new'); t.assert.match(await t.text('.excard.active .exname'), /Zercher carry/);
});
const extras = async t => { await t.js(() => { for (const [n, w, r] of [['Cable lateral raise', 15, 15], ['Cable crunch', 60, 15]]) { gymAddExercise(n); for (let i = 0; i < 2; i++) { gW = String(w); gR = String(r); gymAddSet(); } } }); await t.quiet(); };
test('extra lifts never make a day look unfinished', {}, async t => {
  await extras(t); await t.js(() => saveRun({dist:1.5, sec:1200})); await t.js(() => { rec(TODAY).rec = {0:true}; save(); });
  t.assert.strictEqual(await t.text('#liftMeta'), '4 sets'); t.assert.match(await t.js(() => dayBlock(TODAY).cls), /done/);
  await t.tab('week'); const row = await t.page.$$eval('#wkList li', a => a[3].innerText.replace(/\n+/g, ' ')); t.assert.match(row, /4 sets/); t.assert.doesNotMatch(row, /of \d+ sets/);
});
test('missing planned sets still show as missing, even with extras', {now:'2026-12-26T09:00:00-08:00'}, async t => {
  await extras(t); const s = await t.js(() => liftStatus(TODAY)); t.assert.strictEqual(s.done, 4); t.assert.strictEqual(s.fin, false); t.assert.ok(s.tgt > s.done);
});
test('keep added lifts on that weekday, and undo it', {}, async t => {
  await extras(t); t.assert.match(await t.text('.gkeep'), /Keep on Tuesdays/); await t.tap('[data-gact=keep]');
  t.assert.deepStrictEqual(await t.js(() => planFor(parseKey('2026-12-29')).ex.map(e => e.n + ' ' + e.s)), ['Cable lateral raise 2', 'Cable crunch 2']);
  t.assert.strictEqual((await t.plan('2026-12-29')).kind, 'Easy run'); t.assert.strictEqual(await t.text('.gkeep'), ''); t.assert.strictEqual((await t.plan('2026-12-30')).sets, 0);
  await t.tap('#toastBtn'); t.assert.strictEqual((await t.plan('2026-12-29')).sets, 0); t.assert.strictEqual(await t.js(() => S().program), null);
});
test('a workout nobody finished ends at its last set', {now:'2026-12-22T07:00:00-08:00'}, async t => {
  await extras(t); await t.jump(20 * 60000); await t.js(() => { gW = '60'; gR = '12'; gymAddSet(); }); await t.quiet(); await t.jump(50 * 60000); await t.wait(1000);
  t.assert.ok(!(await t.day('2026-12-22')).gOut, 'still open 50 minutes later'); await t.jump(12 * 60000); await t.wait(31000);
  const d = await t.day('2026-12-22'); t.assert.strictEqual(d.dur, 20); t.assert.strictEqual(d.ga, true);
  await t.jump(3 * 3600000); await t.js(() => { gW = '60'; gR = '12'; gymAddSet(); }); await t.quiet(); await t.jump(5 * 60000); await t.wait(500); await t.tap('[data-gact=finish]');
  const e = await t.day('2026-12-22'); t.assert.ok(Math.abs(e.dur - 25) <= 1, 'carries on from 20 minutes, got ' + e.dur); t.assert.ok(!e.ga);
});
test('an auto-ended workout does not count missing sets as done', {now:'2026-12-26T09:00:00-08:00'}, async t => {
  await t.js(() => { gymActivate('DB lateral raise', rec(cur)); renderGym(); gW = '25'; gR = '12'; gymAddSet(); }); await t.quiet(); await t.jump(2 * 3600000); await t.wait(31000);
  t.assert.strictEqual((await t.day('2026-12-26')).ga, true); t.assert.strictEqual(await t.js(() => liftStatus(TODAY).fin), false);
});
test('"Start workout" with no sets clears itself after a few hours', {now:'2026-12-26T09:00:00-08:00'}, async t => {
  await t.tap('[data-gact=start]'); await t.jump(4 * 3600000); await t.wait(31000); t.assert.ok(!(await t.day('2026-12-26')).gymIn);
});

/* suggested weights */
const say = (sets, lo, hi, before) => async t => t.js(([sets, lo, hi, before]) => { const put = (k, l) => { data.days[k] = {lifts:l.map(([w, r, q]) => Object.assign({ex:'Test press', w, r}, q == null ? {} : {rir:q})), u:1}; }; if (before) put('2026-12-08', before); put('2026-12-15', sets); return [0, 1, 2].map(i => { const s = suggest('Test press', {lo, hi, sec:false}, i); return s.w + '×' + s.r + ' ' + s.why; }); }, [sets, lo, hi, before]);
const T3 = (w, r, q) => [[w, r], [w, r], [w, r, q]];
for (const [name, args, want] of [
  ['one more rep when short of the top', [[[130, 10], [130, 9], [130, 8]], 8, 10], ['130×10 match', '130×10 rep', '130×8 match']],
  ['go up after hitting every rep', [T3(130, 10), 8, 10], ['135×8 up']],
  ['go up early with plenty left', [[[130, 9, 4], [130, 9, 4], [130, 9, 3]], 8, 10], ['135×8 easy']],
  ['hold when the last set was all you had and the jump is big', [T3(25, 12, 0), 10, 12], ['25×12 limit']],
  ['but never hold twice', [T3(25, 12, 0), 10, 12, T3(25, 12)], ['30×10 up']],
  ['start from where the weight settled', [[[130, 10, 4], [135, 9], [135, 9]], 8, 10], ['135×10 rep']]
]) test('weights: ' + name, {}, async t => { const got = await say(...args)(t); t.assert.deepStrictEqual(got.slice(0, want.length), want); });
test('weights: the next set moves with "Reps left in the tank?"', {}, async t => {
  const f = (w, r, q) => t.js(([w, r, q]) => { const y = readTank({ex:'Test press', w, r, rir:q}, {lo:8, hi:10, sec:false}); return y ? y.w + ' ' + y.why : 'same'; }, [w, r, q]);
  t.assert.strictEqual(await f(130, 10, 4), '135 spare'); t.assert.strictEqual(await f(130, 10, 2), 'same'); t.assert.strictEqual(await f(130, 6, 0), '120 spent'); t.assert.strictEqual(await f(130, 8, 0), 'same');
});
