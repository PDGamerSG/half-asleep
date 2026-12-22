// Runs inside the page (?debug). Plays with the same keyboard, mouse and buttons a person uses.
window.__bot = (opts = {}) => {
  const { nights = ['Sleep', 'Reels', 'Reels', 'Sleep'], skill = 1, answers = {}, skipToExam = false, stopAt = 0 } = opts;
  const log = { screens: [], asked: [], dreams: 0, fakes: 0, spotted: 0, thrown: 0, days: 0, ended: false };
  const held = new Set();
  const key = (code, down) => { if (down === held.has(code)) return; down ? held.add(code) : held.delete(code); dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true })); };
  const tap = (code) => { key(code, true); setTimeout(() => key(code, false), 70); };
  const move = (x, y) => dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }));
  const visible = (b) => b.offsetParent && !b.disabled && getComputedStyle(b).visibility !== 'hidden' && !b.closest('[inert]');
  const button = (re) => [...document.querySelectorAll('#ui button')].find((b) => visible(b) && re.test(b.innerText.trim()));
  const see = (name) => { if (log.screens[log.screens.length - 1] !== name) log.screens.push(name); };
  let lastMode = '', wait = 0;
  const id = setInterval(() => {
    const h = window.__half, sim = h.sim(), race = h.game.race?.sim;
    if (race) {
      see('race'); if (skill < 0.2) return;
      const me = race.racers[0], X = [-1.8, 0, 1.8], near = race.course.props.filter((o) => o.at > me.z && o.at < me.z + 8);
      const goal = X.filter((x) => !near.some((o) => X[o.lane] === x)).sort((a, b) => Math.abs(a - me.x) - Math.abs(b - me.x))[0] ?? me.x;
      const off = Math.max(-0.3, Math.min(0.3, (goal - me.x) * 0.3)) - me.lean - me.leanV * 0.6;
      key('ArrowLeft', off < -0.09); key('ArrowRight', off > 0.09);
      if (me.down > 0) key('Space', !held.has('Space')); else if (me.bend >= 0.9) key('Space', false); else if (me.y <= 0) key('Space', true);
      return;
    }
    for (const c of ['ArrowLeft', 'ArrowRight']) key(c, false);
    if (h.game.scene === 'dream') {
      see('dream level'); if (skill < 0.2) return;
      move(innerWidth / 2 + h.game.dream.doorBearing() * innerWidth * 0.42, innerHeight / 2); key('KeyW', true); return;
    }
    if (wait > 0) { wait--; return; }
    if (stopAt && new RegExp(`Level ${stopAt} of 8`).test(document.querySelector('#ui').innerText)) { log.ended = true; log.text = `reached level ${stopAt}`; clearInterval(id); return; }
    if (button(/^Try again/)) { see('level clear'); (log.levels ??= []).push(document.querySelector('#ui .race-end')?.innerText.replace(/\s+/g, ' ').slice(0, 60)); for (const c of [...held]) key(c, false); button(/^Go /).click(); wait = 8; return; }
    const input = [...document.querySelectorAll('#ui input:not([type=range]):not([type=checkbox]), #ui textarea')].find((i) => visible(i));
    const next = button(/^(Next question|Put the pen down|Collect the result)/);
    if (next) { see('exam'); next.click(); wait = 6; return; }
    if (input && !input.readOnly && button(/^(Answer|Hand it in)/)) {
      const q = document.querySelector('#ui').innerText; let a = answers.default ?? 'because the king moved the capital and gravity agreed';
      for (const k in answers) if (k !== 'default' && q.includes(k)) a = answers[k];
      see(sim ? 'question' : 'exam'); if (sim) log.asked.push(a);
      input.value = a; input.dispatchEvent(new Event('input', { bubbles: true })); wait = 6;
      button(/^(Answer|Hand it in)/)?.click(); return;
    }
    if (button(/^(Switch the phone|Put the phone)/)) { see('night'); button(/^(Switch the phone|Put the phone)/).click(); wait = 8; return; }
    const rows = [...document.querySelectorAll('#ui .block')].filter((r) => r.offsetParent);
    const empty = rows.findIndex((r) => !r.querySelector('[aria-pressed=true]'));
    if (empty >= 0) { [...rows[empty].querySelectorAll('button')].find((b) => b.innerText.trim() === nights[empty])?.click(); wait = 2; return; }
    if (skipToExam && button(/^Skip to Friday/)) { see('report'); button(/^Skip to Friday/).click(); wait = 8; return; }
    const go = button(/^(GO 2 CLASS|LEVEL \d|Next level|I understand|Accept the absence|Go to class|Continue|Sit down|Tomorrow|Next question|Collect the result|Friday|Done|Back to)/);
    if (go) { const t = go.innerText.trim(); see(/Next level|Friday/.test(t) ? 'report' : /Sit down/.test(t) ? 'verdict' : /Accept/.test(t) ? 'absent' : /Go to|GO 2|understand|Continue|LEVEL/.test(t) ? 'title' : 'exam'); if (/Next level|Friday/.test(t)) log.days++; go.click(); wait = 8; return; }
    if (button(/^Repeat the week/)) { see('ending'); log.ended = true; log.text = document.querySelector('#ui').innerText.replace(/\s+/g, ' ').slice(0, 400); clearInterval(id); return; }
    if (!sim) return;
    if (sim.mode !== lastMode) { lastMode = sim.mode; see(sim.mode); if (sim.mode === 'dream') { log.dreams++; for (const c of [...held]) key(c, false); } if (sim.mode === 'fakeWake') log.fakes++; }
    if (sim.suspicion >= 1 && sim !== log.last) { log.thrown++; Object.defineProperty(log, 'last', { value: sim, configurable: true, enumerable: false }); }
    if (sim.mode === 'dream') {
      if (skill < 0.2) return;
      move(innerWidth / 2 + h.game.dream.doorBearing() * innerWidth * 0.42, innerHeight / 2); key('KeyW', true); return;
    }
    if (sim.mode === 'fakeWake') {
      // Sweep the room with clicks, like someone suspicious.
      const c = document.getElementById('game'); const x = innerWidth * (0.08 + Math.random() * 0.84), y = innerHeight * (0.12 + Math.random() * 0.6);
      c.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, bubbles: true })); wait = 2; return;
    }
    if (skill < 0.2) return;
    const need = { L: sim.prof.x < 0.6, R: sim.prof.x > -0.6 }, watching = sim.prof.state === 'staring' || sim.prof.state === 'turning';
    for (const [eye, code] of [['L', 'KeyQ'], ['R', 'KeyP']]) {
      const other = eye === 'L' ? 'R' : 'L';
      const want = watching ? need[eye] : sim.strain[eye] < 0.25 || (held.has(code) && sim.strain[eye] < 0.7) || sim.lid[other] < 0.3;
      key(code, want && sim.strain[eye] < 0.92 && sim.cramp[eye] <= 0 && Math.random() < 0.6 + 0.4 * skill);
    }
    if (Math.abs(sim.neck) > 0.18) tap(sim.neck > 0 ? 'KeyW' : 'KeyO');
    if (sim.sleep > 0.72 && !watching) tap('Space');
  }, 50);
  return log;
};
