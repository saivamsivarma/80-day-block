const {test} = require('./harness');
const ran = (dist, hurt) => ({lifts:[], run:Object.assign({dist, sec:dist * 780}, hurt ? {hurt} : {}), u:1});
const WED = '2026-12-23T07:00:00-08:00';

test('pause holds the clock and the cues, even across a restart', {now:WED}, async t => {
  await t.tap('[data-ract=timer]'); await t.wait(80000); await t.tap('#rfCtl [data-ract=pause]'); await t.jump(600000); await t.reload(); t.assert.match(await t.text('#rtEl'), /^1:2\d$/);
  await t.tap('#runBox [data-ract=resume]'); await t.wait(1000); t.assert.match(await t.text('#rtEl'), /^1:2\d$/); const c = await t.js(() => (cueList(timers.run)[0].at - Date.now()) / 1000); t.assert.ok(c > 90 && c < 101, 'first walk due in ' + c);
});
test('a discarded run can be brought back', {now:WED}, async t => { await t.tap('[data-ract=timer]'); await t.wait(5000); await t.tap('#rfCtl [data-ract=pause]'); await t.tap('#rfCtl [data-ract=discard]'); t.assert.strictEqual(await t.js(() => !!timers.run), false); await t.tap('#toastBtn'); t.assert.strictEqual(await t.js(() => !!timers.run), true); });
test('race mode: checkpoints, form and the saved result', {now:'2027-04-18T08:00:00-07:00'}, async t => {
  await t.tap('[data-ract=timer]'); t.assert.match(await t.text('#rfWord'), /Next: Mile 2/); const goal = await t.js(() => timers.run.race.cps.map(c => c[1])); await t.jump((goal[0] - 30) * 1000); await t.wait(500); await t.tap('#rfCtl [data-ract=cp]'); t.assert.match(await t.text('#rfLaps'), /0:(29|30) ahead at Mile 2/);
  await t.jump((goal[goal.length - 1] - goal[0]) * 1000); await t.wait(500); await t.tap('#rfCtl [data-ract=stop]'); const r = (await t.day('2027-04-18')).run; t.assert.strictEqual(r.dist, 13.1); t.assert.strictEqual(r.cp[r.cp.length - 1][0], 'Finish'); t.assert.match(await t.text('#toast'), /under your goal/);
});
test('pain once is noted, twice running offers an easier next run', {now:WED, days:{'2026-12-22':ran(1.5, ['shin'])}}, async t => {
  t.assert.match(await t.text('.hurtlast'), /^Shins hurt on your last run/); await t.js(() => saveRun({dist:2.75, sec:2150})); await t.tap('[data-hurt=knee]'); t.assert.strictEqual(await t.text('.hurtbox'), '');
  await t.tap('[data-hurt=shin]'); t.assert.match(await t.text('.hurtbox'), /Shins hurt two runs in a row/); t.assert.match(await t.text('.hurtbox'), /doctor or physio/); const was = await t.plan('2026-12-25'); await t.tap('[data-ease]'); const now = await t.plan('2026-12-25');
  t.assert.strictEqual(was.kind, 'Intervals'); t.assert.strictEqual(now.kind, 'Easy run'); t.assert.ok(now.dist < was.dist); await t.tap('[data-ease]'); t.assert.deepStrictEqual(await t.plan('2026-12-25'), was);
  await t.tap('[data-hurt=""]'); t.assert.deepStrictEqual((await t.day('2026-12-23')).run.hurt, []); await t.reload(); t.assert.deepStrictEqual((await t.day('2026-12-23')).run.hurt, []);
});
test('two different spots is not twice running', {now:WED, days:{'2026-12-22':ran(1.5, ['shin']), '2026-12-23':ran(2.75, ['hip'])}}, async t => t.assert.deepStrictEqual(await t.js(() => hurtAgain(TODAY)), []));
test('shoes: add a pair, runs count toward it, worn pairs say so', {now:WED}, async t => {
  await t.tab('prog'); await t.tap('[data-pfold=pnRun]'); await t.tap('[data-shoed=new]'); await t.tap('[data-shs=save]'); t.assert.match(await t.text('#shBad'), /name/); await t.page.fill('#shN', 'Test Trainer <b>'); await t.page.fill('#shM', '297.5'); await t.tap('[data-shs=save]'); t.assert.match(await t.text('#pShoes'), /Test Trainer <b> \/ Used for new runs \/ 298 mi/);
  await t.tab('today'); await t.js(() => saveRun({dist:2.75, sec:2150})); t.assert.ok((await t.day('2026-12-23')).run.shoe); t.assert.match(await t.text('#runBox'), /Shoes, 300 mi\. Check the tread/); t.assert.ok(!(await t.day('2026-12-16')).run.shoe, 'older runs are left alone');
  await t.reload(); await t.tab('prog'); t.assert.match(await t.text('#pShoes'), /Check the tread and cushioning \/ 300 mi/); await t.tap('.shoes [data-shoed]'); await t.tap('[data-shs=out]'); t.assert.match(await t.text('#pShoes'), /Retired/); await t.tap('#toastBtn'); t.assert.doesNotMatch(await t.text('#pShoes'), /Retired/);
});
