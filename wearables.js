/* Blocks wearables: the Setup page that connects Fitbit and the rest, one step at a time. It only ever shows the step that is really next. */
'use strict';
window.Wearables = (() => {
  const box = () => $('#wearBox'), text = {}; let link = null, wait = false;
  const V = document.currentScript ? new URL(document.currentScript.src).search : '', FILES = {sql:'supabase/health.sql' + V, fn:'supabase/functions/health/index.ts' + V}; /* same version as this page, never an old saved copy */
  /* Fetched ahead, so a copy tap can write straight to the clipboard (phones refuse a late one) */
  const preload = () => { for (const [k, u] of Object.entries(FILES)) if (!text[k]) fetch(u).then(r => r.ok ? r.text() : '').then(t => { text[k] = t; }).catch(() => {}); };
  const copy = async (t, say) => { if (!t) { toast('Still loading that. Try again in a second.'); preload(); return; } try { await navigator.clipboard.writeText(t); toast(say); } catch (e) { toast('Couldn\'t copy. Try again.'); } };
  const cbUrl = () => Health.state().cb || Health.url() + '/callback', btn = (a, t, p, x) => '<button class="btn small' + (p ? ' primary' : '') + '" type="button" data-w="' + a + '"' + (x || '') + '>' + t + '</button>';
  const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 6e4); return !isFinite(m) ? '' : m < 2 ? 'just now' : m < 60 ? m + ' minutes ago' : m < 1440 ? Math.round(m / 60) + (m < 90 ? ' hour ago' : ' hours ago') : Math.round(m / 1440) + (m < 2160 ? ' day ago' : ' days ago'); };
  const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const NOTE = {sleep:'Sleep', hrv:'HRV', resting:'Resting heart rate', steps:'Steps', 'heart rate':'Heart rate', runs:'Runs', recovery:'Recovery', readiness:'Readiness'};
  function notes(src){ const n = Health.state().notes[src]; if (!n) return ''; const bad = Object.entries(n).filter(([k, v]) => NOTE[k] && v !== 'ok'), good = Object.keys(n).filter(k => NOTE[k] && n[k] === 'ok').map(k => NOTE[k]); return (good.length ? '<p>Coming in: ' + good.join(', ').toLowerCase().replace('hrv', 'HRV') + '.</p>' : '') + bad.map(([k, v]) => '<p>' + NOTE[k] + ': ' + (v === 'none' ? 'nothing recorded yet' : esc(v)) + '</p>').join(''); }
  const goLink = src => link && link.src === src ? '<div class="btnrow"><a class="btn small primary" style="display:inline-flex;align-items:center;text-decoration:none" target="_blank" rel="noopener" href="' + esc(link.url) + '">Continue to ' + (src === 'google' ? 'Google' : Health.NAMES[src]) + '</a></div>' : '';
  function fitbit(){
    const st = Health.state(), g = st.src.google || {}, step = !sync ? 'sync' : st.step || 'fn', at = {sync:0, code:0, fn:1, jwt:2, tables:1, ok:3}[step], reach = step === 'ok' || step === 'tables', done = [!!sync && step !== 'code', step === 'ok', reach, step === 'ok' && g.keys, false];
    if (g.on) return '<div class="wrow" style="border:0;padding-top:0"><span class="wst on">Connected</span><b>Fitbit</b><p>' + (g.synced ? 'Last read ' + ago(g.synced) + '.' : 'Reading your first 60 days…') + ' Blocks reads new data each time you open it.</p>' + notes('google') + '<div class="btnrow">' + btn('sync', Health.busy() ? 'Syncing…' : 'Sync now', 1) + btn('off', 'Disconnect', 0, ' data-src="google"') + '</div></div>';
    const S1 = [
      ['Turn on cloud sync', step === 'code' ? 'This Supabase project doesn\'t know your sync code yet. Open Cloud sync and tap Sync now.' : 'Fitbit sign-ins are kept in your own Supabase project.', btn('cloud', 'Open Cloud sync', 1)],
      ['Add two tables', 'Copy this script, paste it into the SQL editor in Supabase and run it.', btn('sql', 'Copy script', 1)],
      ['Add the health function', step === 'jwt' ? 'It\'s there, but Supabase is blocking it. Open the function\'s details, switch off "Verify JWT" and save.' : 'In Supabase open Edge Functions, choose to deploy one in the editor, and name it <code>health</code>. Replace the example with this code and deploy. Then switch off "Verify JWT" in its details.', btn('fn', 'Copy function code', 1) + btn('check', 'Check again')],
      ['Make a Google key', 'In Google Cloud, make a project, turn on the Google Health API and create a web OAuth client. Give it this return address: <code>' + esc(cbUrl()) + '</code> Then save its two values in Supabase under Edge Functions, Secrets, as <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code>.', btn('cb', 'Copy return address', 1) + '<a class="btn small" style="display:inline-flex;align-items:center;text-decoration:none;color:inherit" target="_blank" rel="noopener" href="https://github.com/saivamsivarma/80-day-block/blob/main/CONNECT.md#fitbit">Step-by-step guide</a>' + btn('check', 'Check again')],
      [g.error === 'expired' ? 'Sign in again' : 'Sign in with Google', g.error === 'expired' ? 'Google ended the last sign-in. If it happens every week, your Google app is still in testing: publish it (it stays private to you).' : 'Use the Google account your Fitbit is on and tick every box. Google will say it hasn\'t checked this app, because it\'s your own: tap Advanced to go on.' + (g.error ? ' Last try: ' + esc(g.error) + '.' : ''), link && link.src === 'google' ? '' : btn('connect', 'Connect Fitbit', 1, ' data-src="google"')]];
    let cur1 = done.findIndex(x => !x); if (step === 'fn') cur1 = 1; if (step === 'jwt') cur1 = 2;
    return '<div class="wrow" style="border:0;padding-top:0"><span class="wst' + (g.error === 'expired' ? ' bad' : '') + '">' + (g.error === 'expired' ? 'Signed out' : wait ? 'Checking…' : 'Not connected') + '</span><b>Fitbit</b><p>Sleep, HRV, resting heart rate, steps, heart rate and GPS runs, through Google Health. About 15 minutes, once.</p></div><ol class="wsteps">' +
      S1.map(([t, d, b], i) => { const open = i === cur1 || (step === 'fn' && i === 2); return '<li class="' + (done[i] ? 'ok' : open ? 'on' : '') + '"><b>' + t + '</b>' + (open ? '<p>' + d + '</p><div class="btnrow">' + b + '</div>' + (i === 4 ? goLink('google') : '') : '') + '</li>'; }).join('') + '</ol>';
  }
  function other(src, what, how){
    const s = Health.state().src[src] || {}, fnOk = Health.state().step === 'ok', on = s.on;
    return '<div class="wrow"><span class="wst' + (on ? ' on' : s.error ? ' bad' : '') + '">' + (on ? 'Connected' : s.error === 'expired' ? 'Signed out' : 'Not connected') + '</span><b>' + Health.NAMES[src] + '</b><p>' + (on && s.synced ? 'Last read ' + ago(s.synced) + '.' : what) + '</p>' + (on ? notes(src) + '<div class="btnrow">' + btn('off', 'Disconnect', 0, ' data-src="' + src + '"') + '</div>' : fnOk && (s.keys || src === 'apple') ? how(s) + goLink(src) : '<p>' + (fnOk ? 'Add <code>' + src.toUpperCase() + '_CLIENT_ID</code> and <code>' + src.toUpperCase() + '_CLIENT_SECRET</code> to the function\'s secrets.' : 'Uses the same health function, so do steps 1 to 3 above first.') + '</p>') + '</div>';
  }
  function render(){
    const el = box(); if (!el) return; preload(); const con = src => () => link && link.src === src ? '' : '<div class="btnrow">' + btn('connect', 'Connect ' + Health.NAMES[src], 1, ' data-src="' + src + '"') + '</div>', files = Health.allRuns().filter(r => r.src === 'file').length;
    el.innerHTML = fitbit() + (Health.error() && Health.state().step === 'ok' ? '<p class="offbad" role="status">' + esc(Health.error()) + '</p>' : '') +
      other('whoop', 'Recovery, HRV, sleep and runs.', con('whoop')) + other('oura', 'Readiness, HRV, sleep, steps and heart rate.', con('oura')) +
      other('apple', 'Apple lets no website read Health, so your iPhone has to send it: with the Health Auto Export app or a Shortcut.', s => '<p>Send JSON to this address:</p><p><code class="wcode">' + esc(Health.url() + '/apple?key=' + (s.key || '')) + '</code></p><div class="btnrow">' + btn('apple', 'Copy address', 1) + '</div>') +
      '<div class="wrow"><span class="wst">' + (files ? files + (files === 1 ? ' run' : ' runs') : 'Files') + '</span><b>Garmin and COROS</b><p>Export a run as GPX or TCX and import it here. Imported runs stay on this device. There\'s no direct sign-in for these two yet.</p><div class="btnrow">' + btn('file', 'Import a run file', 1) + (files ? btn('off', 'Remove imported runs', 0, ' data-src="file"') : '') + '</div></div>' +
      '<div class="urow wsw"><span>Show sample numbers<small>Marked "Sample", and only until something is connected</small></span>' + swH('swSample', Health.samples(), 'Show sample numbers') + '</div>';
  }
  const check = async () => { if (!sync || wait) return; wait = true; render(); await Health.check(); wait = false; render(); };
  function open(){ setView('set'); setSec = setGroups.findIndex(g => g.querySelector('h2').textContent === 'Wearables'); applySetSec(); render(); check(); }
  const word = () => Health.on('google') ? 'Fitbit connected' : Health.anyOn() ? 'Connected' : (Health.state().src.google || {}).error === 'expired' ? 'Fitbit needs you to sign in' : 'Connect Fitbit and others';
  /* Coming back from a sign-in page. On an iPhone that can be Safari instead of the Home Screen app, which can't see your log, so say where to go */
  function returned(){
    const q = new URLSearchParams(location.search), ok = q.get('linked'), bad = q.get('linkerr'); if (!ok && !bad) return false; history.replaceState(null, '', location.pathname); const n = Health.NAMES[ok || bad] || 'Your wearable';
    if (!sync) { openExSheet(ok ? n + ' is connected' : n + ' didn\'t connect', '<p class="hsub">' + (ok ? 'Close this page and open Blocks from your Home Screen. Your numbers load there.' : 'Close this page, open Blocks from your Home Screen and try Connect again.') + '</p>'); return true; }
    if (ok) { toast(n + ' is connected. Reading your data…'); Health.check().then(() => Health.pull(true, key(cur))); setView('home'); } else { open(); toast(n + ' didn\'t connect. Try again.'); } return true;
  }
  function init(){
    box().addEventListener('click', async e => {
      const b = e.target.closest('[data-w]'); if (!b) return; const a = b.dataset.w, src = b.dataset.src;
      if (a === 'cloud') { setSec = setGroups.findIndex(g => g.querySelector('h2').textContent === 'Cloud sync'); applySetSec(); window.scrollTo(0, 0); }
      else if (a === 'sql') copy(text.sql, 'Script copied'); else if (a === 'fn') copy(text.fn, 'Function code copied'); else if (a === 'cb') copy(cbUrl(), 'Return address copied');
      else if (a === 'apple') copy(Health.url() + '/apple?key=' + ((Health.state().src.apple || {}).key || ''), 'Address copied. Keep it private.');
      else if (a === 'check') { await check(); toast(Health.error() || 'Found it'); } else if (a === 'sync') Health.pull(true, key(TODAY)); else if (a === 'file') { setView('home'); $('#hFile').click(); }
      else if (a === 'connect') { b.disabled = true; try { const url = await Health.connect(src); if (standalone()) { link = {src, url}; render(); } else location.href = url; } catch (x) { toast(x.message); b.disabled = false; } }
      else if (a === 'off') twoTap(b, 'Tap again to confirm', async () => { try { await Health.disconnect(src); render(); toast(src === 'file' ? 'Imported runs removed' : Health.NAMES[src] + ' disconnected'); } catch (x) { toast(x.message); } });
    });
    box().addEventListener('click', e => { if (e.target.id !== 'swSample') return; if (Health.samples()) S().ns = true; else delete S().ns; saveSettings(); render(); });
    Health.onChange(() => { if (view === 'set' && !box().closest('.sgroup').hidden) render(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && link) { link = null; Health.check().then(() => { if (Health.anyOn()) Health.pull(true, key(TODAY)); }); } });
  }
  return {init, open, render, check, returned, word};
})();
