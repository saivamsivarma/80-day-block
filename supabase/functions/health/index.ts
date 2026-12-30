// Blocks wearables: signs in to Fitbit (Google Health), WHOOP and Oura, takes in Apple Health exports,
// and turns all of them into one row per day. Runs as an Edge Function called "health" in your own Supabase project.
// Needs: supabase/health.sql run once, "Verify JWT" switched off for this function (every call checks your sync code instead),
// and these secrets for the ones you use: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, WHOOP_CLIENT_ID, WHOOP_CLIENT_SECRET, OURA_CLIENT_ID, OURA_CLIENT_SECRET.
// Guide: CONNECT.md

type Json = Record<string, any>;
type Run = { id: string; s: string; sec: number; mi: number; n?: string; el?: number; hr?: number; hx?: number; z?: number[]; sp?: number[]; gps?: boolean };
type Day = { sl?: { m: number; b?: number; d?: number; r?: number; l?: number; a?: number; s?: string; f?: string; q?: number }; hrv?: number; rhr?: number; st?: number; sc?: number; hr?: number[][]; runs?: Run[] };
type Days = Record<string, Day>;
type Ask = { from: string; to: string; hr: { d: string; a: string; b: string }[] };

const VERSION = 1;
const env = (k: string) => Deno.env.get(k) || '';
const BASE = env('SUPABASE_URL').replace(/\/+$/, '');
const SECRET = env('SUPABASE_SERVICE_ROLE_KEY') || (() => { try { const o = JSON.parse(env('SUPABASE_SECRET_KEYS')); return o.default || String(Object.values(o)[0] || ''); } catch { return ''; } })();
const CALLBACK = (env('HEALTH_URL') || BASE + '/functions/v1/health') + '/callback';
const MI = 1609.344;

/* ---------- database ---------- */
class Fail extends Error { why: string; status: number; constructor(why: string, message: string, status = 400) { super(message); this.why = why; this.status = status; } }
async function db(path: string, init: RequestInit = {}, prefer = ''): Promise<any> {
  const h: Record<string, string> = { apikey: SECRET, 'Content-Type': 'application/json' };
  if (!SECRET.startsWith('sb_')) h.Authorization = 'Bearer ' + SECRET;
  if (prefer) h.Prefer = prefer;
  const r = await fetch(BASE + '/rest/v1/' + path, { ...init, headers: h }), t = await r.text();
  if (!r.ok) {
    if (r.status === 404 || /PGRST205|42P01|does not exist|schema cache/i.test(t)) throw new Fail('tables', 'Run supabase/health.sql in the SQL editor first.', 424);
    throw new Fail('db', 'The database said no (' + r.status + ').', 500);
  }
  return t ? JSON.parse(t) : null;
}
const q = encodeURIComponent;
const getLink = async (code: string, src: string) => ((await db(`block80_link?code=eq.${q(code)}&src=eq.${q(src)}`)) || [])[0] || null;
const putLink = (row: Json) => db('block80_link?on_conflict=code,src', { method: 'POST', body: JSON.stringify(row) }, 'resolution=merge-duplicates,return=minimal');
async function known(code: unknown): Promise<string> {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{24,80}$/.test(code)) throw new Fail('code', 'Turn on cloud sync in Blocks first.', 401);
  if (!((await db(`block80_sync?code=eq.${q(code)}&select=code`)) || []).length) throw new Fail('code', 'This sync code isn\'t in this Supabase project.', 401);
  return code;
}
/* Apple Health sends to its own key, so the app that posts it never sees your sync code */
async function appleKey(code: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('apple:' + SECRET + ':' + code));
  return Array.from(new Uint8Array(h)).slice(0, 20).map((x) => x.toString(16).padStart(2, '0')).join('');
}

/* ---------- sign-in ---------- */
type Source = { id: string; secret: string; auth: string; token: string; scope: string; extra?: Json; basic?: boolean; refreshScope?: string; pull: (t: string, a: Ask, note: Json) => Promise<Days> };
const GH = 'https://www.googleapis.com/auth/googlehealth.';
const SRC: Record<string, Source> = {
  google: {
    id: 'GOOGLE_CLIENT_ID', secret: 'GOOGLE_CLIENT_SECRET', auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
    scope: ['sleep', 'health_metrics_and_measurements', 'activity_and_fitness', 'location'].map((s) => GH + s + '.readonly').join(' '),
    extra: { access_type: 'offline', prompt: 'consent' }, pull: pullGoogle,
  },
  whoop: {
    id: 'WHOOP_CLIENT_ID', secret: 'WHOOP_CLIENT_SECRET', auth: 'https://api.prod.whoop.com/oauth/oauth2/auth', token: 'https://api.prod.whoop.com/oauth/oauth2/token',
    scope: 'offline read:recovery read:sleep read:workout read:cycles', refreshScope: 'offline', pull: pullWhoop,
  },
  oura: {
    id: 'OURA_CLIENT_ID', secret: 'OURA_CLIENT_SECRET', auth: 'https://cloud.ouraring.com/oauth/authorize', token: 'https://api.ouraring.com/oauth/token',
    scope: 'daily heartrate workout', pull: pullOura,
  },
};
const ready = (s: Source) => !!(env(s.id) && env(s.secret));
async function token(s: Source, body: Json) {
  const r = await fetch(s.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env(s.id), client_secret: env(s.secret), ...body }) });
  const t = await r.text(); let j: Json = {}; try { j = JSON.parse(t); } catch { /* not JSON */ }
  if (!r.ok || !j.access_token) throw new Fail(j.error === 'invalid_grant' ? 'expired' : 'token', String(j.error_description || j.error || 'Sign-in failed (' + r.status + ')').slice(0, 200));
  return j;
}
const kept = (j: Json, old?: Json) => ({ access: j.access_token, refresh: j.refresh_token || (old && old.refresh) || null, expires: new Date(Date.now() + (Number(j.expires_in) || 3600) * 1000).toISOString(), scope: j.scope || (old && old.scope) || null, error: null });
async function fresh(link: Json): Promise<string> {
  if (link.access && link.expires && Date.parse(link.expires) > Date.now() + 90e3) return link.access;
  const s = SRC[link.src]; if (!link.refresh) throw new Fail('expired', 'Sign in again.');
  const j = await token(s, { grant_type: 'refresh_token', refresh_token: link.refresh, ...(s.refreshScope ? { scope: s.refreshScope } : {}) });
  await putLink({ code: link.code, src: link.src, ...kept(j, link) }); return j.access_token;
}

/* ---------- reading ---------- */
class Http extends Error { status: number; body: string; constructor(status: number, body: string) { super('HTTP ' + status); this.status = status; this.body = body; } }
async function api(url: string, tok: string, body?: Json, text = false): Promise<any> {
  const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + tok, Accept: text ? '*/*' : 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); if (!r.ok) throw new Http(r.status, t.slice(0, 600)); return text ? t : t ? JSON.parse(t) : {};
}
const num = (v: any) => { const n = typeof v === 'string' ? parseFloat(v) : v; return typeof n === 'number' && isFinite(n) ? n : undefined; };
const round = (v: any, p = 0) => { const n = num(v); return n === undefined ? undefined : Math.round(n * 10 ** p) / 10 ** p; };
const secs = (v: any) => num(typeof v === 'string' ? v.replace(/s$/, '') : v) || 0;
/* A moment as the clock on your wrist showed it: "2026-12-30T07:05" */
const wall = (iso: string, off = 0) => new Date(Date.parse(iso) + off * 1000).toISOString().slice(0, 16);
const offOf = (iso: string) => { const m = String(iso).match(/([+-])(\d\d):?(\d\d)$/); return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 3600 + Number(m[3]) * 60) : 0; };
const plus = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dayOf = (days: Days, d: string) => days[d] || (days[d] = {});
const gDate = (x: any) => x && x.year ? `${x.year}-${String(x.month).padStart(2, '0')}-${String(x.day).padStart(2, '0')}` : '';
const isRun = (s: any) => /run|jog|treadmill/i.test(String(s || ''));
/* One part failing (a scope you didn't allow, a metric your band doesn't have) must not lose the rest */
async function part(note: Json, name: string, f: () => Promise<number>) {
  try { const n = await f(); note[name] = n ? 'ok' : 'none'; }
  catch (e) { note[name] = e instanceof Http ? (e.status === 403 ? 'not allowed' : e.status === 429 ? 'too many requests, try later' : ('error ' + e.status + ' ' + (/"message":\s*"([^"]{0,120})/.exec(e.body) || ['', ''])[1]).trim()) : 'error ' + String((e as Error).message).slice(0, 80); if (e instanceof Http && e.status === 401) throw e; }
}

const G = 'https://health.googleapis.com/v4/';
async function pullGoogle(tok: string, a: Ask, note: Json): Promise<Days> {
  const days: Days = {}, end = plus(a.to, 1);
  const list = async (type: string, method: string, filter: string, size: number) => {
    const out: any[] = []; let page = '';
    for (let i = 0; i < 12; i++) { const j = await api(`${G}users/me/dataTypes/${type}/dataPoints${method}?filter=${q(filter)}&pageSize=${size}${page ? '&pageToken=' + q(page) : ''}`, tok); out.push(...(j.dataPoints || [])); page = j.nextPageToken; if (!page) break; }
    return out;
  };
  /* The docs name daily filters both ways (daily_resting_heart_rate and dailyRestingHeartRate), so fall back to the other one */
  const daily = async (type: string, snake: string, camel: string) => {
    const f = (n: string) => `${n}.date >= "${a.from}" AND ${n}.date < "${end}"`;
    try { return await list(type, '', f(snake), 200); } catch (e) { if (e instanceof Http && e.status === 400) return list(type, '', f(camel), 200); throw e; }
  };
  await Promise.all([
    part(note, 'sleep', async () => {
      const pts = await list('sleep', ':reconcile', `sleep.interval.civil_end_time >= "${a.from}" AND sleep.interval.civil_end_time < "${end}"`, 25); let n = 0;
      const best: Record<string, number> = {};
      for (const p of pts) {
        const s = p.sleep; if (!s || !s.interval) continue; const m = num(s.summary && s.summary.minutesAsleep); if (!m || (s.metadata && s.metadata.nap)) continue;
        const f = wall(s.interval.endTime, secs(s.interval.endUtcOffset)), d = f.slice(0, 10), rank = (s.metadata && s.metadata.mainSleep ? 1e4 : 0) + m; if (best[d] >= rank) continue; best[d] = rank;
        const st = (t: string) => { const x = (s.summary.stagesSummary || []).find((y: any) => y.type === t); return x ? round(x.minutes) : undefined; };
        dayOf(days, d).sl = { m: Math.round(m), b: round(s.summary.minutesInSleepPeriod), d: st('DEEP'), r: st('REM'), l: st('LIGHT'), a: round(s.summary.minutesAwake), s: wall(s.interval.startTime, secs(s.interval.startUtcOffset)), f }; n++;
      }
      return n;
    }),
    part(note, 'hrv', async () => { let n = 0; for (const p of await daily('daily-heart-rate-variability', 'daily_heart_rate_variability', 'dailyHeartRateVariability')) { const v = p.dailyHeartRateVariability, d = v && gDate(v.date), x = v && round(v.averageHeartRateVariabilityMilliseconds, 1); if (d && x) { dayOf(days, d).hrv = x; n++; } } return n; }),
    part(note, 'resting', async () => { let n = 0; for (const p of await daily('daily-resting-heart-rate', 'daily_resting_heart_rate', 'dailyRestingHeartRate')) { const v = p.dailyRestingHeartRate, d = v && gDate(v.date), x = v && round(v.beatsPerMinute); if (d && x) { dayOf(days, d).rhr = x; n++; } } return n; }),
    part(note, 'steps', async () => {
      const cd = (d: string) => { const [year, month, day] = d.split('-').map(Number); return { date: { year, month, day } }; }; let n = 0;
      const j = await api(`${G}users/me/dataTypes/steps/dataPoints:dailyRollUp`, tok, { range: { start: cd(a.from), end: cd(end) }, windowSizeDays: 1 });
      for (const p of j.rollupDataPoints || []) { const d = gDate(p.civilStartTime && p.civilStartTime.date), v = p.steps && num(p.steps.countSum ?? p.steps.count_sum); if (d && v !== undefined) { dayOf(days, d).st = Math.round(v); n++; } }
      return n;
    }),
    part(note, 'heart rate', async () => {
      let n = 0;
      for (const h of a.hr) {
        const j = await api(`${G}users/me/dataTypes/heart-rate/dataPoints:rollUp`, tok, { range: { startTime: h.a, endTime: h.b }, windowSize: '300s', pageSize: 400 }), t0 = Date.parse(h.a), out: number[][] = [];
        for (const p of j.rollupDataPoints || []) { const v = p.heartRate && round(p.heartRate.beatsPerMinuteAvg); if (v) out.push([Math.round((Date.parse(p.startTime) - t0) / 6e4), v]); }
        if (out.length) { dayOf(days, h.d).hr = out.sort((x, y) => x[0] - y[0]); n += out.length; }
      }
      return n;
    }),
    part(note, 'runs', async () => {
      const pts = await list('exercise', ':reconcile', `exercise.interval.civil_start_time >= "${a.from}T00:00:00" AND exercise.interval.civil_start_time < "${end}T00:00:00"`, 25); let n = 0;
      for (const p of pts) {
        const e = p.exercise; if (!e || !e.interval || !isRun(e.exerciseType)) continue; const m = e.metricsSummary || {}, s = wall(e.interval.startTime, secs(e.interval.startUtcOffset)), z = m.heartRateZoneDurations;
        const id = String(p.name || p.dataPointName || '').split('/').pop() || s;
        const r: Run = { id, s, sec: Math.round(secs(e.activeDuration) || (Date.parse(e.interval.endTime) - Date.parse(e.interval.startTime)) / 1000), mi: round((num(m.distanceMillimeters) || 0) / 1000 / MI, 2) || 0, n: e.displayName, el: round((num(m.elevationGainMillimeters) || 0) / 1000), hr: round(m.averageHeartRateBeatsPerMinute), gps: !!(e.exerciseMetadata && e.exerciseMetadata.hasGps) };
        if (z) r.z = [z.lightTime, z.moderateTime, z.vigorousTime, z.peakTime].map(secs).map(Math.round);
        const sp = (e.splits || []).filter((x: any) => Math.abs((num(x.metricsSummary && x.metricsSummary.distanceMillimeters) || 0) / 1000 - MI) < 20).map((x: any) => Math.round(secs(x.activeDuration) || (Date.parse(x.endTime) - Date.parse(x.startTime)) / 1000)); if (sp.length) r.sp = sp;
        const day = dayOf(days, s.slice(0, 10)); (day.runs || (day.runs = [])).push(r); n++;
      }
      return n;
    }),
  ]);
  return days;
}
async function pullWhoop(tok: string, a: Ask, note: Json): Promise<Days> {
  const days: Days = {}, W = 'https://api.prod.whoop.com/developer/v2/', woke: Record<string, string> = {};
  const list = async (path: string) => { const out: any[] = []; let next = ''; for (let i = 0; i < 12; i++) { const j = await api(`${W}${path}?limit=25&start=${q(a.from + 'T00:00:00.000Z')}&end=${q(plus(a.to, 2) + 'T00:00:00.000Z')}${next ? '&nextToken=' + q(next) : ''}`, tok); out.push(...(j.records || [])); next = j.next_token; if (!next) break; } return out; };
  const mins = (v: any) => Math.round((num(v) || 0) / 6e4);
  await part(note, 'sleep', async () => {
    let n = 0;
    for (const s of await list('activity/sleep')) {
      if (s.nap || !s.score || !s.score.stage_summary) continue; const o = offOf(s.timezone_offset), g = s.score.stage_summary, f = wall(s.end, o), d = f.slice(0, 10); woke[s.id] = d;
      const l = mins(g.total_light_sleep_time_milli), dp = mins(g.total_slow_wave_sleep_time_milli), r = mins(g.total_rem_sleep_time_milli);
      dayOf(days, d).sl = { m: l + dp + r, b: mins(g.total_in_bed_time_milli), d: dp, r, l, a: mins(g.total_awake_time_milli), s: wall(s.start, o), f, q: round(s.score.sleep_performance_percentage) }; n++;
    }
    return n;
  });
  await part(note, 'recovery', async () => { let n = 0; for (const r of await list('recovery')) { const c = r.score; if (!c) continue; const day = dayOf(days, woke[r.sleep_id] || String(r.created_at).slice(0, 10)); day.hrv = round(c.hrv_rmssd_milli, 1); day.rhr = round(c.resting_heart_rate); day.sc = round(c.recovery_score); n++; } return n; });
  await part(note, 'runs', async () => {
    let n = 0;
    for (const w of await list('activity/workout')) { if (!isRun(w.sport_name) || !w.score) continue; const s = wall(w.start, offOf(w.timezone_offset)), c = w.score, z = c.zone_durations, day = dayOf(days, s.slice(0, 10));
      const r: Run = { id: String(w.id), s, sec: Math.round((Date.parse(w.end) - Date.parse(w.start)) / 1000), mi: round((num(c.distance_meter) || 0) / MI, 2) || 0, el: round(c.altitude_gain_meter), hr: round(c.average_heart_rate), hx: round(c.max_heart_rate) };
      if (z) r.z = [mins(z.zone_one_milli) + mins(z.zone_two_milli), mins(z.zone_three_milli), mins(z.zone_four_milli), mins(z.zone_five_milli)].map((x) => x * 60);
      (day.runs || (day.runs = [])).push(r); n++; }
    return n;
  });
  return days;
}
async function pullOura(tok: string, a: Ask, note: Json): Promise<Days> {
  const days: Days = {}, O = 'https://api.ouraring.com/v2/usercollection/', range = `start_date=${a.from}&end_date=${plus(a.to, 1)}`;
  const list = async (path: string) => { const out: any[] = []; let next = ''; for (let i = 0; i < 12; i++) { const j = await api(O + path + (next ? '&next_token=' + q(next) : ''), tok); out.push(...(j.data || [])); next = j.next_token; if (!next) break; } return out; };
  const m = (v: any) => Math.round((num(v) || 0) / 60);
  await Promise.all([
    part(note, 'sleep', async () => { let n = 0; for (const s of await list('sleep?' + range)) { if (s.type !== 'long_sleep' || !s.total_sleep_duration) continue; const d = dayOf(days, s.day); if (d.sl && d.sl.m >= m(s.total_sleep_duration)) continue; d.sl = { m: m(s.total_sleep_duration), b: m(s.time_in_bed), d: m(s.deep_sleep_duration), r: m(s.rem_sleep_duration), l: m(s.light_sleep_duration), a: m(s.awake_time), s: String(s.bedtime_start).slice(0, 16), f: String(s.bedtime_end).slice(0, 16) }; d.hrv = round(s.average_hrv, 1); d.rhr = round(s.lowest_heart_rate); n++; } return n; }),
    part(note, 'readiness', async () => { let n = 0; for (const r of await list('daily_readiness?' + range)) if (r.score) { dayOf(days, r.day).sc = round(r.score); n++; } return n; }),
    part(note, 'steps', async () => { let n = 0; for (const r of await list('daily_activity?' + range)) if (r.steps != null) { dayOf(days, r.day).st = round(r.steps); n++; } return n; }),
    part(note, 'heart rate', async () => { let n = 0; for (const h of a.hr) { const by: Record<number, number[]> = {}, t0 = Date.parse(h.a); for (const p of await list(`heartrate?start_datetime=${q(h.a)}&end_datetime=${q(h.b)}`)) { const k = Math.floor((Date.parse(p.timestamp) - t0) / 3e5) * 5; if (k >= 0 && p.bpm) (by[k] || (by[k] = [])).push(p.bpm); } const out = Object.entries(by).map(([k, v]) => [Number(k), Math.round(v.reduce((x, y) => x + y, 0) / v.length)]); if (out.length) { dayOf(days, h.d).hr = out.sort((x, y) => x[0] - y[0]); n += out.length; } } return n; }),
    part(note, 'runs', async () => { let n = 0; for (const w of await list('workout?' + range)) { if (!isRun(w.activity)) continue; const d = dayOf(days, w.day); (d.runs || (d.runs = [])).push({ id: String(w.id), s: String(w.start_datetime).slice(0, 16), sec: Math.round((Date.parse(w.end_datetime) - Date.parse(w.start_datetime)) / 1000), mi: round((num(w.distance) || 0) / MI, 2) || 0 }); n++; } return n; }),
  ]);
  return days;
}
/* What the Health Auto Export app posts, or a plain {"days":[{"d":"2026-12-30","sleep":476,"hrv":58,"rhr":52,"steps":8000}]} from a Shortcut */
function fromApple(b: Json): Days {
  const days: Days = {}, day = (s: any) => { const d = String(s || '').slice(0, 10); return /^\d{4}-\d\d-\d\d$/.test(d) ? d : ''; };
  for (const x of (Array.isArray(b.days) ? b.days : []).slice(0, 120)) { const d = day(x.d); if (!d) continue; const o = dayOf(days, d); if (num(x.sleep)) o.sl = { m: round(x.sleep)! }; if (num(x.hrv)) o.hrv = round(x.hrv, 1); if (num(x.rhr)) o.rhr = round(x.rhr); if (num(x.steps) !== undefined) o.st = round(x.steps); }
  const data = b.data || {}, mean: Record<string, number[]> = {};
  for (const m of Array.isArray(data.metrics) ? data.metrics : []) for (const p of Array.isArray(m.data) ? m.data : []) {
    const d = day(p.date); if (!d) continue; const o = dayOf(days, d);
    if (m.name === 'step_count') o.st = Math.round((o.st || 0) + (num(p.qty) || 0));
    else if (m.name === 'resting_heart_rate') o.rhr = round(p.qty);
    else if (m.name === 'heart_rate_variability') { const l = mean[d] || (mean[d] = []); if (num(p.qty)) l.push(num(p.qty)!); if (l.length) o.hrv = round(l.reduce((x, y) => x + y, 0) / l.length, 1); }
    else if (m.name === 'heart_rate') { const v = round(p.Avg ?? p.avg ?? p.qty), t = String(p.date).match(/ (\d\d):(\d\d)/); if (v && t) { const l = o.hr || (o.hr = []), k = Math.floor((Number(t[1]) * 60 + Number(t[2])) / 5) * 5; if (!l.length || l[l.length - 1][0] !== k) l.push([k, v]); } }
    else if (m.name === 'sleep_analysis') { const h = (v: any) => num(v) === undefined ? undefined : Math.round(num(v)! * 60), dp = h(p.deep), r = h(p.rem), l = h(p.core), tot = h(p.totalSleep) || h(p.asleep) || (dp || 0) + (r || 0) + (l || 0); if (tot) { const w = day(p.sleepEnd) || d; dayOf(days, w).sl = { m: tot, b: h(p.inBed) || undefined, d: dp, r, l, a: h(p.awake), s: String(p.sleepStart || '').slice(0, 16).replace(' ', 'T') || undefined, f: String(p.sleepEnd || '').slice(0, 16).replace(' ', 'T') || undefined }; } }
  }
  for (const w of Array.isArray(data.workouts) ? data.workouts : []) {
    if (!isRun(w.name)) continue; const d = day(w.start); if (!d) continue; const t = (s: any) => Date.parse(String(s).replace(/^(\S+) (\S+) ([+-]\d\d)(\d\d)$/, '$1T$2$3:$4')), dist = w.distance || {}, km = /km/i.test(dist.units), o = dayOf(days, d), up = w.elevationUp || {};
    (o.runs || (o.runs = [])).push({ id: String(w.id || w.start), s: String(w.start).slice(0, 16).replace(' ', 'T'), sec: Math.round(num(w.duration) || (t(w.end) - t(w.start)) / 1000 || 0), mi: round((num(dist.qty) || 0) / (km ? 1.609344 : 1), 2) || 0, el: round((num(up.qty) || 0) * (/ft/i.test(up.units) ? 0.3048 : 1)), hr: round((w.avgHeartRate || {}).qty) });
  }
  for (const [d, o] of Object.entries(days)) if (!Object.keys(o).length) delete days[d];
  return days;
}
async function keep(code: string, src: string, days: Days) {
  const rows = Object.entries(days).filter(([, v]) => Object.keys(v).length).map(([d, data]) => ({ code, src, d, data, updated_at: new Date().toISOString() })); if (!rows.length) return;
  /* a day read again without its heart-rate curve keeps the curve it had */
  const old: any[] = await db(`block80_health?code=eq.${q(code)}&src=eq.${q(src)}&d=in.(${rows.map((r) => r.d).join(',')})&select=d,data`) || [], had = new Map(old.map((o) => [o.d, o.data]));
  for (const r of rows) r.data = { ...(had.get(r.d) || {}), ...JSON.parse(JSON.stringify(r.data)) };
  await db('block80_health?on_conflict=code,src,d', { method: 'POST', body: JSON.stringify(rows) }, 'resolution=merge-duplicates,return=minimal');
}

/* ---------- what the app can ask for ---------- */
const okDay = (s: any) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s));
async function statusOf(code: string) {
  const rows: any[] = await db(`block80_link?code=eq.${q(code)}`) || [], out: Json = {};
  for (const [k, s] of Object.entries(SRC)) { const r = rows.find((x) => x.src === k); out[k] = { keys: ready(s), on: !!(r && (r.access || r.refresh)), error: r ? r.error : null, synced: r ? r.synced : null }; }
  const ap = rows.find((x) => x.src === 'apple'); out.apple = { keys: true, on: !!(ap && ap.synced), error: null, synced: ap ? ap.synced : null, key: await appleKey(code) };
  return out;
}
const ACT: Record<string, (b: Json) => Promise<Json>> = {
  async status(b) { return { v: VERSION, callback: CALLBACK, src: await statusOf(await known(b.code)) }; },
  async connect(b) {
    const code = await known(b.code), s = SRC[b.src]; if (!s) throw new Fail('src', 'Unknown source.'); if (!ready(s)) throw new Fail('keys', 'Add ' + s.id + ' and ' + s.secret + ' to the function\'s secrets first.', 424);
    let back = ''; try { const u = new URL(b.back); if (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') back = u.origin + u.pathname; } catch { /* checked below */ } if (!back) throw new Fail('back', 'Bad return address.');
    const state = crypto.randomUUID().replace(/-/g, ''); await putLink({ code, src: b.src, state, state_at: new Date().toISOString(), back });
    return { url: s.auth + '?' + new URLSearchParams({ client_id: env(s.id), redirect_uri: CALLBACK, response_type: 'code', scope: s.scope, state, ...(s.extra || {}) }) };
  },
  async sync(b) {
    const code = await known(b.code), today = okDay(b.to) ? b.to : new Date().toISOString().slice(0, 10), low = plus(today, -88), from = okDay(b.from) && b.from > low ? b.from : low;
    const hr = (Array.isArray(b.hr) ? b.hr : []).filter((h: any) => h && okDay(h.d) && !isNaN(Date.parse(h.a)) && !isNaN(Date.parse(h.b)) && Date.parse(h.b) - Date.parse(h.a) <= 26 * 36e5).slice(0, 3), notes: Json = {};
    const links: any[] = (await db(`block80_link?code=eq.${q(code)}`) || []).filter((l: any) => SRC[l.src] && (l.access || l.refresh));
    await Promise.all(links.map(async (l) => {
      const note: Json = notes[l.src] = {};
      try { const days = await SRC[l.src].pull(await fresh(l), { from, to: today, hr }, note); await keep(code, l.src, days); await putLink({ code, src: l.src, synced: new Date().toISOString(), error: null }); }
      catch (e) { const gone = (e instanceof Fail && e.why === 'expired') || (e instanceof Http && e.status === 401); await putLink({ code, src: l.src, error: gone ? 'expired' : String((e as Error).message).slice(0, 200), ...(gone ? { access: null, refresh: null } : {}) }); note.all = gone ? 'expired' : 'error'; }
    }));
    const rows = await db(`block80_health?code=eq.${q(code)}&d=gte.${from}&select=src,d,data&order=d`);
    return { v: VERSION, src: await statusOf(code), notes, days: rows || [] };
  },
  /* The GPS track of one Fitbit run, as the TCX file Google hands out */
  async route(b) {
    const code = await known(b.code), l = await getLink(code, 'google'); if (!l || !/^[A-Za-z0-9_-]{1,80}$/.test(String(b.id))) throw new Fail('route', 'No route for this run.', 404);
    try { return { tcx: await api(`${G}users/me/dataTypes/exercise/dataPoints/${b.id}:exportExerciseTcx?alt=media`, await fresh(l), undefined, true) }; }
    catch (e) { throw e instanceof Http ? new Fail('route', e.status === 403 ? 'Location wasn\'t allowed when you signed in. Reconnect Fitbit and tick it.' : 'Google has no route for this run.', 404) : e; }
  },
  async disconnect(b) {
    const code = await known(b.code), l = await getLink(code, String(b.src));
    if (l && b.src === 'google' && (l.refresh || l.access)) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: l.refresh || l.access }) }).catch(() => {});
    await db(`block80_link?code=eq.${q(code)}&src=eq.${q(b.src)}`, { method: 'DELETE' }); await db(`block80_health?code=eq.${q(code)}&src=eq.${q(b.src)}`, { method: 'DELETE' });
    return { v: VERSION, src: await statusOf(code) };
  },
};
async function callback(u: URL): Promise<Response> {
  const state = u.searchParams.get('state') || '', l = /^[a-f0-9]{32}$/.test(state) ? ((await db(`block80_link?state=eq.${state}`)) || [])[0] : null;
  if (!l || Date.now() - Date.parse(l.state_at) > 15 * 6e4) return new Response('This sign-in link has expired. Go back to Blocks and tap Connect again.', { status: 400 });
  const go = (x: string) => new Response(null, { status: 302, headers: { Location: l.back + '?' + x } }), s = SRC[l.src], code = u.searchParams.get('code');
  if (!code) { await putLink({ code: l.code, src: l.src, state: null }); return go('linkerr=' + q(l.src)); }
  try { const j = await token(s, { grant_type: 'authorization_code', code, redirect_uri: CALLBACK }); await putLink({ code: l.code, src: l.src, state: null, ...kept(j, l) }); return go('linked=' + q(l.src)); }
  catch (e) { await putLink({ code: l.code, src: l.src, state: null, error: String((e as Error).message).slice(0, 200) }); return go('linkerr=' + q(l.src)); }
}
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '86400' };
const say = (o: Json, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export async function handle(req: Request): Promise<Response> {
  const u = new URL(req.url), act = u.pathname.replace(/\/+$/, '').split('/').pop() || '';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    if (act === 'callback') return await callback(u);
    if (req.method !== 'POST') return say({ v: VERSION, ok: true });
    const raw = await req.text(); if (raw.length > 8e6) throw new Fail('big', 'Too much at once. Export fewer days.', 413); let b: Json; try { b = JSON.parse(raw); } catch { throw new Fail('json', 'Send JSON.'); }
    if (act === 'apple') {
      const k = u.searchParams.get('key') || '', codes: any[] = await db('block80_sync?select=code') || []; let code = ''; for (const c of codes) if (await appleKey(c.code) === k) code = c.code; if (!code) throw new Fail('key', 'Wrong key.', 401);
      const days = fromApple(b); await keep(code, 'apple', days); await putLink({ code, src: 'apple', synced: new Date().toISOString() }); return say({ ok: true, days: Object.keys(days).length });
    }
    if (!Object.hasOwn(ACT, act)) throw new Fail('what', 'Unknown request.', 404); return say(await ACT[act](b));
  } catch (e) { return e instanceof Fail ? say({ error: e.why, message: e.message }, e.status) : say({ error: 'server', message: 'Something went wrong in the health function.' }, 500); }
}
Deno.serve(handle);
