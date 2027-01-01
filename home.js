/* Blocks home: the dashboard. model(d) gathers one day from your log (data) and from Health, and every card draws from that object, never from storage. */
'use strict';
window.Home = (() => {
  const box = () => $('#v-home'), day = d => key(d);
  let moOff = null, pick = '', mv = '', az = -.6, zoomT = null;

  /* ================= model ================= */
  const goalsOf = () => ({water:S().gw || 4000, protein:S().protein || 0, sleep:S().gsl || 480, steps:S().gst || 8000});
  const DEF_SUP = [{id:'creatine', n:'Creatine', q:'5 g'}], supList = () => S().sup || DEF_SUP;
  const hard = (d, r) => { const p = d >= START() ? planFor(d) : null; return r.eff >= 4 || !!(p && p.run && /Interval|Tempo|Race/.test(p.run.kind)); };
  /* Training load: about a minute of work each. Runs by time (hard ones count more), lifts by sets */
  function loadOn(d){ const r = peek(d); if (!r) return 0; const run = r.run && r.run.dist ? (r.run.sec ? r.run.sec / 60 : r.run.dist * 12) * (hard(d, r.run) ? 1.6 : 1) : 0; return run + r.lifts.filter(wkSets).length * 2.2; }
  function fitness(d){
    const ks = Object.keys(data.days).filter(k => k <= day(d) && dayKeyUsed(k)).sort(); if (!ks.length) return {none:true};
    const a = parseKey(ks[0]), n = dayDiff(a, d) + 1; if (n < 35) return {wait:35 - n, n};
    const L = Array.from({length:n}, (_, i) => loadOn(addDays(a, i))); let c = L.slice(0, 21).reduce((x, y) => x + y, 0) / 21; const all = L.map(x => c += (x - c) / 28), pts = [];
    for (let i = n - 1; i >= 0 && pts.length < 12; i -= 7) pts.unshift({d:addDays(a, i), v:all[i]});
    const was = all[n - 1 - 28], pct = was > 0 ? Math.round((all[n - 1] / was - 1) * 100) : 0; return {pct, pts};
  }
  function muscles(d){ const o = {}; for (let i = 0; i < 7; i++) { const r = peek(addDays(d, -i)); if (r) for (const L of r.lifts) if (wkSets(L)) { const m = muscleOf(L.ex); o[m] = (o[m] || 0) + 1; for (const h of helpersOf(L.ex)) o[h] = (o[h] || 0) + .5; } } return MUSCLES.map(m => [m, o[m] || 0]).filter(x => x[1]).sort((x, y) => y[1] - x[1]); }
  /* The training block a day sits in: base, build and taper weeks counted back from the next key race */
  function block(d){
    if (!S().season) { const w = weekNo(d), n = S().deload; return w < 1 ? null : n ? {name:'Training block', i:(w - 1) % n + 1, n, sub:'Deload in week ' + n} : {name:'Training', i:w, n:0}; }
    const w = seasonWeek(d); if (w < 0) return null; const rs = seasonRaces().filter(r => r.a), next = rs.find(r => r.d >= day(d)), prev = rs.filter(r => r.d < day(d)).pop(), wk = r => seasonWeek(parseKey(r.d));
    if (!next) return {name:'Off-season', i:prev ? w - wk(prev) : w + 1, n:0}; const N = wk(next), P = prev ? wk(prev) : -1, sub = 'Building to ' + next.n, of = (name, a, b) => ({name, i:w - a + 1, n:b - a + 1, sub});
    if (w === P) return {name:'Recovery', i:1, n:1, sub:'After ' + prev.n}; if (w >= N - 1) return of('Race taper', Math.max(P + 1, N - 1), N); const a = P + 1, b = N - 2, bs = b - a + 1 >= 10 ? b - 5 : a;
    return w < bs ? of('Base', a, bs - 1) : of(b - a < 3 ? 'Between races' : 'Build', bs, b);
  }
  function month(off){
    const f = new Date(TODAY.getFullYear(), TODAY.getMonth() + off, 1), n = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate(); let done = 0, left = 0, miss = 0;
    for (let i = 0; i < n; i++) { const d = addDays(f, i), got = dayLogged(d), pl = d >= START() && dayPlanned(d); if (got) done++; else if (pl) { if (d >= TODAY) left++; else miss++; } }
    return {f, n, done, left, miss};
  }
  /* When a pair reaches 500 miles if you run what the plan says. Later pairs would share the load, so only the pair in use gets a date */
  function shoeEnd(x, m){ if (S().shoe !== x.id || m >= 500) return ''; for (let i = 0; i < 420; i++) { const d = addDays(TODAY, i), p = d >= START() && !(peek(d) && peek(d).run) ? planFor(d) : null; if (p && p.run && p.run.dist) { m += p.run.dist; if (m >= 500) return new Intl.DateTimeFormat('en-US', {month:'long', year:d.getFullYear() === TODAY.getFullYear() ? undefined : 'numeric'}).format(d); } } return ''; }
  function supStreak(d){ let n = 0; for (let i = 0; i < 1000; i++) { const r = peek(addDays(d, -i)); if (r && r.spd) n++; else if (i) break; } return n; }
  function goals(d, h){
    const r = peek(d) || {}, T = goalsOf(), go = r.go || {}, live = !h.sample && !h.off, G = [
      {k:'water', n:'Water', v:r.wa || 0, t:T.water, of:fmtN((r.wa || 0) / 1000, 2) + ' of ' + litres(T.water)}, T.protein && {k:'protein', n:'Protein', v:r.pr || 0, t:T.protein, of:(r.pr || 0) + ' of ' + T.protein + ' g'},
      (S().rc && (day(d) >= S().rc || r.kc)) && calRow(d, r),
      {k:'sleep', n:'Sleep', v:live && h.sl ? h.sl.m : 0, t:T.sleep, txt:v => Health.dur(v), auto:live && !!h.sl}, {k:'steps', n:'Steps', v:live && h.st || 0, t:T.steps, txt:v => fmtN(v, 0), auto:live && h.st != null}].filter(Boolean);
    for (const g of G) { g.met = g.t > 0 && g.v >= g.t * (g.k === 'cal' ? .95 : 1); g.done = go[g.k] != null ? go[g.k] : g.met; g.f = g.done ? 1 : g.t ? Math.min(1, g.v / g.t) : 0; } return G;
  }
  /* Calories: until maintenance is known there is no target, and the tick means the day is fully logged */
  function calRow(d, r){ const t = calGoal(d), v = r.kc || 0, done = (r.go || {}).cal; return {k:'cal', n:'Calories', v, t, of:t ? fmtN(v, 0) + ' of ' + fmtN(t, 0) + (v > t * 1.05 ? ', ' + fmtN(v - t, 0) + ' over' : ' kcal') : v ? fmtN(v, 0) + ' kcal' + (done ? ', all logged' : '. Tap when that\'s everything') : 'Log what you eat'}; }
  const litres = v => fmtN(v / 1000, 2) + ' L';
  function model(d){
    const k = day(d), h = Health.day(k), p = d >= START() ? planFor(d) : null, r = peek(d) || blankRec();
    return {d, k, h, today:k === key(TODAY), future:d > TODAY, ready:d > TODAY ? {none:true} : Health.readiness(k), plan:p, done:dayLogged(d), rec:r, goals:goals(d, h), sups:supList().map(s => Object.assign({on:!!(r.sp || {})[s.id]}, s)), streak:supStreak(d),
      fit:fitness(d > TODAY ? TODAY : d), mus:muscles(d > TODAY ? TODAY : d), rc:recomp(d), run:Health.latestRun(d > TODAY ? key(TODAY) : k), shoes:liveShoes().map(x => { const m = shoeMi(x); return {x, m, end:shoeEnd(x, m)}; }), block:block(d), next:S().season ? nextRace(d) : null};
  }

  /* ================= small parts ================= */
  const TAG = '<span class="hsample">Sample</span>', chev = '<path d="M9 5l7 7-7 7"/>', svg = (p, c) => '<svg viewBox="0 0 24 24" aria-hidden="true"' + (c ? ' class="' + c + '"' : '') + '>' + p + '</svg>';
  const card = (id, title, body, o = {}) => '<section class="hc hc-' + id + '" aria-labelledby="hh-' + id + '"><header><h2 id="hh-' + id + '">' + title + '</h2>' + (o.sample ? TAG : '') + (o.act || '') + '</header>' + body + '</section>';
  const act = (a, t, l) => '<button class="hact" type="button" data-h="' + a + '"' + (l ? ' aria-label="' + l + '"' : '') + '>' + t + '</button>';
  const empty = (t, sub, btn) => '<div class="hempty"><b>' + t + '</b><p>' + sub + '</p>' + (btn || '') + '</div>';
  const connectBtn = () => '<button class="btn small primary" type="button" data-h="connect">Connect Fitbit</button>';
  const ring = (f, label) => '<svg class="hring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20"/><circle class="on" cx="24" cy="24" r="20" pathLength="100" stroke-dasharray="' + (f * 100).toFixed(1) + ' 100"' + (f ? '' : ' visibility="hidden"') + '/></svg>' + (label || '');
  function gauge(score){
    const n = 41, a0 = -215, a1 = 35; let h = ''; for (let i = 0; i < n; i++) { const a = (a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180, on = score != null && i / (n - 1) * 100 <= score, r = on ? 80 : 84; h += '<line' + (on ? ' class="on"' : '') + ' x1="' + (100 + Math.cos(a) * r).toFixed(1) + '" y1="' + (100 + Math.sin(a) * r).toFixed(1) + '" x2="' + (100 + Math.cos(a) * 95).toFixed(1) + '" y2="' + (100 + Math.sin(a) * 95).toFixed(1) + '"/>'; }
    return '<svg class="hgauge" viewBox="0 0 200 172" role="img" aria-label="Readiness ' + (score == null ? 'not known yet' : score + ' out of 100') + '">' + h + '<text x="100" y="118" text-anchor="middle">' + (score == null ? '–' : score) + '</text></svg>';
  }
  const clockOf = m => { const h = Math.floor(m / 60) % 24; return (h % 12 || 12) + ':' + pad(Math.round(m) % 60) + (h < 12 ? ' AM' : ' PM'); };

  /* ================= cards ================= */
  const SAY = {push:['You\'re ready to push.', 'Ready to push'], steady:['You\'re good to train as planned.', 'Train as planned'], light:['Take it a bit easier today.', 'Ease off a little'], rest:['Make today an easy one.', 'Keep it easy']}, WAS = {push:'You were ready to push.', steady:'You were good to train as planned.', light:'A day to ease off a little.', rest:'A day to keep easy.'};
  function sessionLine(m){
    const p = m.plan; if (!p) return {t:'Your plan starts ' + fShort.format(START()), s:''}; const tg = p.run && p.run.dist ? runTarget(p.run, m.d, p.title) : null, run = p.run && p.run.dist ? fmtDist(p.run.dist) + (tg ? ', about ' + mmss(tg.time * 1000) : '') : '', n = p.ex.reduce((a, e) => a + e.s, 0), sets = n ? p.ex.length + ' exercises, ' + n + ' sets' : '';
    return {t:p.title.replace(' · ', ', '), s:[run, sets].filter(Boolean).join(', then ') || p.focus, rest:!p.ex.length && !p.run};
  }
  function hero(m){
    const R = m.ready, h = new Date().getHours(), hi = 'Good ' + (h < 5 || h >= 17 ? 'evening' : h < 12 ? 'morning' : 'afternoon'), nm = S().nm || 'Sai', s = sessionLine(m), known = R.score != null;
    const line = known ? (m.today ? SAY[R.level][0] : WAS[R.level]) : m.future ? 'Here\'s what\'s planned.' : m.today ? (s.rest ? 'Today is a rest day.' : 'Here\'s your day.') : '';
    let why = ''; if (known) { const lead = R.parts.filter(p => p.k !== 'quality').sort((a, b) => R.level === 'push' || R.level === 'steady' ? b.v * b.w - a.v * a.w : a.v - b.v).slice(0, 2), N = {hrv:'HRV is ', rhr:'resting heart rate is ', sleep:'you '}; why = lead.map(p => N[p.k] + (p.say || p.t)).join(' and '); why = why.charAt(0).toUpperCase() + why.slice(1) + '.'; if (R.sore) why += ' Your legs are sore, so the score is lower.'; if (R.learn != null) why += ' Still learning your normal: ' + R.learn + ' of ' + Health.NEED + ' nights.'; }
    else if (R.learn != null) why = 'Learning your normal: ' + R.learn + ' of ' + Health.NEED + ' nights so far.'; else if (R.off) why = 'Connect Fitbit to see your readiness here.'; else if (m.today && Health.bodyLive()) why = 'Last night hasn\'t come in yet. Open the Google Health app so your Fitbit syncs.';
    return '<section class="hhero"><div class="hdate"><button type="button" data-h="prev" aria-label="Previous day">' + svg('<path d="M15 5l-7 7 7 7"/>') + '</button><label><span>' + new Intl.DateTimeFormat('en-US', {weekday:'long', month:'long', day:'numeric', year:m.d.getFullYear() === TODAY.getFullYear() ? undefined : 'numeric'}).format(m.d) + '</span><input type="date" id="hDate" value="' + m.k + '" aria-label="Pick a date"></label><button type="button" data-h="next" aria-label="Next day">' + svg(chev) + '</button>' + (m.today ? '' : '<button type="button" class="htoday" data-h="today">Today</button>') + '</div>' +
      '<div class="hhello"><h1>' + (m.today ? hi + ', ' + esc(nm) + '.' : m.future ? 'Coming up.' : 'Looking back.') + (line ? ' <span>' + line + '</span>' : '') + '</h1></div>' + (why ? '<p class="hwhy">' + why + '</p>' : '') +
      '<div class="hscore">' + gauge(known ? R.score : null) + '<b>' + (known ? SAY[R.level][1] : 'No score yet') + '</b>' + (R.sample && known ? TAG.replace('Sample', 'Sample score') : '') + '</div>' +
      '<button class="hsess" type="button" data-h="open"><span><small>' + (m.done ? 'Done' : m.today ? 'Today\'s session' : m.future ? 'Planned' : m.plan && !s.rest ? 'Not logged' : 'Plan') + '</small><b>' + esc(s.t) + '</b>' + (s.s ? '<em>' + esc(s.s) + '</em>' : '') + '</span>' + (m.done ? svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>') : svg(chev)) + '</button></section>';
  }
  function banner(m){
    const st = Health.state(), exp = Object.keys(st.src).find(k => st.src[k] && st.src[k].error === 'expired');
    if (exp) return '<div class="hban"><p><b>' + Health.NAMES[exp] + ' needs you to sign in again.</b> Your past days are safe.</p><button class="btn small primary" type="button" data-h="connect">Reconnect</button></div>';
    if (!Health.samples() || Health.bodyLive()) return '';
    return '<div class="hban"><p><b>Cards marked Sample show made-up numbers.</b> Training, goals, supplements and shoes are your own.</p><div class="btnrow">' + connectBtn() + '<button class="btn small" type="button" data-h="hide">Hide samples</button></div></div>';
  }
  function spark(k, f, tone){ const v = []; for (let i = 13; i >= 0; i--) { const x = Health.day(key(addDays(parseKey(k), -i))); v.push(f(x)); } const ok = v.filter(x => x != null); if (ok.length < 3) return '<svg class="hspark" viewBox="0 0 100 28" aria-hidden="true"></svg>'; const a = Math.min(...ok), b = Math.max(...ok), y = x => 24 - (x - a) / (b - a || 1) * 20, pts = v.map((x, i) => x == null ? null : [i / 13 * 94 + 3, y(x)]).filter(Boolean), e = pts[pts.length - 1];
    return '<svg class="hspark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="M' + pts.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L') + '"/></svg>'; }
  /* Charts are drawn after the page is laid out, at the width they really get, so their text stays readable on a phone */
  const slot = (kind, c) => '<div class="' + (c || 'hchart') + '" data-chart="' + kind + '"></div>';
  function drawAll(m){
    for (const el of box().querySelectorAll('[data-chart]')) { const W = Math.round(el.clientWidth); if (!W) continue; const k = el.dataset.chart; el.innerHTML = k === 'hr' ? hrChart(m.h, W) : k === 'fit' ? fitChart(m, W) : route3d(m.run, W) + '<p class="hhint">Drag to turn</p>'; }
  }
  const TIP = '<div class="htip" hidden></div>', cross = y => '<g class="cross" visibility="hidden"><line y1="8" y2="' + y + '"/><circle r="5"/></g>';
  function hrChart(h, W){
    const p = h.hr, H = W > 560 ? 236 : 170, x = t => 34 + t / 1440 * (W - 42), hi = Math.max(120, Math.ceil((Math.max(...p.map(q => q[1])) + 5) / 20) * 20), lo = 40, y = v => 10 + (hi - v) / (hi - lo) * (H - 34), grid = []; for (let v = 60; v <= hi; v += 40) grid.push(v);
    let path = '', prev = null; for (const q of p) { path += (prev == null || q[0] - prev > 30 ? 'M' : 'L') + x(q[0]).toFixed(1) + ' ' + y(q[1]).toFixed(1); prev = q[0]; }
    const top = p.reduce((a, q) => q[1] > a[1] ? q : a, p[0]);
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Heart rate through the day, highest ' + top[1] + ' at ' + clockOf(top[0]) + '">' + grid.map(v => '<line class="g" x1="34" x2="' + (W - 8) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/><text x="28" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + v + '</text>').join('') +
      [[0, '12 AM', 'start'], [360, '6 AM', 'middle'], [720, '12 PM', 'middle'], [1080, '6 PM', 'middle']].map(([t, l, a]) => '<text x="' + x(t) + '" y="' + (H - 4) + '" text-anchor="' + a + '">' + l + '</text>').join('') + '<path class="l" d="' + path + '"/>' + cross(H - 24) + '</svg>' + TIP;
  }
  function fitChart(m, W){
    const p = m.fit.pts, H = W > 460 ? 190 : 140, v = p.map(q => q.v), a = Math.min(...v) * .94, b = Math.max(...v) * 1.03, x = i => 8 + i / (v.length - 1) * (W - 16), y = q => 12 + (b - q) / (b - a || 1) * (H - 40), line = v.map((q, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(q).toFixed(1)).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Training load by week"><line class="g" x1="8" x2="' + (W - 8) + '" y1="' + (H - 22) + '" y2="' + (H - 22) + '"/><path class="l" d="' + line + '"/><circle class="e" cx="' + x(v.length - 1) + '" cy="' + y(v[v.length - 1]).toFixed(1) + '" r="5"/><text x="8" y="' + (H - 4) + '">' + fMD.format(p[0].d) + '</text><text x="' + (W - 8) + '" y="' + (H - 4) + '" text-anchor="end">' + (m.today || m.future ? 'Today' : fMD.format(m.d)) + '</text>' + cross(H - 22) + '</svg>' + TIP;
  }
  function recovery(m){
    const h = m.h, R = m.ready; if (h.off) return card('rec', 'Recovery', empty('No sleep or heart data yet', 'Connect Fitbit to fill in sleep, HRV, resting heart rate and the day\'s heart rate.', connectBtn()));
    if (m.future) return card('rec', 'Recovery', empty('Not here yet', 'This fills in after that night\'s sleep.'));
    const note = k => { const p = (R.parts || []).find(x => x.k === k); return p ? '<small class="' + (p.good ? 'ok' : 'low') + '">' + p.t.charAt(0).toUpperCase() + p.t.slice(1) + '</small>' : '<small>' + (k === 'hrv' || k === 'rhr' ? 'Learning your normal' : '') + '</small>'; }, q = Health.quality(h.sl);
    const cell = (l, v, u, k, f) => '<div class="hstat"><span>' + l + '</span><b>' + (v == null ? '–' : v + (u ? '<i>' + u + '</i>' : '')) + '</b>' + (v == null ? '<small>Not recorded</small>' : note(k)) + spark(m.k, f) + '</div>';
    const s = h.sl, parts = s ? [['Deep', s.d], ['REM', s.r], ['Light', s.l], ['Awake', s.a]].filter(x => x[1] > 0) : [], tot = parts.reduce((a, x) => a + x[1], 0);
    return card('rec', 'Recovery', '<div class="hstats">' + cell('Sleep', s ? Health.dur(s.m).replace(/([hm])/g, '<i>$1</i>') : null, '', 'sleep', x => x.sl ? x.sl.m : null) + cell('Sleep quality', q, '%', 'quality', x => Health.quality(x.sl)) + cell('HRV', h.hrv == null ? null : fmtN(h.hrv, 0), ' ms', 'hrv', x => x.hrv) + cell('Resting heart rate', h.rhr == null ? null : fmtN(h.rhr, 0), ' bpm', 'rhr', x => x.rhr) + '</div>' +
      (parts.length > 1 ? '<div class="hstages"><div class="hbar" role="img" aria-label="Sleep stages: ' + parts.map(x => x[0] + ' ' + Health.dur(x[1])).join(', ') + '">' + parts.map(x => '<i class="s' + x[0] + '" style="flex:' + x[1] + '"></i>').join('') + '</div><ul>' + parts.map(x => '<li><i class="s' + x[0] + '"></i>' + x[0] + ' <b>' + Health.dur(x[1]) + '</b></li>').join('') + '</ul>' + (s.s && s.f ? '<p>' + clockOf(toMin(s.s.slice(11, 16)) || 0) + ' to ' + clockOf(toMin(s.f.slice(11, 16)) || 0) + '</p>' : '') + '</div>' : '') +
      '<h3>Heart rate</h3>' + (h.hr ? slot('hr') : '<div class="hchart hnone">' + (m.today ? 'No heart rate yet today' : 'No heart rate for this day') + '</div>'), {sample:h.sample, act:Health.anyOn() ? act('sync', Health.busy() ? 'Syncing…' : 'Sync now') : ''});
  }
  function goalCard(m){
    const n = m.goals.filter(g => g.done).length, li = m.goals.map(g => '<li class="' + (g.done ? 'done' : '') + '"><button type="button" class="hgoal" data-h="goal" data-g="' + g.k + '" role="checkbox" aria-checked="' + g.done + '"' + (m.future ? ' disabled' : '') + '><span class="hr">' + ring(g.f) + (g.done ? svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>') : '') + '</span><span class="tx"><b>' + g.n + '</b><small>' + (g.k === 'sleep' || g.k === 'steps' ? (g.auto ? g.txt(g.v) + ' of ' + g.txt(g.t) : g.done ? g.txt(g.t) + ' goal met' : 'Goal ' + g.txt(g.t) + '. Tap when done') : g.of) + '</small></span></button>' +
      (m.future ? '' : g.k === 'water' ? '<span class="hadd"><button type="button" data-h="water" data-v="-250" aria-label="Remove 250 millilitres"' + (g.v ? '' : ' disabled') + '>−</button><button type="button" data-h="water" data-v="250" aria-label="Add 250 millilitres">+250</button><button type="button" data-h="water" data-v="500" aria-label="Add 500 millilitres">+500</button></span>' : g.k === 'protein' ? '<span class="hadd"><button type="button" data-h="prot" data-v="-10" aria-label="Remove 10 grams"' + (g.v ? '' : ' disabled') + '>−</button><button type="button" data-h="prot" data-v="25" aria-label="Add 25 grams">+25</button><button type="button" data-h="prot" data-v="40" aria-label="Add 40 grams">+40</button></span>' : g.k === 'cal' ? '<span class="hadd"><button type="button" class="food" data-h="food">Add food</button></span>' : '') + '</li>').join('');
    return card('goal', 'Daily goals', '<p class="hsub">' + (m.future ? 'You can tick these on the day.' : n === m.goals.length ? 'All ' + n + ' done.' : n + ' of ' + m.goals.length + ' done') + '</p><ul class="hgoals">' + li + '</ul>', {act:act('goals', 'Edit', 'Edit daily goals')});
  }
  /* Recomp: two weeks of logging, then maintenance, and whether weight holds while lifts go up */
  function rcCard(m){
    const r = m.rc; if (!r || (r.soon && !m.today && !m.future)) return ''; const edit = {act:act('recomp', 'Edit', 'Edit the recomp')}, U = bwU(), big = (a, b) => '<p class="hbig">' + a + ' <span>' + b + '</span></p>';
    if (r.soon) return card('rc', 'Recomp', big(r.soon === 1 ? 'Starts tomorrow.' : 'Starts ' + fShort.format(r.a) + '.', 'Eat as you normally do and log it. After two weeks, this works out how much keeps your weight steady.'), edit);
    const left = RC.days - r.full, need = [[RC.food - r.food, 'food day'], [RC.weigh - r.weigh, 'weigh-in']].filter(x => x[0] > 0).map(x => x[0] + ' more ' + x[1] + (x[0] === 1 ? '' : 's')).join(' and '), rate = r.rate, drift = U === 'lb' ? .45 : .2, lf = r.lifts, amt = fmtN(Math.abs(rate || 0), 1) + ' ' + U + ' a week', fix = r.mt ? 'You\'ve averaged ' + fmtN(Math.round(r.avg / 10) * 10, 0) + ' a day, and about ' + fmtN(r.mt, 0) + ' should hold it.' : '';
    const say = rate == null ? 'Weigh in most mornings to see if it\'s holding.' : rate > drift ? 'Your weight is creeping up, about ' + amt + '. ' + (fix || 'Eat about 150 kcal less a day.') : rate < -drift ? 'Your weight is dropping, about ' + amt + '. ' + (fix || 'Eat about 150 kcal more a day.') : lf.n < 3 ? 'Your weight is holding. Keep adding reps or weight.' : lf.up / lf.n >= .5 ? 'Your weight is holding and your lifts are going up, which is a recomp working.' : 'Your weight is holding, but most lifts haven\'t moved. Check your sleep and protein first.';
    const top = r.ready ? big('Maintenance is about ' + fmtN(r.mt, 0) + ' kcal.', say) + '<p class="hsub">From ' + r.food + ' days of food and ' + r.weigh + ' weigh-ins.' + (r.full < 21 ? ' A first estimate: it gets closer over the next two weeks.' : '') + (S().kcal ? ' You set your own target of ' + fmtN(S().kcal, 0) + '.' : '') + '</p>'
      : left > 0 ? big('Day ' + r.n + ' of ' + RC.days + '.', 'Eat as usual and log it. Your maintenance number shows on ' + fMD.format(addDays(r.a, RC.days)) + '.') : big('Almost there.', 'Your maintenance number needs ' + need + '.');
    const on = (v, n) => '<b>' + v + '</b>' + n, strip = (l, f, c) => '<div class="rcs"><span>' + l + '</span><div aria-hidden="true">' + Array.from({length:RC.days}, (_, i) => { const d = addDays(r.a, i), q = d <= (m.d > TODAY ? TODAY : m.d) ? peek(d) || {} : {}; return '<i class="' + (f(q) ? 'd' : '') + (same(d, TODAY) ? ' c' : '') + '"></i>'; }).join('') + '</div>' + on(c, '') + '</div>', cnt = f => Array.from({length:RC.days}, (_, i) => addDays(r.a, i)).filter(d => d <= (m.d > TODAY ? TODAY : m.d) && f(peek(d) || {})).length;
    const cell = (l, v, u, note, c) => '<div class="hstat"><span>' + l + '</span><b>' + (v == null ? '–' : v + (u ? '<i>' + u + '</i>' : '')) + '</b><small' + (c ? ' class="' + c + '"' : '') + '>' + note + '</small></div>', food = q => q.kc, bw = q => q.bw;
    return card('rc', 'Recomp', top + (!r.ready ? '<div class="rcgo">' + strip('Food', food, cnt(food)) + strip('Weight', bw, cnt(bw)) + '</div>' : '') + '<div class="hstats">' +
      cell('Average weight', r.w ? fmtN(r.w, 1) : null, ' ' + U, r.w ? (r.dw == null ? 'Hold at ' + fmtN(S().goal, 1) : Math.abs(r.dw) < .05 ? 'Same as week one' : fmtN(Math.abs(r.dw), 1) + (r.dw > 0 ? ' up' : ' down') + ' since week one') : 'Needs 3 weigh-ins this week') +
      cell('Calories', r.food ? fmtN(Math.round(r.avg / 10) * 10, 0) : null, '', r.food ? 'Average per logged day' : 'Nothing logged yet') +
      cell('Protein', r.pro ? fmtN(r.pro, 0) : null, ' g', r.pro ? (r.pro >= r.min ? 'Above your ' + r.min + ' g minimum' : 'Below your ' + r.min + ' g minimum') : 'Aim for ' + r.min + ' g or more', r.pro ? (r.pro >= r.min ? 'ok' : 'low') : '') +
      cell('Lifts going up', lf.n ? lf.up + '<i> of ' + lf.n + '</i>' : null, '', lf.n ? 'Since ' + fMD.format(r.a) : 'Shows after a session at full weights') + '</div>', edit);
  }
  function supCard(m){
    return card('sup', 'Supplements', !m.sups.length ? empty('Nothing on your list', 'Add what you take and tick it off each day.', '<button class="btn small primary" type="button" data-h="sups">Add a supplement</button>') : '<p class="hstreak"><b>' + m.streak + '</b> ' + (m.streak === 1 ? 'day' : 'days') + ' in a row</p><ul class="hsups">' + m.sups.map(s => '<li><button type="button" data-h="sup" data-id="' + s.id + '" role="checkbox" aria-checked="' + s.on + '"' + (m.future ? ' disabled' : '') + '><i>' + CHECK_SVG + '</i><span><b>' + esc(s.n) + '</b>' + (s.q ? '<small>' + esc(s.q) + '</small>' : '') + '</span><em>' + (s.on ? 'Taken' : 'Not taken') + '</em></button></li>').join('') + '</ul>', {act:m.sups.length ? act('sups', 'Edit', 'Edit supplements') : ''});
  }
  function fitCard(m){
    const f = m.fit, u = m.mus, top = u[0], P = {Quads:1, Hamstrings:1, Glutes:1, Calves:1, Shoulders:1, Biceps:1, Triceps:1}, worked = top ? (top[0] === 'Core' ? 'Your core' : top[0] === 'Chest' || top[0] === 'Back' ? 'Your ' + top[0].toLowerCase() : top[0]) + ' worked hardest.' : 'No lifting in the last seven days.';
    if (f.none) return card('fit', 'Fitness', empty('Nothing logged yet', 'Log a workout or a run and your fitness trend starts here.', '<button class="btn small primary" type="button" data-h="open">Open today\'s session</button>'));
    const say = f.wait ? 'Your trend shows in ' + f.wait + (f.wait === 1 ? ' day.' : ' days.') : Math.abs(f.pct) < 2 ? 'Fitness is holding steady.' : 'Fitness is ' + (f.pct > 0 ? 'up ' : 'down ') + Math.abs(f.pct) + '%.'; let ch = '';
    if (f.pts && f.pts.length > 2) ch = slot('fit') + '<p class="hsub">Training load from your runs and lifting sets, over four weeks</p>';
    return card('fit', 'Fitness', '<p class="hbig">' + say + ' <span>' + worked + '</span></p><div class="hfit"><div>' + (ch || '<div class="hchart hnone">Two more weeks of logs to draw the line</div>') + '</div>' + (u.length ? '<div><h3>Sets in the last 7 days</h3><ul class="hmus">' + u.slice(0, 7).map((x, i) => '<li class="' + (i ? '' : 'top') + '"><span>' + x[0] + '</span><i><u style="width:' + (x[1] / top[1] * 100).toFixed(0) + '%"></u></i><b>' + fmtN(x[1], 1) + '</b></li>').join('') + '</ul></div>' : '') + '</div>');
  }
  /* The route as a tilted 3D ribbon, drawn from the GPS points alone: no map service hears where you run */
  function route3d(r, W){
    const P = r.pts, H = Math.round(Math.min(400, Math.max(230, W * .52))), K = Math.min(W * .42, H * .8), c0 = Math.cos(P[0][0] * Math.PI / 180), X = P.map(p => p[1] * c0), Y = P.map(p => p[0]), mid = a => (Math.min(...a) + Math.max(...a)) / 2, cx = mid(X), cy = mid(Y), R = Math.max(...X.map((x, i) => Math.hypot(x - cx, Y[i] - cy))) || 1, E = P.map(p => p[2]).filter(e => e != null), e0 = E.length ? Math.min(...E) : 0, er = E.length ? Math.max(12, Math.max(...E) - e0) : 1;
    const ca = Math.cos(az), sa = Math.sin(az), S3 = (x, y, z) => [W / 2 + (x * ca - y * sa) * K, H * .63 - (x * sa + y * ca) * K * .47 - z * K * .28], at = i => [(X[i] - cx) / R, (Y[i] - cy) / R, .16 + (P[i][2] == null ? 0 : (P[i][2] - e0) / er)], pt = q => q[0].toFixed(1) + ' ' + q[1].toFixed(1);
    let g = ''; for (let i = -4; i <= 4; i++) { const t = i / 4 * 1.1; g += 'M' + pt(S3(t, -1.1, 0)) + 'L' + pt(S3(t, 1.1, 0)) + 'M' + pt(S3(-1.1, t, 0)) + 'L' + pt(S3(1.1, t, 0)); }
    const sp = r.sp || [], best = sp.length ? sp.indexOf(Math.min(...sp)) : -1, isB = i => best >= 0 && P[i][4] >= best && P[i][4] <= best + 1, seg = []; for (let i = 1; i < P.length; i++) { const a = at(i - 1), b = at(i); seg.push({z:(a[0] + b[0]) * sa + (a[1] + b[1]) * ca, a, b, hot:isB(i) && isB(i - 1)}); }
    const wall = seg.slice().sort((a, b) => b.z - a.z).map(s => '<path class="' + (s.hot ? 'wh' : 'w') + '" d="M' + pt(S3(...s.a)) + 'L' + pt(S3(...s.b)) + 'L' + pt(S3(s.b[0], s.b[1], 0)) + 'L' + pt(S3(s.a[0], s.a[1], 0)) + 'z"/>').join(''), top = f => { let d = '', on = false; seg.forEach(s => { if (f(s)) { d += (on ? '' : 'M' + pt(S3(...s.a))) + 'L' + pt(S3(...s.b)); on = true; } else on = false; }); return d; };
    let pins = ''; for (let m = 1; m <= P[P.length - 1][4]; m++) { const i = P.findIndex(p => p[4] >= m); if (i < 0 || P[P.length - 1][4] > 12 && m % 2) continue; const q = S3(...at(i)); pins += '<g transform="translate(' + pt(q).replace(' ', ',') + ')"><circle class="pn" r="10"/><text y="4" text-anchor="middle">' + m + '</text></g>'; }
    const s0 = S3(...at(0)), hs = seg.filter(q => q.hot).map(q => S3(...q.a)), hp = hs.length ? [hs[hs.length >> 1][0], Math.min(...hs.map(q => q[1]))] : null, lab = hp ? '<g class="hot" transform="translate(' + Math.min(W - 92, Math.max(92, hp[0])).toFixed(1) + ',' + Math.max(20, hp[1] - 28).toFixed(1) + ')"><rect x="-86" y="-15" width="172" height="26" rx="13"/><text y="3" text-anchor="middle">Fastest mile ' + mmss(sp[best] * 1000) + '</text></g>' : '';
    return '<svg class="hroute" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Route of the run in 3D, with height. Drag to turn it."><path class="gr" d="' + g + '"/>' + wall + '<path class="rt" d="' + top(() => true) + '"/>' + (best >= 0 ? '<path class="rh" d="' + top(s => s.hot) + '"/>' : '') + pins + '<circle class="st" cx="' + s0[0].toFixed(1) + '" cy="' + s0[1].toFixed(1) + '" r="7"/>' + lab + '</svg>';
  }
  function runCard(m){
    const r = m.run, imp = act('file', 'Import file', 'Import a run file'); if (!r) return card('run', 'Latest run', empty('No runs yet', 'Log a run, connect Fitbit, or import a GPX or TCX file from Garmin or COROS.', '<div class="btnrow">' + connectBtn() + '<button class="btn small" type="button" data-h="file">Import file</button></div>'));
    const km = S().units.dist === 'km', best = r.sp && r.sp.length ? Math.min(...r.sp) : 0, z = r.z && r.z.some(x => x > 0) ? r.z : null, tz = z ? z.reduce((a, b) => a + b, 0) : 0, Z = ['Light', 'Moderate', 'Vigorous', 'Peak'], on = data.days[r.day] && data.days[r.day].run && data.days[r.day].run.dist, up = r.el == null ? null : km ? fmtN(r.el, 0) + ' m' : fmtN(r.el * 3.28084, 0) + ' ft', st = (l, v) => v ? '<div><b>' + v + '</b><small>' + l + '</small></div>' : '';
    const why = r.hand ? (Health.runLive() ? 'No GPS track for this run' : 'Runs you type in have no route') : r.why || (r.src === 'google' && r.gps ? 'Getting the route…' : 'No GPS track for this run');
    return card('run', 'Latest run', '<p class="hsub">' + (r.sample ? 'What a run looks like once Fitbit is connected' : fShort.format(parseKey(r.day)) + (r.src && r.src !== 'sample' ? ', from ' + (r.src === 'file' ? 'a file' : Health.NAMES[r.src]) : ', logged by hand')) + '</p><div class="hrun">' + (r.pts && r.pts.length > 1 ? slot('map', 'hmap') : '<div class="hmap hnone">' + esc(why) + '</div>') + '<div><div class="hkv">' + st('Distance', fmtDist(r.mi)) + st('Time', r.sec ? mmss(r.sec * 1000) : '') + st('Pace', r.sec ? paceTxt(r.mi, r.sec) : '') + st('Fastest mile', best ? mmss(best * 1000) : '') + st('Climb', up) + st('Avg heart rate', r.hr ? r.hr + ' bpm' : '') + '</div>' +
      (z ? '<h3>Heart-rate zones</h3><div class="hbar hz" role="img" aria-label="' + z.map((x, i) => Z[i] + ' ' + mmss(x * 1000)).join(', ') + '">' + z.map((x, i) => x ? '<i class="z' + i + '" style="flex:' + x + '"></i>' : '').join('') + '</div><ul class="hzl">' + z.map((x, i) => '<li><i class="z' + i + '"></i>' + Z[i] + ' <b>' + mmss(x * 1000) + '</b></li>').join('') + '</ul>' : '') +
      '</div></div>' +
      (!r.sample && !r.hand && !on ? '<div class="hrow"><p>This run isn\'t in your log yet.</p><button class="btn small primary" type="button" data-h="logrun" data-id="' + esc(r.id) + '">Add to my log</button></div>' : '') + (r.src === 'file' ? '<button class="hact" type="button" data-h="dropfile" data-id="' + esc(r.id) + '">Remove this file</button>' : '') +
      (r.sample && r.last ? '<p class="hsub">Your last logged run: ' + fmtDist(r.last.mi) + (r.last.sec ? ' in ' + mmss(r.last.sec * 1000) : '') + ' on ' + fShort.format(parseKey(r.last.day)) + '.</p>' : ''), {sample:r.sample, act:imp});
  }
  function shoeCard(m){
    return card('shoe', 'Shoes', !m.shoes.length ? empty('No shoes yet', 'Add your running shoes to count their miles and hear when they\'re worn.', '<button class="btn small primary" type="button" data-h="shoe" data-id="new">Add shoes</button>') : '<ul class="hshoes">' + m.shoes.map(({x, m:mi, end}) => { const left = 500 - mi, tone = mi >= 500 ? 'bad' : mi >= 300 ? 'warn' : ''; return '<li><button type="button" data-h="shoe" data-id="' + x.id + '"><span class="t"><b>' + esc(x.n) + '</b><em>' + fmtDist(Math.round(mi)) + '</em></span><span class="tr ' + tone + '" aria-hidden="true"><i style="width:' + Math.min(100, mi / 5).toFixed(1) + '%"></i></span><small class="' + tone + '">' + (mi >= 500 ? 'Time for a new pair' : mi >= 300 ? 'Check the tread. ' + fmtDist(Math.round(left)) + ' left' : fmtDist(Math.round(left)) + ' left') + (end ? ', replace by ' + end : '') + '</small></button></li>'; }).join('') + '</ul>', {act:m.shoes.length ? act('shoe', 'Add', 'Add shoes') : ''});
  }
  function planCard(m){
    if (moOff == null) moOff = (m.d.getFullYear() - TODAY.getFullYear()) * 12 + m.d.getMonth() - TODAY.getMonth(); if (!pick) pick = m.k; const M = month(moOff), B = m.block, start = addDays(M.f, -dowOf(M.f)), mo = M.f.getMonth(), wk = mv ? weekKeys(parseKey(mv)) : [];
    let g = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => '<span class="dow">' + x + '</span>').join('');
    for (let i = 0; i < 42; i++) { const d = addDays(start, i); if (i >= 35 && d.getMonth() !== mo) break; const k = key(d), r = peek(d), p = d >= START() ? planFor(d) : null, L = !!(r && r.lifts.some(wkSets)), R = !!(r && r.run && r.run.dist), race = p && isRace(p), what = race ? 'race' : p && runFirst(p) ? 'run' : p && p.ex.length ? 'lift' : p && p.run ? 'run' : '', got = L || R, miss = !got && what && d < TODAY, can = mv && k !== mv && wk.includes(k) && !moveLock(d) && d >= TODAY;
      g += '<button type="button" data-h="' + (mv ? 'drop' : 'pick') + '" data-k="' + k + '" class="' + [d.getMonth() === mo ? '' : 'out', k === key(TODAY) ? 'now' : '', k === pick ? 'sel' : '', got ? 'got' : '', miss ? 'miss' : '', can ? 'can' : ''].filter(Boolean).join(' ') + '"' + (mv && !can && k !== mv ? ' disabled' : '') + ' aria-pressed="' + (k === pick) + '" aria-label="' + fShort.format(d) + ', ' + (p ? esc(p.title) : 'before your plan') + (got ? ', done' : miss ? ', not logged' : '') + '"><b>' + d.getDate() + '</b><i class="' + (got ? (L ? 'lift' : 'run') + ' f' : what) + '"></i></button>'; }
    const d = parseKey(pick), P = model1(d), next = []; for (let i = 0; next.length < 4 && i < 21; i++) { const x = addDays(TODAY, i); if (x >= START() && dayPlanned(x) && !dayLogged(x)) next.push(x); }
    const yr = TODAY.getFullYear(), togo = key(TODAY) < '2027-01-01' ? '2027 starts in ' + dayDiff(TODAY, new Date(2027, 0, 1)) + (dayDiff(TODAY, new Date(2027, 0, 1)) === 1 ? ' day' : ' days') : dayDiff(TODAY, new Date(yr, 11, 31)) + ' days to go in ' + yr, nr = S().season ? nextRace(TODAY) : null, mn = new Intl.DateTimeFormat('en-US', {month:'long'}).format(M.f);
    const movable = !mv && d >= START() && dayPlanned(d) && !moveLock(d) && weekKeys(d).some(k => k !== pick && k >= key(TODAY) && !moveLock(parseKey(k)));
    return card('plan', 'Training plan', '<div class="hblock"><div><b>' + (B ? (B.n > 1 ? 'Week ' + B.i + ' of ' + B.n + ', ' + B.name.toLowerCase() : B.n ? B.name + ' week' : B.name + ', week ' + B.i) : 'Your plan starts ' + fShort.format(START())) + '</b><small>' + [B && B.sub, nr ? dayDiff(TODAY, parseKey(nr.d)) + ' days to ' + nr.n : ''].filter((x, i, a) => x && !(i === 0 && a[1] && nr && x.endsWith(nr.n))).map(esc).join('. ') + '</small></div><span>' + togo + '</span></div>' + (B && B.n > 1 ? '<div class="hweeks" aria-hidden="true">' + Array.from({length:B.n}, (_, i) => '<i class="' + (i < B.i - 1 ? 'd' : i === B.i - 1 ? 'c' : '') + '"></i>').join('') + '</div>' : '') +
      '<div class="hplan"><div><div class="hmonth"><button type="button" data-h="mo" data-v="-1" aria-label="Previous month">' + svg('<path d="M15 5l-7 7 7 7"/>') + '</button><h3>' + mn + ' ' + M.f.getFullYear() + '</h3><button type="button" data-h="mo" data-v="1" aria-label="Next month">' + svg(chev) + '</button></div><p class="hcount"><b>' + M.done + '</b> ' + (M.done === 1 ? 'session' : 'sessions') + ' complete, <b>' + M.left + '</b> more to go' + (M.miss ? ', ' + M.miss + ' missed' : '') + '</p><div class="hcal">' + g + '</div><p class="hleg"><span><i class="lift f"></i>Lift</span><span><i class="run f"></i>Run</span><span><i class="lift"></i>Planned</span><span><i class="race"></i>Race</span></p></div>' +
      '<div class="hside">' + (mv ? '<div class="hpick"><b>Move ' + esc(planFor(parseKey(mv)).title) + '</b><p>Tap a highlighted day to swap with it.</p><div class="btnrow"><button class="btn small" type="button" data-h="mvoff">Cancel</button></div></div>' :
        '<div class="hpick"><small>' + fShort.format(d) + (P.done ? ', done' : '') + '</small><b>' + esc(P.t) + '</b>' + (P.s ? '<p>' + esc(P.s) + '</p>' : '') + '<div class="btnrow"><button class="btn small primary" type="button" data-h="openday">' + (P.done ? 'See the log' : 'Open day') + '</button>' + (P.run && !P.done && d <= TODAY ? '<button class="btn small" type="button" data-h="did">Run done</button>' : '') + (movable ? '<button class="btn small" type="button" data-h="move">Move</button>' : '') + '</div></div>') +
        '<h3>Next up</h3>' + (next.length ? '<ul class="hnext">' + next.map(x => { const q = model1(x); return '<li><button type="button" data-h="pick" data-k="' + key(x) + '"><span>' + (same(x, TODAY) ? 'Today' : fWd.format(x)) + '<small>' + fMD.format(x) + '</small></span><b>' + esc(q.t) + '<small>' + esc(q.s) + '</small></b></button></li>'; }).join('') + '</ul>' : '<p class="hsub">Nothing planned in the next three weeks.</p>') + '</div></div>');
  }
  const model1 = d => { const p = d >= START() ? planFor(d) : null, s = sessionLine({plan:p, d}); return {t:p ? s.t : 'Before your plan', s:p ? s.s : '', run:!!(p && p.run && p.run.dist && !isRace(p)), done:dayLogged(d)}; };

  /* ================= drawing and taps ================= */
  function render(){
    const m = model(cur), a = document.activeElement, was = a && box().contains(a) && a.dataset ? [a.dataset.h, a.dataset.g || a.dataset.id || a.dataset.k || a.dataset.v || ''] : null;
    box().innerHTML = hero(m) + banner(m) + '<div class="hgrid">' + recovery(m) + goalCard(m) + supCard(m) + rcCard(m) + fitCard(m) + runCard(m) + shoeCard(m) + planCard(m) + '</div><input type="file" id="hFile" accept=".gpx,.tcx,application/gpx+xml,application/xml,text/xml" hidden>';
    if (was && was[0]) { const b = [...box().querySelectorAll('[data-h="' + was[0] + '"]')].find(x => (x.dataset.g || x.dataset.id || x.dataset.k || x.dataset.v || '') === was[1]); if (b) b.focus({preventScroll:true}); }
    wide(); drawAll(m); if (m.run && !m.run.pts) Health.route(m.run);
  }
  const wide = () => document.body.classList.toggle('at-home', view === 'home');
  const go = d => { cur = d; pick = key(d); moOff = null; mv = ''; render(); Health.pull(false, key(d)); };
  /* Log a run on any day, with its undo */
  function putRun(d, run){ const k = key(d), was = data.days[k] ? JSON.parse(JSON.stringify(data.days[k])) : null, r = rec(d); r.run = Object.assign({dist:null, sec:null}, S().shoe ? {shoe:S().shoe} : {}, r.run || {}, run); save(); render(); toast('Run logged', () => { if (was) { data.days[k] = Object.assign(was, {u:Date.now()}); } else data.days[k] = {lifts:[], u:Date.now()}; save(); setView(view); }); }
  function tap(b){
    const a = b.dataset.h, v = Number(b.dataset.v), r = () => rec(cur);
    if (a === 'prev' || a === 'next') go(addDays(cur, a === 'next' ? 1 : -1)); else if (a === 'today') go(new Date(TODAY));
    else if (a === 'open') setView('today'); else if (a === 'openday') { cur = parseKey(pick); setView('today'); }
    else if (a === 'connect') Wearables.open(); else if (a === 'hide') { S().ns = true; saveSettings(); render(); toast('Samples hidden', () => { delete S().ns; saveSettings(); setView(view); }); }
    else if (a === 'sync') Health.pull(true, key(cur));
    else if (a === 'water') { const x = r(), n = Math.max(0, Math.min(20000, (x.wa || 0) + v)); if (n) x.wa = n; else delete x.wa; if (x.go) { delete x.go.water; if (!Object.keys(x.go).length) delete x.go; } save(); vib(6); render(); }
    else if (a === 'prot') { const x = r(), n = Math.max(0, Math.min(1000, (x.pr || 0) + v)); if (n) x.pr = n; else delete x.pr; if (x.go) { delete x.go.protein; if (!Object.keys(x.go).length) delete x.go; } save(); vib(6); render(); }
    else if (a === 'goal') { const x = r(), g = goals(cur, Health.day(key(cur))).find(q => q.k === b.dataset.g), want = !g.done, o = x.go || (x.go = {}); if (want === g.met) delete o[g.k]; else o[g.k] = want; if (!Object.keys(o).length) delete x.go; save(); vib(8); render(); }
    else if (a === 'sup') { const x = r(), o = x.sp || (x.sp = {}); if (o[b.dataset.id]) delete o[b.dataset.id]; else o[b.dataset.id] = true; if (supList().every(s => o[s.id])) x.spd = true; else delete x.spd; if (!Object.keys(o).length) delete x.sp; save(); vib(8); render(); }
    else if (a === 'food') openFood(); else if (a === 'recomp') openRecomp(); else if (a === 'goals') goalSheet(); else if (a === 'sups') supSheet(); else if (a === 'shoe') openShoe(b.dataset.id || 'new');
    else if (a === 'file') $('#hFile').click(); else if (a === 'dropfile') { Health.dropFile(b.dataset.id); toast('File removed'); }
    else if (a === 'logrun') { const x = Health.allRuns().find(q => q.id === b.dataset.id); if (x) putRun(parseKey(x.day), {dist:x.mi, sec:x.sec || null}); }
    else if (a === 'mo') { moOff = Math.max(-24, Math.min(24, moOff + v)); render(); } else if (a === 'pick') { pick = b.dataset.k; const p = parseKey(pick); if (b.closest('.hnext')) moOff = (p.getFullYear() - TODAY.getFullYear()) * 12 + p.getMonth() - TODAY.getMonth(); render(); }
    else if (a === 'did') putRun(parseKey(pick), {dist:planFor(parseKey(pick)).run.dist});
    else if (a === 'move') { mv = pick; render(); } else if (a === 'mvoff') { mv = ''; render(); }
    else if (a === 'drop') { const k = b.dataset.k; if (k === mv) { mv = ''; render(); return; } const t = planFor(parseKey(mv)).title.split(' · ')[0], undo = swapDays(mv, k); mv = ''; pick = k; render(); const c = clash(weekKeys(parseKey(k)).map(parseKey)); toast(c || t + ' moved to ' + fWd.format(parseKey(k)), () => { undo(); setView(view); }); }
  }
  /* ---- goals and supplements sheets ---- */
  function goalSheet(){
    const T = goalsOf(), f = (id, l, v, s) => '<label class="field">' + l + '<input class="inp" id="' + id + '" type="number" inputmode="decimal" min="0" step="' + s + '" value="' + v + '"></label>';
    openExSheet('Daily goals', '<label class="field">Your name<input class="inp text" id="gNm" maxlength="30" value="' + esc(S().nm || 'Sai') + '"></label><div class="hform">' + f('gW', 'Water (litres)', T.water / 1000, '0.25') + f('gP', 'Protein (grams)', T.protein, '5') + f('gS', 'Sleep (hours)', T.sleep / 60, '0.25') + f('gT', 'Steps', T.steps, '500') + '</div><label class="field" style="margin-top:14px">Highest heart rate, for zones in imported files<input class="inp" id="gH" type="number" inputmode="numeric" min="120" max="230" value="' + Health.maxHr() + '"></label><p class="offbad" id="gBad" role="alert" hidden></p><button class="btn primary offgo" type="button" data-hs="goals">Save</button>');
  }
  function saveGoals(){
    const n = q => parseFloat($(q).value), w = Math.round(n('#gW') * 1000), p = Math.round(n('#gP') || 0), s = Math.round(n('#gS') * 60), t = Math.round(n('#gT')), h = Math.round(n('#gH')), bad = x => { $('#gBad').textContent = x; $('#gBad').hidden = false; };
    if (!(w >= 500 && w <= 10000)) return bad('Water should be between 0.5 and 10 litres.'); if (!(p >= 0 && p <= 400)) return bad('Protein should be 400 g or less.'); if (!(s >= 240 && s <= 720)) return bad('Sleep should be between 4 and 12 hours.'); if (!(t >= 500 && t <= 60000)) return bad('Steps should be between 500 and 60,000.'); if (!(h >= 120 && h <= 230)) return bad('Highest heart rate should be between 120 and 230.');
    const nm = $('#gNm').value.trim().slice(0, 30); Object.assign(S(), {gw:w, protein:p, gsl:s, gst:t, mhr:h}); if (nm) S().nm = nm; else delete S().nm; saveSettings(); closeExSheet(); render(); toast('Goals saved');
  }
  const IDEAS = ['Vitamin D', 'Omega-3', 'Magnesium', 'Multivitamin', 'Whey protein', 'Electrolytes'];
  function supSheet(){
    const l = supList(), have = new Set(l.map(s => s.n.toLowerCase()));
    openExSheet('Supplements', (l.length ? '<ul class="hsupe">' + l.map(s => '<li><span><b>' + esc(s.n) + '</b>' + (s.q ? '<small>' + esc(s.q) + '</small>' : '') + '</span><button class="x" type="button" data-hs="supdel" data-id="' + s.id + '" aria-label="Remove ' + esc(s.n) + '">' + X_SVG + '</button></li>').join('') + '</ul>' : '') + '<div class="hform"><label class="field">Name<input class="inp text" id="sN" maxlength="40"></label><label class="field">Amount, if you like<input class="inp text" id="sQ" maxlength="20" placeholder="from the label"></label></div><button class="btn primary offgo" type="button" data-hs="supadd">Add</button><p class="rgroup">Common ones</p><div class="chips">' + IDEAS.filter(x => !have.has(x.toLowerCase())).map(x => '<button type="button" data-hs="supidea" data-n="' + x + '">' + x + '</button>').join('') + '</div>');
  }
  function supSave(l){ S().sup = l; saveSettings(); const r = peek(TODAY); if (r && r.sp) { const o = r.sp; if (l.length && l.every(s => o[s.id])) rec(TODAY).spd = true; else delete rec(TODAY).spd; save(); } supSheet(); render(); }
  function init(){
    box().addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (b && !b.disabled) tap(b); else if (e.target.id === 'hDate' && e.target.showPicker) { try { e.target.showPicker(); } catch (x) {} } });
    box().addEventListener('change', e => { if (e.target.id === 'hDate') { if (isKey(e.target.value)) go(parseKey(e.target.value)); }
      else if (e.target.id === 'hFile') { const f = e.target.files[0]; if (!f) return; if (f.size > 3e7) { toast('That file is too big'); return; } f.text().then(t => { const r = Health.addFile(t); if (!r) { toast('Couldn\'t find a run in that file. Use a GPX or TCX export.'); return; } cur = r.day < key(cur) ? cur : parseKey(r.day); render(); const newest = Health.latestRun(key(cur)); toast(fmtDist(r.mi) + ' on ' + fShort.format(parseKey(r.day)) + ' imported' + (newest && newest.id !== r.id ? '. Go to that day to see it' : '')); }); } });
    $('#exBody').addEventListener('click', e => { const b = e.target.closest('[data-hs]'); if (!b) return; const a = b.dataset.hs, l = supList().slice(), add = (n, q) => { if (!n) return; if (l.some(s => s.n.toLowerCase() === n.toLowerCase())) { toast(n + ' is on your list already'); return; } l.push({id:'p' + Date.now().toString(36) + l.length, n, q}); supSave(l); };
      if (a === 'goals') saveGoals(); else if (a === 'supadd') add($('#sN').value.trim().slice(0, 40), $('#sQ').value.trim().slice(0, 20)); else if (a === 'supidea') add(b.dataset.n, ''); else if (a === 'supdel') supSave(l.filter(s => s.id !== b.dataset.id)); });
    /* charts: read any point; map: drag to turn */
    const tip = e => { const c = e.target.closest && e.target.closest('.hchart[data-chart]'); box().querySelectorAll('.htip').forEach(t => { if (!c || !c.contains(t)) { t.hidden = true; t.parentNode.querySelector('.cross').setAttribute('visibility', 'hidden'); } }); if (!c) return;
      const s = c.querySelector('svg'), b = s.getBoundingClientRect(), vb = s.viewBox.baseVal, x = (e.clientX - b.left) / b.width * vb.width, g = c.querySelector('.cross'), t = c.querySelector('.htip'), nums = c.querySelector('path.l').getAttribute('d').split(/(?=[ML])/).map(q => q.slice(1).split(' ').map(Number)); let i = 0; nums.forEach((q, j) => { if (Math.abs(q[0] - x) < Math.abs(nums[i][0] - x)) i = j; });
      const p = nums[i], m = c.dataset.chart === 'hr' ? Health.day(key(cur)).hr[i] : null, f = m ? null : fitness(cur > TODAY ? TODAY : cur).pts[i]; if (!m && !f) return; g.setAttribute('visibility', 'visible'); g.querySelector('line').setAttribute('x1', p[0]); g.querySelector('line').setAttribute('x2', p[0]); g.querySelector('circle').setAttribute('cx', p[0]); g.querySelector('circle').setAttribute('cy', p[1]);
      t.hidden = false; t.textContent = m ? clockOf(m[0]) + ', ' + m[1] + ' bpm' : fMD.format(f.d) + ', ' + fmtN(f.v * 7, 0) + ' load a week'; const px = p[0] / vb.width * b.width; t.style.left = Math.max(0, Math.min(b.width - t.offsetWidth, px - t.offsetWidth / 2)) + 'px'; };
    box().addEventListener('pointermove', tip); box().addEventListener('pointerdown', tip); box().addEventListener('pointerleave', tip);
    let drag = null; box().addEventListener('pointerdown', e => { const h = e.target.closest('[data-chart=map]'); if (h) { drag = {x:e.clientX, az}; h.setPointerCapture(e.pointerId); } });
    box().addEventListener('pointermove', e => { if (!drag) return; az = drag.az + (e.clientX - drag.x) / 160; const h = e.target.closest('[data-chart=map]'); if (h && !zoomT) zoomT = requestAnimationFrame(() => { zoomT = null; const r = Health.latestRun(key(cur > TODAY ? TODAY : cur)); if (r && r.pts) h.querySelector('svg').outerHTML = route3d(r, Math.round(h.clientWidth)); }); });
    for (const n of ['pointerup', 'pointercancel']) box().addEventListener(n, () => { drag = null; });
    let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw && view === 'home') { rw = innerWidth; drawAll(model(cur)); } });
    Health.onChange(() => { if (view === 'home' && !document.activeElement.matches('input')) render(); });
  }
  return {render, init, wide, model, block, fitness, putRun, reset:() => { pick = ''; moOff = null; mv = ''; }};
})();
