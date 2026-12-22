/* node run.js            every test
   node run.js pause off  only tests with "pause" or "off" in the name */
const fs = require('fs'), path = require('path'), h = require('./harness');
(async () => {
  for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort()) require(path.join(__dirname, f));
  const only = process.argv.slice(2).map(x => x.toLowerCase()), l = h.list.filter(t => !only.length || only.some(x => t.name.toLowerCase().includes(x)));
  let browser = await h.launch(), bad = 0;
  for (const t of l) { try { if (!browser.isConnected()) browser = await h.launch(); let slow; await Promise.race([h.run(browser, t), new Promise((_, no) => { slow = setTimeout(() => no(new Error('took longer than a minute')), 60000); })]).finally(() => clearTimeout(slow)); console.log('ok    ' + t.name); } catch (e) { bad++; console.log('FAIL  ' + t.name + '\n      ' + String(e.message || e).split('\n').slice(0, 14).join('\n      ')); } }
  await browser.close(); console.log('\n' + (l.length - bad) + ' of ' + l.length + ' passed'); process.exit(bad ? 1 : 0);
})();
