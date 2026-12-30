/* Blocks health layer: the one place sleep, recovery, steps, heart rate and GPS runs come from.
   Wearables arrive through the "health" function in your Supabase project, run files are read here, and until something is connected
   the same questions are answered with made-up numbers that always carry sample:true. No card reads a wearable directly. */
'use strict';
window.Health = (() => {
  const HK = 'blocks.health', ORDER = ['google', 'oura', 'whoop', 'apple', 'file'], NEED = 5; /* nights before "your normal" means anything */
  const NAMES = {google:'Fitbit', whoop:'WHOOP', oura:'Oura', apple:'Apple Health', garmin:'Garmin', coros:'COROS', file:'File'};
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), n0 = v => { const n = Number(v); return v != null && v !== '' && isFinite(n) ? n : null; };
  let st = null, busy = false, last = '', seen = 0; const asked = new Set(); const subs = [];
  const tell = () => subs.forEach(f => f());
  function load(){
    if (st) return st; const v = lsGet(HK, null) || {}; st = {days:{}, src:{}, routes:{}, at:n0(v.at) || 0, step:typeof v.step === 'string' ? v.step : '', notes:v.notes && typeof v.notes === 'object' ? v.notes : {}, cb:typeof v.cb === 'string' ? v.cb : ''};
    if (v.days && typeof v.days === 'object') for (const [k, d] of Object.entries(v.days)) if (isKey(k) && d && typeof d === 'object') st.days[k] = d;
    if (v.src && typeof v.src === 'object') st.src = v.src; if (v.routes && typeof v.routes === 'object') for (const [id, r] of Object.entries(v.routes)) if (r && Array.isArray(r.pts)) st.routes[id] = r; return st;
  }
  function keep(){
    const s = load(), old = key(addDays(TODAY, -400)), hrOld = key(addDays(TODAY, -30)), ids = Object.keys(s.routes);
    for (const [k, d] of Object.entries(s.days)) { if (k < old) delete s.days[k]; else if (k < hrOld) for (const v of Object.values(d)) if (v) delete v.hr; }
    if (ids.length > 12) ids.slice(0, ids.length - 12).forEach(i => { delete s.routes[i]; });
    if (!lsSet(HK, s)) { s.routes = {}; lsSet(HK, s); }
  }

  /* ---------- one day, whatever it came from ---------- */
  const on = src => !!(load().src[src] && load().src[src].on);
  const anyOn = () => ORDER.some(on);
  const bodyLive = () => anyOn() || Object.values(load().days).some(d => Object.values(d).some(v => v && (v.sl || v.hrv || v.rhr)));
  const runLive = () => bodyLive() || Object.values(load().days).some(d => Object.values(d).some(v => v && v.runs && v.runs.length));
  const samples = () => S().ns !== true;
  /* Slower than 30 minutes a mile isn't a run: the watch missed the distance or started by itself. A file you picked always counts */
  const isRun = (r, src) => src === 'file' || !(n0(r.sec) > 0) || r.sec <= 1800 * (n0(r.mi) || 0);
  function merged(k){
    const x = load().days[k] || {}, o = {from:{}, runs:[]};
    for (const s of ORDER) { const v = x[s]; if (!v || typeof v !== 'object') continue;
      for (const f of ['sl', 'hrv', 'rhr', 'st', 'sc', 'hr']) if (o[f] == null && v[f] != null) { o[f] = v[f]; o.from[f] = s; }
      for (const r of Array.isArray(v.runs) ? v.runs : []) if (r && r.id && isRun(r, s) && !o.runs.some(q => Math.abs(Date.parse(q.s) - Date.parse(r.s)) < 6e5)) o.runs.push(Object.assign({src:s, day:k}, r)); }
    if (o.sl && !(n0(o.sl.m) > 0)) delete o.sl; for (const f of ['hrv', 'rhr', 'st', 'sc']) { const v = n0(o[f]); if (v == null) delete o[f]; else o[f] = v; }
    if (o.hr && !(Array.isArray(o.hr) && o.hr.length > 1)) delete o.hr; return o;
  }
  /* sample: made up. off: nothing connected and samples hidden. Otherwise only what really came in */
  function day(k){ if (bodyLive()) return merged(k); if (k > key(TODAY)) return {from:{}, runs:[]}; return samples() ? sampleDay(k) : {off:true, from:{}, runs:[]}; }

  /* ---------- samples ---------- */
  const rnd = (k, salt) => { let h = 2166136261; for (const c of k + salt) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
  const memo = {};
  function sampleDay(k){
    const today = k === key(TODAY), nowM = today ? new Date().getHours() * 60 + new Date().getMinutes() : 1440, id = k + (today ? Math.floor(nowM / 5) : ''); if (memo[id]) return memo[id];
    const m = today ? 476 : Math.round(418 + rnd(k, 'm') * 84), dp = Math.round(m * (.14 + rnd(k, 'd') * .04)), r = Math.round(m * (.19 + rnd(k, 'r') * .04)), a = Math.round(30 + rnd(k, 'a') * 26), up = 360 + Math.round(rnd(k, 'u') * 40), hr = [];
    for (let t = 0; t < nowM; t += 5) { const z = rnd(k, 'h' + t), asleep = t < up || t > 1330, gym = t >= 435 && t < 490, w = gym ? Math.sin((t - 435) / 55 * Math.PI) : 0; hr.push([t, Math.round((asleep ? 53 + Math.sin(t / 47) * 2.5 : 70 + Math.sin(t / 95) * 6) + w * 74 + z * (asleep ? 3 : 9))]); }
    const pad2 = x => pad(Math.floor(x / 60)) + ':' + pad(x % 60), bed = 1440 + up - m - a;
    return memo[id] = {sample:true, from:{}, runs:[], sl:{m, b:m + a, d:dp, r, l:m - dp - r, a, s:key(addDays(parseKey(k), -1)) + 'T' + pad2(bed % 1440), f:k + 'T' + pad2(up)}, hrv:today ? 57 : Math.round(50 + rnd(k, 'v') * 12), rhr:today ? 54 : Math.round(52 + rnd(k, 'q') * 4), hr};
  }
  let sRun = null;
  function sampleRun(){
    if (sRun && sRun.day === key(addDays(TODAY, -1))) return sRun;
    const raw = []; for (let i = 0; i <= 220; i++) { const u = i / 220 * Math.PI * 2, r = 1 + .28 * Math.sin(2 * u + .6) + .16 * Math.sin(3 * u) + .05 * Math.sin(7 * u); raw.push([Math.sin(u) * r * .78, Math.cos(u) * r, 24 + 21 * Math.sin(u - .7) + 9 * Math.sin(2.6 * u)]); }
    let len = 0; for (let i = 1; i < raw.length; i++) len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    const M = 3.6 / len, pace = [468, 451, 430, 446], pts = []; let mi = 0, sec = 0;
    raw.forEach((p, i) => { if (i) { const d = Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) * M; sec += d * pace[Math.min(3, Math.floor(mi + 1e-9))]; mi += d; } pts.push([p[1] * M / 69, p[0] * M / 69, p[2], sec, mi]); }); /* around 0°, 0°: nowhere real */
    const k = key(addDays(TODAY, -1)); return sRun = Object.assign({id:'sample', sample:true, src:'sample', day:k, s:k + 'T07:05', n:'Run', hr:152, hx:171, z:[212, 498, 713, 189]}, stats(pts), {pts});
  }

  /* ---------- runs, routes and files ---------- */
  const mileD = (a, b) => { const R = 3958.8, q = Math.PI / 180, x = Math.sin((b[0] - a[0]) * q / 2) ** 2 + Math.cos(a[0] * q) * Math.cos(b[0] * q) * Math.sin((b[1] - a[1]) * q / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
  /* pts: [lat, lon, metres up, seconds, miles] */
  function stats(pts){
    const end = pts[pts.length - 1], sp = []; let el = 0, ref = null, at = 0, mark = 1;
    for (const p of pts) { const e = p[2]; if (e == null) continue; if (ref == null) ref = e; else if (e > ref + 2) { el += e - ref; ref = e; } else if (e < ref - 2) ref = e; }
    for (let i = 1; i < pts.length; i++) while (pts[i][4] >= mark) { const a = pts[i - 1], b = pts[i], f = b[4] > a[4] ? (mark - a[4]) / (b[4] - a[4]) : 1, t = a[3] + (b[3] - a[3]) * f; sp.push(Math.round(t - at)); at = t; mark++; }
    return {mi:Math.round(end[4] * 100) / 100, sec:Math.round(end[3]), el:Math.round(el), sp};
  }
  const maxHr = () => S().mhr || 190;
  function parseTrack(text){
    const x = new DOMParser().parseFromString(text, 'text/xml'); if (x.querySelector('parsererror')) return null;
    const tags = n => [...x.getElementsByTagNameNS('*', n)], one = (e, n) => { const v = e.getElementsByTagNameNS('*', n)[0]; return v ? v.textContent.trim() : null; }, raw = [];
    for (const p of tags('Trackpoint')) { const la = n0(one(p, 'LatitudeDegrees')), lo = n0(one(p, 'LongitudeDegrees')), h = p.getElementsByTagNameNS('*', 'HeartRateBpm')[0]; raw.push({la, lo, e:n0(one(p, 'AltitudeMeters')), t:Date.parse(one(p, 'Time')), h:h ? n0(h.textContent.trim()) : null, m:n0(one(p, 'DistanceMeters'))}); }
    if (!raw.length) for (const p of tags('trkpt')) raw.push({la:n0(p.getAttribute('lat')), lo:n0(p.getAttribute('lon')), e:n0(one(p, 'ele')), t:Date.parse(one(p, 'time')), h:n0(one(p, 'hr')), m:null});
    const ok = raw.filter(p => isFinite(p.t)).sort((a, b) => a.t - b.t); if (ok.length < 2) return null;
    const gps = ok.filter(p => p.la != null && p.lo != null && Math.abs(p.la) <= 90 && Math.abs(p.lo) <= 180), t0 = ok[0].t, pts = []; let mi = 0, prev = null, sec = 0, far = 0;
    if (gps.length > 1) for (const p of gps) { const q = [p.la, p.lo]; if (prev) { const d = mileD([prev.la, prev.lo], q), dt = (p.t - prev.t) / 1000; if (dt > 0 && d / dt * 3600 > 30) continue; /* a GPS jump, not a run */ mi += d; } prev = p; pts.push([p.la, p.lo, p.e, Math.round((p.t - t0) / 1000), p.m != null && p.m > 0 ? p.m / 1609.344 : mi]); }
    else for (const p of ok) if (p.m != null) { sec = (p.t - t0) / 1000; far = p.m / 1609.344; }
    const got = pts.length > 1 ? stats(pts) : {mi:Math.round(far * 100) / 100, sec:Math.round(sec), sp:[]}; if (!(got.mi > 0) || !(got.sec > 0)) return null;
    const hs = ok.filter(p => p.h > 30 && p.h < 240), z = [0, 0, 0, 0]; for (let i = 1; i < hs.length; i++) { const f = hs[i].h / maxHr(), dt = Math.min(30, (hs[i].t - hs[i - 1].t) / 1000); z[f < .7 ? 0 : f < .8 ? 1 : f < .9 ? 2 : 3] += dt; }
    const d = new Date(t0), step = Math.max(1, Math.ceil(pts.length / 260)), thin = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map(p => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5, p[2] == null ? null : Math.round(p[2] * 10) / 10, p[3], Math.round(p[4] * 1e3) / 1e3]);
    return Object.assign({s:key(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())}, got, {pts:thin}, hs.length > 5 ? {hr:Math.round(hs.reduce((a, p) => a + p.h, 0) / hs.length), hx:Math.max(...hs.map(p => p.h)), z:z.map(Math.round)} : {});
  }
  const allRuns = () => Object.keys(load().days).filter(isKey).flatMap(k => merged(k).runs).sort((a, b) => a.s < b.s ? 1 : -1);
  const withRoute = r => { const x = load().routes[r.id]; return x ? Object.assign({}, r, x.pts ? {pts:x.pts, sp:x.sp && x.sp.length ? x.sp : r.sp, el:r.el || x.el} : {why:x.why}) : r; };
  /* The newest run up to a day: from a watch or file, else the one you logged by hand */
  function latestRun(k){
    const mine = Object.keys(data.days).filter(x => x <= k && data.days[x].run && data.days[x].run.dist).sort().pop(), hand = mine ? {day:mine, mi:data.days[mine].run.dist, sec:data.days[mine].run.sec || 0, hand:true, sp:[]} : null;
    if (!runLive()) return samples() ? Object.assign({}, sampleRun(), {last:hand}) : hand;
    const r = allRuns().find(x => x.day <= k); return r && (!hand || r.day >= hand.day) ? withRoute(r) : hand;
  }
  const runOn = k => merged(k).runs.filter(r => r.mi > 0).sort((a, b) => b.mi - a.mi)[0] || null;
  function addFile(text){
    const r = parseTrack(text); if (!r) return null; const id = 'f' + r.s.replace(/\D/g, ''), k = r.s.slice(0, 10), d = load().days[k] || (load().days[k] = {}), f = d.file || (d.file = {}), {pts, ...run} = r;
    f.runs = (f.runs || []).filter(x => x.id !== id).concat(Object.assign({id}, run)); if (pts.length > 1) { delete load().routes[id]; load().routes[id] = {pts, sp:r.sp, el:r.el}; } keep(); tell(); return Object.assign({id, day:k}, run);
  }
  function dropFile(id){ for (const d of Object.values(load().days)) if (d.file && d.file.runs) { d.file.runs = d.file.runs.filter(r => r.id !== id); if (!d.file.runs.length) delete d.file; } delete load().routes[id]; keep(); tell(); }

  /* ---------- readiness: today against your own normal ---------- */
  function normal(k, f){ const d = parseKey(k), v = []; for (let i = 1; i <= 28; i++) { const x = day(key(addDays(d, -i)))[f]; if (x) v.push(x); } const mean = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0, sd = v.length ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) : 0; return {n:v.length, mean, sd}; }
  function quality(sl){
    if (!sl) return null; if (n0(sl.q)) return Math.round(sl.q); const p = []; if (n0(sl.b) >= sl.m) p.push(clamp((sl.m / sl.b - .7) / .25 * 100, 5, 100));
    if (n0(sl.d) != null && n0(sl.r) != null && sl.d + sl.r > 0) p.push(clamp((sl.d + sl.r) / sl.m / .45 * 100, 5, 100)); return p.length ? Math.round(p.reduce((a, b) => a + b, 0) / p.length) : null;
  }
  const LEVEL = s => s >= 80 ? 'push' : s >= 65 ? 'steady' : s >= 50 ? 'light' : 'rest';
  function readiness(k){
    const t = day(k); if (t.off) return {off:true}; const q = quality(t.sl), parts = []; if (!t.sl && t.hrv == null && t.rhr == null) return {none:true, sample:t.sample};
    const H = normal(k, 'hrv'), R = normal(k, 'rhr'), goal = S().gsl || 480, learn = (t.hrv != null || t.rhr != null) && Math.max(H.n, R.n) < NEED ? Math.max(H.n, R.n) : null;
    const vs = (v, m) => { const d = Math.round(v - m); return !d ? 'right at your normal' : Math.abs(d) + (d > 0 ? ' above' : ' below') + ' your normal'; };
    if (t.hrv != null && H.n >= NEED) { const z = (t.hrv - H.mean) / Math.max(H.sd, H.mean * .06); parts.push({k:'hrv', w:.35, v:clamp(78 + 14 * z, 10, 100), t:vs(t.hrv, H.mean), good:z > -.5}); }
    if (t.rhr != null && R.n >= NEED) { const z = (t.rhr - R.mean) / Math.max(R.sd, 1.5); parts.push({k:'rhr', w:.2, v:clamp(78 - 12 * z, 10, 100), t:vs(t.rhr, R.mean), good:z < .5}); }
    if (t.sl) { const f = t.sl.m / goal, d = Math.round(goal - t.sl.m); parts.push({k:'sleep', w:.3, v:clamp(100 - Math.max(0, 1 - f) * 220, 10, 100), t:d <= 5 ? 'sleep goal met' : dur(d) + ' under your goal', say:d <= 5 ? 'met your sleep goal' : 'slept ' + dur(d) + ' less than your goal', good:f >= .93}); }
    if (q != null) parts.push({k:'quality', w:.15, v:q, t:q >= 80 ? 'restful' : q >= 60 ? 'fair' : 'broken up', good:q >= 65});
    if (!parts.length) return {none:true, learn, sample:t.sample};
    const w = parts.reduce((a, p) => a + p.w, 0), so = (data.days[k] || {}).so || 0; let score = parts.reduce((a, p) => a + p.v * p.w, 0) / w; if (so >= 4) score -= so === 5 ? 15 : 8;
    score = Math.round(clamp(score, 1, 100)); return {score, level:LEVEL(score), parts, learn, sore:so >= 4, sample:t.sample, q};
  }
  const dur = m => { m = Math.round(m); const h = Math.floor(m / 60); return h ? h + 'h ' + pad(m % 60) + 'm' : m + 'm'; };

  /* ---------- talking to your Supabase function ---------- */
  const fnUrl = () => sync ? sync.url.replace(/\/+$/, '') + '/functions/v1/health' : '';
  class Oops extends Error { constructor(step, m){ super(m); this.step = step; } }
  async function post(act, body){
    if (!sync) throw new Oops('sync', 'Turn on cloud sync first.'); let r;
    try { r = await fetch(fnUrl() + '/' + act, {method:'POST', headers:sHeaders(sync.key), body:JSON.stringify(Object.assign({code:sync.code}, body)), cache:'no-store'}); }
    catch (e) { if (navigator.onLine === false) throw new Oops('', 'You\'re offline.'); throw new Oops(load().at ? '' : 'fn', load().at ? 'Couldn\'t reach your health function.' : 'The health function isn\'t in your Supabase project yet.'); }
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
    if (r.ok && j) return j; const why = j && j.error;
    if (why === 'tables') throw new Oops('tables', j.message); if (typeof why === 'string' && j.message) throw new Oops(why === 'code' ? 'code' : '', j.message);
    if (r.status === 404) throw new Oops('fn', 'The health function isn\'t in your Supabase project yet.'); if (r.status === 401) throw new Oops('jwt', 'Switch off "Verify JWT" for the health function.');
    throw new Oops('', 'Your health function returned an error (' + r.status + ').');
  }
  function took(j){ const s = load(); s.step = 'ok'; if (j.src) s.src = j.src; if (j.callback) s.cb = j.callback; if (j.notes) s.notes = Object.assign({}, s.notes, j.notes);
    for (const x of Array.isArray(j.days) ? j.days : []) if (isKey(x.d) && x.data && ORDER.includes(x.src)) (s.days[x.d] || (s.days[x.d] = {}))[x.src] = x.data;
    for (const [src, v] of Object.entries(s.src)) if (v && !v.on && !v.error) for (const d of Object.values(s.days)) delete d[src]; }
  function missed(e){ last = e.message; if (e.step) load().step = e.step; keep(); }
  async function check(){ try { took(await post('status')); last = ''; keep(); } catch (e) { missed(e); } tell(); return load().step; }
  const span = k => { const a = parseKey(k), b = addDays(a, 1); return {d:k, a:a.toISOString(), b:new Date(Math.min(b, Math.max(Date.now(), +a + 6e4))).toISOString()}; };
  /* Reads what's new. Quiet runs wait 20 minutes between tries; opening a day without a heart-rate curve asks for that one */
  async function pull(manual, k){
    if (!sync || busy) return; const s = load(), t = key(TODAY), want = k && k <= t && k > key(addDays(TODAY, -60)) && !merged(k).hr && !asked.has(k); if (!manual && (!anyOn() || (Date.now() - s.at < 12e5 && !want) || Date.now() - seen < 15e3)) return;
    busy = true; seen = Date.now(); if (want) asked.add(k); tell();
    try { const from = s.at ? key(addDays(new Date(s.at), -3)) : key(addDays(TODAY, -60)), hr = [...new Set([t, key(addDays(TODAY, -1))].concat(k && k <= t ? [k] : []))];
      took(await post('sync', {from:k && k < from && !s.days[k] ? k : from, to:t, hr:hr.map(span)})); if (anyOn()) s.at = Date.now(); last = ''; keep(); if (manual) toast(Object.keys(s.src).some(x => s.src[x].error === 'expired') ? 'Sign in again to keep syncing' : anyOn() ? 'Health data is up to date' : 'Nothing is connected yet'); }
    catch (e) { missed(e); if (manual) toast(e.message); }
    busy = false; tell();
  }
  async function route(r){ if (r.src !== 'google' || !r.gps || load().routes[r.id]) return; load().routes[r.id] = {why:'Getting the route…'};
    try { const x = parseTrack((await post('route', {id:r.id})).tcx); load().routes[r.id] = x && x.pts.length > 1 ? {pts:x.pts, sp:x.sp, el:x.el} : {why:'This run has no GPS track.'}; keep(); }
    catch (e) { load().routes[r.id] = {why:e.message}; setTimeout(() => { delete load().routes[r.id]; }, 6e5); } tell(); }
  const connect = async src => (await post('connect', {src, back:location.href.split(/[?#]/)[0]})).url;
  async function disconnect(src){ const s = load(); if (src === 'file') { for (const d of Object.values(s.days)) if (d.file) { for (const r of d.file.runs || []) delete s.routes[r.id]; delete d.file; } } else took(await post('disconnect', {src})); for (const d of Object.values(s.days)) delete d[src]; keep(); tell(); }
  const wipe = () => { st = null; try { localStorage.removeItem(HK); } catch (e) {} };

  return {day, readiness, quality, normal, latestRun, runOn, route, allRuns, addFile, dropFile, parseTrack, pull, check, connect, disconnect, wipe, dur, maxHr, samples, bodyLive, runLive, on, anyOn, NAMES, NEED,
    onChange:f => subs.push(f), state:load, busy:() => busy, error:() => last, url:fnUrl};
})();
