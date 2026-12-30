/* The Supabase function, run here against a pretend database, Google, WHOOP and Oura that answer in the shapes their docs give. No real account is touched. */
const {test} = require('./harness'), path = require('path');
const CODE = 'c'.repeat(36), json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers:{'Content-Type':'application/json'}});
const env = {SUPABASE_URL:'https://demo.supabase.co', SUPABASE_SERVICE_ROLE_KEY:'eyJ.secret', GOOGLE_CLIENT_ID:'gid', GOOGLE_CLIENT_SECRET:'gsec', WHOOP_CLIENT_ID:'wid', WHOOP_CLIENT_SECRET:'wsec', OURA_CLIENT_ID:'oid', OURA_CLIENT_SECRET:'osec'};
let handler = null;
async function start(over){
  const w = {link:[], health:[], calls:[], tokens:[], fail:{}, noTables:false}; Object.assign(w, over);
  global.Deno = {env:{get:k => w.env && k in w.env ? w.env[k] : env[k]}, serve:h => { handler = h; }};
  if (!handler) await import(path.join(__dirname, '..', 'supabase', 'functions', 'health', 'index.ts'));
  const eq = (u, k) => { const v = u.searchParams.get(k); return v == null ? null : v.replace(/^eq\./, ''); };
  w.was = global.fetch;
  global.fetch = async (url, init = {}) => {
    const u = new URL(url), m = init.method || 'GET'; w.calls.push(m + ' ' + decodeURIComponent(url));
    if (u.host === 'demo.supabase.co') {
      if (w.noTables && !/block80_sync/.test(url)) return json({code:'PGRST205', message:'Could not find the table in the schema cache'}, 404);
      const t = u.pathname.split('/').pop(); if (init.headers.apikey !== env.SUPABASE_SERVICE_ROLE_KEY) return json({}, 401);
      if (t === 'block80_sync') return json(!eq(u, 'code') || eq(u, 'code') === CODE ? [{code:CODE}] : []);
      const rows = t === 'block80_link' ? w.link : w.health, pk = t === 'block80_link' ? ['code', 'src'] : ['code', 'src', 'd'], hit = r => ['code', 'src', 'state'].every(k => eq(u, k) == null || r[k] === eq(u, k)) && (() => { const d = u.searchParams.get('d'); return !d ? true : d.startsWith('gte.') ? r.d >= d.slice(4) : d.slice(4, -1).split(',').includes(r.d); })();
      if (m === 'GET') return json(rows.filter(hit)); if (m === 'DELETE') { const keep = rows.filter(r => !hit(r)); rows.length = 0; rows.push(...keep); return new Response(null, {status:204}); }
      for (const x of [].concat(JSON.parse(init.body))) { const o = rows.find(r => pk.every(k => r[k] === x[k])); if (o) Object.assign(o, x); else rows.push(Object.assign({}, x)); } return new Response(null, {status:201});
    }
    if (/oauth2\.googleapis\.com\/token|oauth\/oauth2\/token|ouraring\.com\/oauth\/token/.test(url)) { const b = Object.fromEntries(new URLSearchParams(String(init.body))); w.tokens.push(b); if (w.fail.token) return json({error:'invalid_grant', error_description:'Token has been expired or revoked.'}, 400); return json({access_token:'at' + w.tokens.length, refresh_token:b.grant_type === 'authorization_code' ? 'rt' : undefined, expires_in:3600, scope:'s'}); }
    if (/\/revoke/.test(url)) return json({});
    const f = decodeURIComponent(url); for (const [k, v] of Object.entries(w.fail)) if (k !== 'token' && f.includes(k)) return typeof v === 'function' ? v(f) || (w.api || api)(f, init) : json({error:{message:'nope'}}, v);
    return (w.api || api)(f, init);
  };
  w.ask = async (act, body, q) => { const r = await handler(new Request('https://demo.supabase.co/functions/v1/health/' + act + (q || ''), body === undefined ? {} : {method:'POST', body:JSON.stringify(body)})); const t = await r.text(); return {status:r.status, to:r.headers.get('location'), cors:r.headers.get('access-control-allow-origin'), body:t && /^[{[]/.test(t) ? JSON.parse(t) : t}; };
  w.stop = () => { global.fetch = w.was; delete global.Deno; }; return w;
}
/* Google's documented answers */
function api(f, init){
  const D = (month, day) => ({year:2026, month, day});
  if (f.includes('/sleep/dataPoints:reconcile')) return json(f.includes('pageToken=p2') ? {dataPoints:[{sleep:{interval:{startTime:'2026-12-30T21:00:00Z', startUtcOffset:'-28800s', endTime:'2026-12-30T22:00:00Z', endUtcOffset:'-28800s'}, metadata:{nap:true}, summary:{minutesAsleep:'55'}}}]} :
    {nextPageToken:'p2', dataPoints:[{dataPointName:'users/1/dataTypes/sleep/dataPoints/9', sleep:{type:'STAGES', interval:{startTime:'2026-12-30T05:40:00Z', startUtcOffset:'-28800s', endTime:'2026-12-30T14:05:00Z', endUtcOffset:'-28800s'}, metadata:{mainSleep:true}, summary:{minutesInSleepPeriod:'505', minutesAsleep:'476', minutesAwake:'29', stagesSummary:[{type:'LIGHT', minutes:'270'}, {type:'DEEP', minutes:'92'}, {type:'REM', minutes:'114'}]}}}]});
  if (f.includes('daily-heart-rate-variability')) return json({dataPoints:[{dailyHeartRateVariability:{date:D(12, 30), averageHeartRateVariabilityMilliseconds:58.37}}]});
  if (f.includes('daily-resting-heart-rate')) return json({dataPoints:[{dailyRestingHeartRate:{date:D(12, 30), beatsPerMinute:'52'}}]});
  if (f.includes('steps/dataPoints:dailyRollUp')) return json({rollupDataPoints:[{civilStartTime:{date:D(12, 29)}, steps:{countSum:'8123'}}, {civilStartTime:{date:D(12, 30)}, steps:{countSum:'0'}}]});
  if (f.includes('heart-rate/dataPoints:rollUp')) { const b = JSON.parse(init.body); return json({rollupDataPoints:[{startTime:new Date(Date.parse(b.range.startTime) + 6e5).toISOString(), heartRate:{beatsPerMinuteAvg:61.6}}, {startTime:b.range.startTime, heartRate:{beatsPerMinuteAvg:54.2}}]}); }
  if (f.includes('exportExerciseTcx')) return new Response('<TrainingCenterDatabase/>', {headers:{'Content-Type':'application/tcx+xml'}});
  if (f.includes('exercise/dataPoints:reconcile')) return json({dataPoints:[{name:'users/1/dataTypes/exercise/dataPoints/2026443605080188808', exercise:{exerciseType:'RUNNING', displayName:'Run', activeDuration:'1176s', interval:{startTime:'2026-12-29T15:00:00Z', startUtcOffset:'-28800s', endTime:'2026-12-29T15:20:00Z', endUtcOffset:'-28800s'}, exerciseMetadata:{hasGps:true}, splits:[{activeDuration:'780s', metricsSummary:{distanceMillimeters:1609344}}], metricsSummary:{distanceMillimeters:2414016, elevationGainMillimeters:12000, averageHeartRateBeatsPerMinute:'148', heartRateZoneDurations:{lightTime:'300s', moderateTime:'500s', vigorousTime:'376s', peakTime:'0s'}}}}, {exercise:{exerciseType:'WALKING', interval:{startTime:'2026-12-29T15:00:00Z'}}}]});
  return json({}, 404);
}
const ask = {code:CODE, from:'2026-12-01', to:'2026-12-30', hr:[{d:'2026-12-30', a:'2026-12-30T08:00:00Z', b:'2026-12-31T08:00:00Z'}]};
const signIn = async (w, src = 'google') => { const c = await w.ask('connect', {code:CODE, src, back:'https://me.github.io/80-day-block/?x=1#y'}); const u = new URL(c.body.url); return {u, done:await w.ask('callback', undefined, '?code=abc&state=' + u.searchParams.get('state'))}; };
const fn = (name, over, f) => test('connector: ' + name, {empty:true}, async t => { const w = await start(over); try { await f(t, w); } finally { w.stop(); } });

fn('Fitbit sign-in goes through Google and comes back to the app', {}, async (t, w) => {
  const s = await w.ask('status', {code:CODE}); t.assert.deepStrictEqual([s.body.src.google.keys, s.body.src.google.on, s.cors], [true, false, '*']); t.assert.strictEqual(s.body.callback, 'https://demo.supabase.co/functions/v1/health/callback');
  const {u, done} = await signIn(w); t.assert.strictEqual(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth'); t.assert.strictEqual(u.searchParams.get('access_type'), 'offline'); t.assert.match(u.searchParams.get('scope'), /googlehealth\.sleep\.readonly .*googlehealth\.location\.readonly/); t.assert.doesNotMatch(u.href, /gsec/);
  t.assert.deepStrictEqual([done.status, done.to], [302, 'https://me.github.io/80-day-block/?linked=google']); t.assert.strictEqual(w.tokens[0].redirect_uri, 'https://demo.supabase.co/functions/v1/health/callback'); t.assert.strictEqual((await w.ask('status', {code:CODE})).body.src.google.on, true);
  t.assert.doesNotMatch(JSON.stringify((await w.ask('status', {code:CODE})).body), /at1|"rt"|gsec|eyJ/, 'no token or secret ever reaches the app');
  t.assert.strictEqual((await w.ask('callback', undefined, '?code=abc&state=' + u.searchParams.get('state'))).status, 400, 'a sign-in link works once');
});
fn('Fitbit days are read the way Google sends them', {}, async (t, w) => {
  await signIn(w); const r = await w.ask('sync', ask), by = Object.fromEntries(r.body.days.map(x => [x.d, x.data]));
  t.assert.deepStrictEqual(r.body.notes.google, {sleep:'ok', hrv:'ok', resting:'ok', steps:'ok', 'heart rate':'ok', runs:'ok'});
  t.assert.deepStrictEqual(by['2026-12-30'], {sl:{m:476, b:505, d:92, r:114, l:270, a:29, s:'2026-12-29T21:40', f:'2026-12-30T06:05'}, hrv:58.4, rhr:52, st:0, hr:[[0, 54], [10, 62]]});
  t.assert.deepStrictEqual(by['2026-12-29'], {st:8123, runs:[{id:'2026443605080188808', s:'2026-12-29T07:00', sec:1176, mi:1.5, n:'Run', el:12, hr:148, gps:true, z:[300, 500, 376, 0], sp:[780]}]});
  t.assert.ok(w.calls.some(c => c.includes('sleep.interval.civil_end_time >= "2026-12-01" AND sleep.interval.civil_end_time < "2026-12-31"'))); t.assert.strictEqual((await w.ask('route', {code:CODE, id:'2026443605080188808'})).body.tcx, '<TrainingCenterDatabase/>');
});
fn('one missing permission does not lose the rest, and the other filter spelling is tried', {fail:{'/sleep/':403, 'daily_resting_heart_rate.date':400}}, async (t, w) => {
  await signIn(w); const r = await w.ask('sync', ask); t.assert.strictEqual(r.body.notes.google.sleep, 'not allowed'); t.assert.strictEqual(r.body.notes.google.resting, 'ok'); t.assert.ok(w.calls.some(c => c.includes('dailyRestingHeartRate.date'))); t.assert.strictEqual(r.body.days.find(x => x.d === '2026-12-30').data.rhr, 52);
});
fn('an old heart-rate curve survives a later read', {}, async (t, w) => { await signIn(w); await w.ask('sync', ask); const r = await w.ask('sync', Object.assign({}, ask, {hr:[]})); t.assert.strictEqual(r.body.days.find(x => x.d === '2026-12-30').data.hr.length, 2); });
fn('an expired sign-in asks to reconnect and keeps the days', {}, async (t, w) => {
  await signIn(w); await w.ask('sync', ask); w.link[0].expires = '2026-01-01T00:00:00Z'; await w.ask('sync', ask); t.assert.strictEqual(w.tokens[1].grant_type, 'refresh_token'); t.assert.strictEqual(w.link[0].refresh, 'rt', 'the refresh token is kept when Google sends none');
  w.link[0].expires = '2026-01-01T00:00:00Z'; w.fail.token = true; const r = await w.ask('sync', ask); t.assert.deepStrictEqual([r.body.src.google.on, r.body.src.google.error, r.body.days.length], [false, 'expired', 2]);
});
fn('says which set-up step is missing', {noTables:true}, async (t, w) => { t.assert.deepStrictEqual(await w.ask('status', {code:CODE}).then(r => [r.status, r.body.error]), [424, 'tables']); w.noTables = false; w.env = {GOOGLE_CLIENT_ID:''}; t.assert.strictEqual((await w.ask('status', {code:CODE})).body.src.google.keys, false); t.assert.strictEqual((await w.ask('connect', {code:CODE, src:'google', back:'https://a.b/'})).body.error, 'keys'); });
fn('strangers get nothing', {}, async (t, w) => {
  await signIn(w); await w.ask('sync', ask); for (const code of [undefined, 'short', 'x'.repeat(36), 'a'.repeat(30) + '&select=*']) for (const a of ['status', 'sync', 'connect', 'route', 'disconnect']) { const r = await w.ask(a, {code, src:'google', id:'1', back:'https://a.b/'}); t.assert.strictEqual(r.status, 401, a); }
  t.assert.strictEqual((await w.ask('connect', {code:CODE, src:'google', back:'javascript:alert(1)'})).body.error, 'back'); t.assert.strictEqual((await w.ask('constructor', {code:CODE})).status, 404); t.assert.strictEqual((await w.ask('route', {code:CODE, id:'../../x'})).status, 404); t.assert.strictEqual(w.health.length, 2);
});
fn('disconnecting removes the sign-in and its days', {}, async (t, w) => { await signIn(w); await w.ask('sync', ask); const r = await w.ask('disconnect', {code:CODE, src:'google'}); t.assert.strictEqual(r.body.src.google.on, false); t.assert.deepStrictEqual([w.link.length, w.health.length], [0, 0]); t.assert.ok(w.calls.some(c => /revoke/.test(c))); });
fn('WHOOP', {api:f => json(f.includes('/activity/sleep') ? {records:[{id:'s1', start:'2026-12-30T06:00:00Z', end:'2026-12-30T14:00:00Z', timezone_offset:'-08:00', nap:false, score:{sleep_performance_percentage:91, stage_summary:{total_in_bed_time_milli:288e5, total_awake_time_milli:24e5, total_light_sleep_time_milli:144e5, total_slow_wave_sleep_time_milli:60e5, total_rem_sleep_time_milli:60e5}}}]} : f.includes('/recovery') ? {records:[{sleep_id:'s1', created_at:'2026-12-30T14:10:00Z', score:{recovery_score:74, resting_heart_rate:51, hrv_rmssd_milli:62.14}}]} : {records:[{id:'w1', sport_name:'running', start:'2026-12-29T15:00:00Z', end:'2026-12-29T15:20:00Z', timezone_offset:'-08:00', score:{distance_meter:2414, average_heart_rate:150, max_heart_rate:171, zone_durations:{zone_one_milli:12e4, zone_two_milli:18e4, zone_three_milli:6e5, zone_four_milli:3e5, zone_five_milli:0}}}]})}, async (t, w) => {
  t.assert.match((await signIn(w, 'whoop')).u.searchParams.get('scope'), /offline/); const r = await w.ask('sync', ask), by = Object.fromEntries(r.body.days.map(x => [x.d, x.data])); t.assert.deepStrictEqual(by['2026-12-30'], {sl:{m:440, b:480, d:100, r:100, l:240, a:40, s:'2026-12-29T22:00', f:'2026-12-30T06:00', q:91}, hrv:62.1, rhr:51, sc:74}); t.assert.deepStrictEqual(by['2026-12-29'].runs[0], {id:'w1', s:'2026-12-29T07:00', sec:1200, mi:1.5, hr:150, hx:171, z:[300, 600, 300, 0]});
});
fn('Oura', {api:f => json({data:f.includes('/sleep?') ? [{type:'long_sleep', day:'2026-12-30', total_sleep_duration:28560, time_in_bed:30300, deep_sleep_duration:5400, rem_sleep_duration:6600, light_sleep_duration:16560, awake_time:1740, average_hrv:55, lowest_heart_rate:50, bedtime_start:'2026-12-29T21:40:00-08:00', bedtime_end:'2026-12-30T06:05:00-08:00'}, {type:'nap', day:'2026-12-30', total_sleep_duration:1200}] : f.includes('daily_readiness') ? [{day:'2026-12-30', score:83}] : f.includes('daily_activity') ? [{day:'2026-12-30', steps:4100}] : f.includes('heartrate') ? [{timestamp:'2026-12-30T08:01:00Z', bpm:50}, {timestamp:'2026-12-30T08:03:00Z', bpm:54}] : []})}, async (t, w) => {
  await signIn(w, 'oura'); const r = await w.ask('sync', ask); t.assert.deepStrictEqual(r.body.days[0].data, {sl:{m:476, b:505, d:90, r:110, l:276, a:29, s:'2026-12-29T21:40', f:'2026-12-30T06:05'}, hrv:55, rhr:50, sc:83, st:4100, hr:[[0, 52]]});
});
fn('Apple Health posts with its own key', {}, async (t, w) => {
  const k = (await w.ask('status', {code:CODE})).body.src.apple.key; t.assert.match(k, /^[a-f0-9]{40}$/); t.assert.strictEqual((await w.ask('apple', {days:[]}, '?key=bad')).status, 401);
  const body = {data:{metrics:[{name:'step_count', data:[{date:'2026-12-30 08:00:00 -0800', qty:1200}, {date:'2026-12-30 09:00:00 -0800', qty:800}]}, {name:'heart_rate_variability', data:[{date:'2026-12-30 03:00:00 -0800', qty:50}, {date:'2026-12-30 05:00:00 -0800', qty:60}]}, {name:'resting_heart_rate', data:[{date:'2026-12-30 00:00:00 -0800', qty:53}]}, {name:'sleep_analysis', data:[{date:'2026-12-30 00:00:00 -0800', totalSleep:7.5, deep:1, rem:1.5, core:5, awake:.5, sleepStart:'2026-12-29 22:00:00 -0800', sleepEnd:'2026-12-30 06:00:00 -0800'}]}], workouts:[{name:'Outdoor Run', start:'2026-12-29 07:00:00 -0800', end:'2026-12-29 07:20:00 -0800', duration:1200, distance:{qty:2.4, units:'km'}, elevationUp:{qty:40, units:'ft'}}]}};
  t.assert.strictEqual((await w.ask('apple', body, '?key=' + k)).body.days, 2); await w.ask('apple', {days:[{d:'2026-12-28', sleep:430, hrv:48, rhr:55, steps:6000}, {d:'junk'}]}, '?key=' + k);
  const by = Object.fromEntries((await w.ask('sync', ask)).body.days.map(x => [x.d, x.data])); t.assert.deepStrictEqual(by['2026-12-30'], {st:2000, hrv:55, rhr:53, sl:{m:450, d:60, r:90, l:300, a:30, s:'2026-12-29T22:00', f:'2026-12-30T06:00'}}); t.assert.strictEqual(by['2026-12-29'].runs[0].mi, 1.49); t.assert.deepStrictEqual(by['2026-12-28'], {sl:{m:430}, hrv:48, rhr:55, st:6000});
});
