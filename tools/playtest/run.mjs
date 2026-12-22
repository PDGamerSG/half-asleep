// node tools/playtest/run.mjs [url] [scenario...]   Plays the real game in Chromium and fails on any console error.
import { chromium, devices } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5190', only = process.argv.slice(3), out = process.env.SHOTS ?? '/tmp/half-asleep-shots';
mkdirSync(out, { recursive: true });
const bot = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
const right = { 'feather': 'both land at the same time', 'default': 'I do not know but it is one sixth' };
const scenarios = {
  week: { opts: { answers: right }, speed: 8 },
  offline: { opts: { skipToExam: true }, speed: 8, block: /huggingface|api\/professor|mediapipe|googleapis/ },
  asleep: { opts: { skill: 0, nights: ['Reels', 'Reels', 'Reels', 'Reels'] }, speed: 14 },
  // The second half of the week, so both halves can run side by side.
  week1: { opts: { answers: right, skipToExam: false, stopAt: 5 }, speed: 8 },
  week2: { opts: { answers: right }, speed: 8, from: 5, day: 3 },
  asleep2: { opts: { skill: 0, nights: ['Reels', 'Reels', 'Reels', 'Reels'] }, speed: 14, from: 5, day: 3 },
  rested: { opts: { nights: ['Sleep', 'Sleep', 'Sleep', 'Sleep'], answers: right }, speed: 8 },
  phone: { opts: { skipToExam: true }, speed: 8, device: devices['iPhone 14'] },
};
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--ignore-gpu-blocklist'] });
let failed = 0;
await Promise.all(Object.entries(scenarios).filter(([n]) => !only.length || only.includes(n)).map(async ([name, s]) => {
  const ctx = await browser.newContext({ ...(s.device ?? { viewport: { width: 1280, height: 720 } }) }); const page = await ctx.newPage(); const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !(s.block && /Failed to load resource|ERR_FAILED/.test(m.text()))) errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
  page.on('response', (r) => { if (r.status() >= 400 && !/api\/professor/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
  if (s.block) await page.route(s.block, (r) => r.abort());
  if (s.from) await page.addInitScript(([level, day]) => { if (!localStorage.getItem('half-asleep:week')) localStorage.setItem('half-asleep:week', JSON.stringify({ v: 1, seed: 7, day, level, late: false, notes: [], nights: [], lies: [] })); }, [s.from, s.day]);
  const t0 = Date.now(); await page.goto(url + '/?debug'); await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 30000 }); const boot = Date.now() - t0;
  await page.addScriptTag({ content: bot });
  await page.evaluate(([o, sp]) => { window.__half.game.speed = sp; window.__log = window.__bot(o); }, [s.opts, s.speed]);
  const limit = Date.now() + (Number(process.env.LIMIT) || 110) * 1000; let k = 0, last = '';
  while (Date.now() < limit) {
    const st = await page.evaluate(() => ({ s: window.__log.screens.at(-1), end: window.__log.ended }));
    if (st.s !== last) { last = st.s; await page.waitForTimeout(350); await page.screenshot({ path: `${out}/${name}_${String(k++).padStart(2, '0')}_${st.s}.png` }); }
    if (st.end) break; await page.waitForTimeout(250);
  }
  const log = await page.evaluate(() => window.__log); const ok = log.ended && !errors.length; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} boot=${boot}ms ${((Date.now() - t0) / 1000).toFixed(0)}s days=${log.days} dreams=${log.dreams} fakes=${log.fakes} asked=${log.asked.length}\n  ${log.screens.join(' > ').slice(0, 500)}\n  ${log.text ?? '(no ending)'}\n  levels: ${(log.levels ?? []).join(' | ')}\n  errors: ${[...new Set(errors)].slice(0, 5).join(' | ') || 'none'}`);
  await ctx.close();
}));
await browser.close(); process.exit(failed ? 1 : 0);
