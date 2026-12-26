/* ============================================================
   THE EFFIN DICE GAME: screens, chat, record book and staying connected.
   One phone hosts and runs the rules (engine.js). Every phone, the
   host's included, draws the state it gets and sends taps back.
   ============================================================ */
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => (Number(n) || 0).toLocaleString('en-US');
const plural = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
const box = (area, k, v) => { try { const a = window[area]; if (v === undefined) return JSON.parse(a.getItem('farkle-' + k)); v === null ? a.removeItem('farkle-' + k) : a.setItem('farkle-' + k, JSON.stringify(v)); } catch (e) { return null; } };
const LS = (k, v) => box('localStorage', k, v), SS = (k, v) => box('sessionStorage', k, v);
const set = Object.assign({ sound: true, buzz: true, shake: false, odds: true, hints: true, three: true }, LS('set') || {});
const skinOf = id => SKINS[id] ? id : 'bone';

/* ---------- Sound, vibration, confetti ---------- */
let AC, noise;
function audio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} return AC; }
addEventListener('pointerdown', () => set.sound && audio(), { passive: true });
function tone(f, d = .1, type = 'sine', v = .12, wait = 0, to) {
  if (!set.sound || !audio() || AC.state !== 'running') return;
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + wait;
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02);
}
function clack(v = .5) { // one die hitting wood or felt
  if (!set.sound || !audio() || AC.state !== 'running') return;
  if (!noise) { noise = AC.createBuffer(1, AC.sampleRate * .06, AC.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * 7); }
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noise; s.playbackRate.value = .8 + Math.random() * .5; f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 1500; f.Q.value = 1.3; g.gain.value = .08 + v * .5; s.connect(f); f.connect(g); g.connect(AC.destination); s.start();
  if (v > .3) tone(170 + Math.random() * 50, .05, 'sine', .1 * v);
}
const sfx = {
  tap: () => tone(620, .05, 'triangle', .09), pick: n => tone(520 + n * 70, .09, 'triangle', .14), drop: () => tone(400, .06, 'triangle', .09), no: () => tone(170, .13, 'sawtooth', .05),
  bank: () => [659, 831, 988, 1319].forEach((f, i) => tone(f, .16, 'triangle', .13, i * .06)), farkle: () => { tone(330, .28, 'sawtooth', .07, 0, 250); tone(262, .32, 'sawtooth', .07, .26, 190); tone(196, .7, 'sawtooth', .08, .55, 82); },
  hot: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .13, 'square', .05, i * .07)), rare: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, .24, 'sine', .12, i * .085)),
  turn: () => { tone(587, .12, 'triangle', .16); tone(880, .22, 'triangle', .16, .12); }, chat: () => { tone(740, .06, 'sine', .1); tone(988, .09, 'sine', .1, .06); }, nudge: () => [0, .16, .32].forEach(t => tone(880, .1, 'square', .06, t)),
  win: () => [[523, 0], [523, .15], [523, .3], [698, .45], [880, .75], [784, .95], [1047, 1.15]].forEach(([f, t]) => { tone(f, .3, 'triangle', .15, t); tone(f / 2, .3, 'sine', .1, t); })
};
const buzz = p => { try { set.buzz && navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
const fx = $('fx'), fc = fx.getContext('2d'); let bits = [], fxOn = false;
function confetti(n, cols, y0 = -.05) {
  if (calm()) return;
  fx.width = innerWidth; fx.height = innerHeight;
  for (let i = 0; i < n; i++) bits.push({ x: Math.random() * fx.width, y: fx.height * (y0 - Math.random() * .5), vx: (Math.random() - .5) * 2, vy: 2 + Math.random() * 3, w: 6 + Math.random() * 7, a: Math.random() * 6, s: (Math.random() - .5) * .2, c: cols[i % cols.length] });
  if (!fxOn) { fxOn = true; requestAnimationFrame(fxStep); }
}
function fxStep() {
  fc.clearRect(0, 0, fx.width, fx.height); bits = bits.filter(b => b.y < fx.height + 20);
  for (const b of bits) { b.x += b.vx + Math.sin(b.y / 40) * .8; b.y += b.vy; b.a += b.s; fc.save(); fc.translate(b.x, b.y); fc.rotate(b.a); fc.scale(1, Math.cos(b.a * 2)); fc.fillStyle = b.c; fc.fillRect(-b.w / 2, -b.w / 3, b.w, b.w * .66); fc.restore(); }
  if (bits.length) requestAnimationFrame(fxStep); else { fxOn = false; fc.clearRect(0, 0, fx.width, fx.height); }
}
let toastT;
function toast(t, ms = 2600) { $('toast').textContent = t; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), ms); }

/* ---------- Session ---------- */
let me = '', net = null, host = null, code = '', watching = false;
let G = null, last = null, V = null;     // newest state, its untouched copy, and the one on screen
let busy = false, rolling = false, seen = -1, sel = [], sent = null, table = null;
let lastHost = 0, quiet = 0, lastLoop = 0, loopT = null, gotAt = 0;
let chat = [], unread = 0, typers = {}, swapped = false;
const mySeat = () => V && V.seats ? V.seats.findIndex(s => s.pid === me && !s.bot) : -1;
const myTurn = () => !!V && V.phase === 'play' && V.t.s === mySeat() && mySeat() >= 0;
const iHost = () => !!host;
const myName = () => cleanName($('name').value || LS('name') || 'Player');

async function identity() {
  me = SS('pid') || LS('pid') || uid(12);
  if (navigator.locks) { // a second tab in the same browser counts as a second person
    const free = await new Promise(r => navigator.locks.request('farkle-' + me, { ifAvailable: true }, l => { r(!!l); return l ? new Promise(() => {}) : undefined; }).catch(() => r(true)));
    if (!free) { me = uid(12); navigator.locks.request('farkle-' + me, () => new Promise(() => {})); } else if (!LS('pid')) LS('pid', me);
  } else LS('pid', me);
  SS('pid', me);
}
function reset() {
  clearInterval(loopT); if (host) { clearInterval(host.timer); clearInterval(host.beat); }
  if (net) net.close();
  net = host = G = last = V = null; sel = []; sent = null; seen = -1; rolling = false; quiet = 0; swapped = false; typers = {}; closeOver();
}
function startHosting(saved, quietly) {
  const keepChat = !!saved; reset();
  code = saved ? saved.code : Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[randInt(22)]).join('');
  if (!keepChat) chat = [];
  watching = false;
  const h = host = new Host(code, me, saved); let pend = 0;
  const push = () => { pend = 0; if (host !== h) return; const v = h.view(); net.send({ k: 's', s: v }); LS('host', { at: Date.now(), S: h.S }); take(v); };
  h.onChange = () => { if (!pend) pend = setTimeout(push, 30); };
  net = new Net(code, m => {
    if (host !== h) return;
    if (m.k === 'a') { if (m.f !== me) { h.act(m.f, m.a); if (m.a && m.a.t === 'hi') { h.onChange(); net.send({ k: 'hist', to: m.f, c: chat.filter(c => !c.sys).slice(-40) }); } } return; }
    if (m.k === 's' || m.k === 'beat') { // another phone is hosting too: the newer takeover wins
      const ep = m.k === 's' ? m.s && m.s.ep : m.ep, who = m.k === 's' ? m.s && m.s.host : m.h;
      if (who === h.S.host || !Number.isInteger(ep)) return;
      if (ep > h.S.ep || (ep === h.S.ep && who < h.S.host)) { LS('host', null); joinRoom(code); if (m.k === 's') take(m.s); } else h.onChange();
      return;
    }
    hear(m);
  }, ok => { if (ok) push(); status(); });
  h.timer = setInterval(() => h.tick(), 200);
  h.beat = setInterval(() => net.send({ k: 'beat', v: h.S.v, ep: h.S.ep, h: h.S.host }), 3000);
  loopT = setInterval(loop, 1000);
  remember(true);
  if (!saved) h.act(me, { t: 'hi', name: myName(), skin: LS('skin') }); else h.changed();
  if (quietly) toast(quietly, 4200);
}
function joinRoom(c, watch) {
  const same = c === code; reset(); code = c; watching = !!watch; lastHost = 0; if (!same) chat = SS('chat-' + c) || [];
  let n = 0;
  net = new Net(code, m => {
    if (m.k === 's' || m.k === 'beat') {
      const ep = m.k === 's' ? m.s && m.s.ep : m.ep; if (G && ep < G.ep) return;
      lastHost = Date.now(); quiet = 0;
      if (m.k === 's') take(m.s); else if (!G || m.v > G.v || m.ep > G.ep) hello();
      return status();
    }
    if (m.k === 'end') { goHome(); return toast('The host closed the table', 4000); }
    if (m.k === 'take' && m.to === me && m.s) return startHosting(Host.adopt(m.s, me), 'Your phone is running the game now. Keep this page open.');
    hear(m);
  }, ok => { if (ok) hello(); status(); });
  const hello = () => net && net.send({ k: 'a', f: me, a: { t: 'hi', name: myName(), skin: LS('skin'), watch: watching, keep: !!G } });
  loopT = setInterval(() => {
    n++; loop();
    if (!G) { if (n % 3 === 0) hello(); if (n === 15 && net) status(`No answer from room ${code}. Check the code, and that the host has the game open.`); }
    else if (n % 5 === 0) act({ t: 'ping' });
    if (G && n % 8 === 0 && G.phase !== 'lobby' && !G.seats.some(s => s.pid === me) && !(G.watch && G.watch[me])) hello();
  }, 1000);
  remember(false); view(); status();
}
function remember(h) { const x = { code, host: h, at: Date.now() }; SS('in', x); LS('in', x); try { history.replaceState(null, '', '#' + code); } catch (e) {} }
function goHome() { reset(); code = ''; SS('in', null); LS('in', null); LS('host', null); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} view(); }
function leave() {
  if (host) {
    const next = host.S.seats.find(s => !s.bot && s.pid !== me && !s.gone && host.online(s.pid));
    if (next) { const S = host.S; host.act(me, { t: 'leave' }); net.send({ k: 'take', to: next.pid, s: host.view() }); } else net.send({ k: 'end' });
  } else act({ t: 'leave' });
  goHome();
}
const act = a => { if (host) host.act(me, a); else if (net) net.send({ k: 'a', f: me, a }); };
/* Rolls and banks are sent again until the host answers, in case one gets lost. */
function play(a) {
  if (!V || sent) return;
  a = { ...a, q: G.q }; const s = sent = { a, left: 7 };
  render(); act(a);
  if (host) return void setTimeout(() => { if (sent === s) { sent = null; render(); } }, 700);
  const again = () => { if (sent !== s) return; if (!s.left--) { sent = null; table.shaking = null; place(); render(); return toast('That didn’t get through. Try again.'); } act(a); setTimeout(again, 1400); };
  setTimeout(again, 1400);
}
/* Runs each second. If the host's phone goes quiet, the next phone in line takes over. */
function loop() {
  const now = Date.now(), slept = now - lastLoop > 4000; lastLoop = now;
  for (const k in typers) if (now - typers[k] > 4000) { delete typers[k]; drawTyping(); }
  if (host || slept || document.hidden || !net || !net.live || !G || now - lastHost < 6000) { quiet = 0; return; }
  quiet++; status();
  const line = G.seats.filter(s => !s.bot && !s.gone && s.pid !== G.host && s.on).map(s => s.pid), i = line.indexOf(me);
  if (i >= 0 && quiet > (G.phase === 'play' ? 8 : 50) + i * 9) { const old = G.host; startHosting(Host.adopt(last, me), 'The host dropped out, so your phone is running the game now. Keep this page open.'); host.seen[old] = now - 19000; } // already silent for a while, so don't make everyone wait again
}
function status(msg) {
  let t = msg || '';
  if (!t && net) {
    if (!net.ok) t = V ? 'Reconnecting…' : 'Connecting…';
    else if (!host && !G) t = `Looking for room ${code}…`;
    else if (!host && quiet > 4) t = 'Waiting for the host’s phone…';
  }
  clearTimeout(status.t); const show = () => { $('net').textContent = t; $('net').classList.toggle('show', !!t); };
  if (t && V && !msg) status.t = setTimeout(show, 1500); else show();
}

/* A new state arrived. Animations finish before the next state is shown. */
function take(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.seats) || s.seats.length > MAX_SEATS || !['lobby', 'play', 'over'].includes(s.phase) || (s.phase === 'play' && !s.t)) return;
  if (G && (s.ep < G.ep || (s.ep === G.ep && s.host === G.host && s.v <= G.v))) return;
  last = s; const old = G; G = JSON.parse(JSON.stringify(s)); gotAt = Date.now();
  if (G.ends) G.ends += gotAt;
  G.seats.forEach(x => { x.skin = skinOf(x.skin); });
  if (sent && G.q !== sent.a.q) sent = null;
  if (G.rec) keepGames([G.rec]);
  if (!old) { seen = G.evn; swapBook(); }
  status(); pump();
}
async function pump() {
  if (busy) return; busy = true;
  try {
    while (G && V !== G) {
      const s = G, old = V, t = s.t, rolled = old && s.phase === 'play' && s.roll > old.roll && t.thr > 0;
      if (!old || old.q !== s.q) sel = [];
      const evs = s.ev.filter(e => e.n > seen); seen = Math.max(seen, s.evn);
      V = s; view();
      if (rolled) {
        const idx = freeDice(t);
        if (evs.some(e => e.k === 'hot')) { callout('Hot dice!', 'All six scored. Roll them all again.', 1300); sfx.hot(); buzz([30, 40, 30, 40, 60]); }
        if (!document.hidden) { rolling = true; table.setSkin(s.seats[t.s].skin); table.setMood(1); render(); place(); await table.roll(idx, idx.map(i => t.d[i])); rolling = false; }
      }
      if (V !== s) continue; // left the room meanwhile
      place(); render(); evs.forEach(e => onEvent(e, s));
      if (s.phase === 'over') await showOver(s, !!old && old.phase === 'play');
    }
  } catch (e) { rolling = false; console.error(e); } finally { busy = false; }
}
function onEvent(e, s) {
  const seat = s.seats[e.s], n = seat ? seat.name : '', mine = seat && seat.pid === me;
  switch (e.k) {
    case 'start': note(`New game. ${n} rolls first.`); callout(mine ? 'You’re first' : `${n} is first`, `First to ${fmt(s.opts.target)}`, 1700); break;
    case 'rare': {
      const name = e.k2 === 's4' ? `Four ${FACE_WORD[e.f]}` : e.k2 === 's5' ? `Five ${FACE_WORD[e.f]}` : e.k2 === 's6' ? `Six ${FACE_WORD[e.f]}` : RARE[e.k2][0];
      callout(name + '!', RARE[e.k2] && RARE[e.k2][1] ? `${RARE[e.k2][1]} rolls` : '', 1500); sfx.rare(); buzz([20, 30, 60]);
      if (e.k2 !== 's4') { note(`${n} rolled ${name.toLowerCase()}`); confetti(40, [SKINS[seat.skin].line, '#ffd25e', '#f7efe3']); }
      break;
    }
    case 'farkle':
      callout('Farkle!', e.pen ? `Three in a row. ${mine ? 'You lose' : n + ' loses'} ${fmt(e.pen)}.` : e.lost ? `${mine ? 'You lose' : n + ' loses'} ${fmt(e.lost)}` : e.six ? 'On all six dice' : 'No points this turn', 2100, 'bad');
      sfx.farkle(); buzz(mine ? [90, 60, 90, 60, 220] : 60);
      if (e.pen) note(`${n} farkled three times in a row and lost ${fmt(e.pen)}`); else if (e.lost >= 500) note(`${n} farkled away ${fmt(e.lost)}`); else if (e.six) note(`${n} farkled on all six dice`);
      break;
    case 'bank': callout('+' + fmt(e.pts), e.opened && s.opts.open ? `${mine ? 'You’re' : n + ' is'} on the board` : mine ? 'Banked' : `${n} banks it`, 1300); sfx.bank(); buzz(30); break;
    case 'lead': note(`${n} takes the lead`); break;
    case 'final': setTimeout(() => { if (V && V.phase === 'play') callout('Last chance', `${mine ? 'You' : n} reached ${fmt(e.tot)}. Everyone else gets one more turn.`, 2300); }, 1100); note(`${n} reached ${fmt(e.tot)}. Everyone else gets one last turn.`); sfx.hot(); break;
    case 'tie': callout('Tied!', 'One more turn each to settle it', 2000); note('It’s a tie. The tied players roll one more turn each.'); break;
    case 'timeout': toast(`Time’s up for ${mine ? 'you' : n}`); break;
    case 'left': note(`${n} left. The computer plays their turns.`); break;
    case 'back': if (!mine) { note(`${n} is back`); toast(`${n} is back`); } break;
    case 'over': note(`${n} wins with ${fmt(seat.score)}`); break;
  }
}
let callT;
function callout(a, b, ms = 1500, cls = '') { const c = $('call'); c.className = ''; void c.offsetWidth; c.children[0].textContent = a; c.children[1].textContent = b || ''; c.style.setProperty('--for', ms + 'ms'); c.className = `show ${cls} ${a.length > 9 ? 'long' : ''}`; clearTimeout(callT); callT = setTimeout(() => { c.className = ''; }, ms); }

/* ---------- The table ---------- */
let demo = { d: [5, 1, 3, 6, 1, 4], k: [0, 0, 0, 0, 0, 0], roll: 1 };
const V3SRC = 'vendor/table3d.js' + (document.currentScript.src.match(/\?.*/) || [''])[0];
async function makeTable() {
  let ok = set.three && !/[?&]flat/.test(location.search);
  if (ok) ok = await new Promise(res => { const x = document.createElement('script'); x.src = V3SRC; x.onload = () => res(true); x.onerror = () => res(false); document.head.append(x); });
  if (ok) try { table = new Table3D($('cv')); } catch (e) { console.warn('No 3D here, using flat dice'); ok = false; }
  if (!ok) table = new Table2D();
  $('tray').classList.toggle('flat', !ok);
  let n = 0, t0 = 0; table.onHit = v => { const t = performance.now(); if (t - t0 < 22) return; t0 = t; clack(v); if (v > .45 && ++n % 2) buzz(8); };
  $('hits').innerHTML = [0, 1, 2, 3, 4, 5].map(i => `<button id="die${i}"></button>`).join('');
  $('hits').onclick = e => { const b = e.target.closest('button'); if (b) tapOn(+b.id.slice(3)); };
  new ResizeObserver(fit).observe($('tray'));
}
function fit() { const r = $('tray').getBoundingClientRect(); if (!r.width || !table) return; const game = document.body.dataset.view === 'game'; $('tray').classList.toggle('rail', game); $('tray').classList.toggle('tight', r.height < 405); const f = table.flat ? 20 : 0; table.resize(r.width - f, r.height - f, game); table.spotKey = null; place(true); }
let watchSel = [];
function place(snap) {
  if (!table) return;
  const v = document.body.dataset.view;
  if (v === 'home') { table.setSkin(skinOf(LS('skin') || 'bone')); table.setMood(1); table.place({ ...demo, sel: [], dim: [] }, snap); return targets([]); }
  if (v !== 'game' || !V || !V.t) return;
  const t = V.t, free = freeDice(t), mine = myTurn();
  table.setSkin(V.seats[t.s].skin);
  const pick = t.stage === 'pick' && !rolling, s = mine ? sel : watchSel.filter(i => free.includes(i));
  const dim = t.stage === 'bust' && !rolling ? free : pick && (set.hints || !mine) ? free.filter(i => !tapDie(t.d, free, [], i, V.opts)) : [];
  table.setMood(t.stage === 'bust' && !rolling ? .3 : 1);
  table.place({ d: t.d, k: t.k, sel: pick ? s : [], dim, roll: V.roll, rolling }, snap);
  targets(pick && mine && !sent ? free : t.stage === 'ready' && mine && !sent ? [0, 1, 2, 3, 4, 5] : []);
}
function targets(on) {
  const P = table.spots(), home = document.body.dataset.view === 'home', t = V && V.t;
  P.forEach((p, i) => {
    const b = $('die' + i), z = Math.max(44, p.r * 1.24); b.style.left = p.x + 'px'; b.style.top = p.y + 'px'; b.style.width = b.style.height = (table.flat ? p.r * .96 : z) + 'px';
    const act = home || on.includes(i); b.disabled = !act; b.tabIndex = act ? 0 : -1;
    b.setAttribute('aria-label', home || (t && t.stage === 'ready') ? 'Roll the dice' : `Die showing ${t ? t.d[i] : ''}`); b.setAttribute('aria-pressed', sel.includes(i)); b.classList.toggle('on', table.flat && !home && (myTurn() ? sel : watchSel).includes(i) && !!t && t.stage === 'pick');
  });
}
async function tapOn(i) {
  if (document.body.dataset.view === 'home') {
    if (rolling) return; rolling = true; sfx.tap(); $('heroTxt').textContent = 'Rolling…';
    demo = { d: demo.d.map(() => randInt(6) + 1), k: demo.k, roll: demo.roll + 1 }; const d = demo.d;
    await table.roll([0, 1, 2, 3, 4, 5], d); rolling = false; if (document.body.dataset.view !== 'home') return; place();
    const b = bestPick(d, [0, 1, 2, 3, 4, 5]), r = rareRoll(d); $('heroTxt').textContent = !b.pts ? 'Farkle! Nothing scores.' : `${r && RARE[r.k] ? RARE[r.k][0] + '! ' : ''}Worth ${fmt(b.pts)} points`; if (!b.pts) sfx.farkle(); else if (r) sfx.rare(); return;
  }
  if (!myTurn() || rolling || sent) return;
  const t = V.t; if (t.stage === 'ready') return doRoll(); if (t.stage !== 'pick') return;
  const next = tapDie(t.d, freeDice(t), sel, i, V.opts);
  if (!next) { sfx.no(); buzz(25); const b = $('die' + i); b.classList.remove('shakeno'); void b.offsetWidth; b.classList.add('shakeno'); return toast(`A lone ${t.d[i]} doesn’t score`, 1500); }
  choose(next);
}
function choose(s) { if (s.length > sel.length) sfx.pick(s.length); else sfx.drop(); buzz(12); sel = s; net && net.send({ k: 'sel', f: me, q: V.q, sel }); place(); render(); }
function doRoll(left) {
  if (!myTurn() || rolling || sent) return; const t = V.t;
  if (t.stage === 'ready') { table.shake([0, 1, 2, 3, 4, 5].slice(0, left ? t.left.n : 6)); buzz(20); return play({ t: 'roll', left: !!left }); }
  if (t.stage !== 'pick') return;
  if (!sel.length) return toast('Tap at least one scoring die to keep first');
  const rest = freeDice(t).filter(i => !sel.includes(i)); table.shake(rest.length ? rest : [0, 1, 2, 3, 4, 5]); buzz(20); play({ t: 'roll', sel });
}
function doBank() { if (myTurn() && !rolling && !sent && V.t.stage === 'pick') { sel = bestPick(V.t.d, freeDice(V.t), V.opts).sel; place(); play({ t: 'bank' }); } }

/* ---------- Drawing ---------- */
function view() {
  const v = !net || !V ? 'home' : V.phase === 'lobby' ? 'lobby' : 'game', was = document.body.dataset.view;
  if (v !== was || !view.done) {
    view.done = true; document.body.dataset.view = v;
    if (v === 'home') $('heroSlot').append($('tray')); if (v === 'game') $('traySlot').append($('tray'));
    if (v !== 'home') document.querySelectorAll('#modals .back').forEach(b => b.dataset.keep || b.remove());
    if (v === 'home') openChat(false);
    if (table) fit(); awake();
    if (v === 'game' || v === 'home') drawChat();
  }
  if (v !== 'game' || V.phase !== 'over') closeOver();
  render();
}
function render() {
  const v = document.body.dataset.view;
  if (v === 'home') return drawHome();
  if (!V) return;
  if (v === 'lobby') drawLobby(); else drawGame();
  if (V.phase === 'over' && $('over')) overFoot();
}
function drawHome() {
  const link = linkCode(), old = LS('in'), fresh = old && !SS('in') && Date.now() - old.at < 6 * 36e5 && old.code !== link;
  $('joinLinked').hidden = !link; if (link) $('bJoinLink').textContent = `Join table ${link}`;
  $('bHost').className = 'btn ' + (link ? 'plain' : 'butter'); $('rejoin').hidden = !fresh || !!net; if (fresh) $('rejoin').textContent = `Back to table ${old.code}`;
}
const linkCode = () => { const c = location.hash.slice(1).toUpperCase(); return /^[A-Z]{5}$/.test(c) ? c : ''; };
const inviteURL = () => location.href.split('#')[0].split('?')[0] + '#' + code;
const RULES = [
  ['target', 'Play to', '', v => fmt(v)], ['open', 'Points needed to get on the board', 'Your first bank has to be at least this much.', v => v ? fmt(v) : 'None'], ['ones', 'Three 1s are worth', '', v => fmt(v)],
  ['big', 'Four, five or six of a kind', '', v => v === 'flat' ? '1,000 / 2,000 / 3,000' : 'Doubles each time'], ['pen', 'Three farkles in a row', '', v => v ? 'Lose 1,000' : 'No penalty'],
  ['left', 'Roll the leftovers', 'The next player can roll the dice you didn’t use and start with your points. You keep yours too.', v => v ? 'On' : 'Off'], ['timer', 'Time limit per move', '', v => v ? v + ' sec' : 'Off']
];
let qrFor = '';
function drawLobby() {
  $('lcode').textContent = code;
  if (qrFor !== code) { qrFor = code; const q = qrcode(0, 'M'); q.addData(inviteURL()); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
  const wins = Object.fromEntries(readBook(book.games).people.map(p => [p.name.toLowerCase(), p])), n = V.seats.length;
  $('seatHead').textContent = `Players (${n} of ${MAX_SEATS})`;
  $('seatList').innerHTML = V.seats.map((s, i) => { const w = wins[s.name.toLowerCase()]; return `<li>${dieSVG(i + 1, s.skin)}<div><b>${esc(s.name)}${s.pid === me ? ' (you)' : ''}</b><small>${s.bot ? 'Computer' : [s.pid === V.host ? 'Host' : s.on ? 'Ready' : 'Phone asleep', w ? `${plural(w.wins, 'win')} in ${plural(w.games, 'game')}` : 'first game'].join(', ')}</small></div>${iHost() && s.pid !== me ? `<button class="ic" data-kick="${esc(s.pid)}" aria-label="Remove ${esc(s.name)}">${ICON.close}</button>` : ''}</li>`; }).join('');
  $('bBot').hidden = !iHost() || n >= MAX_SEATS;
  const mine = V.seats[mySeat()], used = V.seats.map(s => s.skin);
  $('skins').parentElement.hidden = !mine;
  $('skins').innerHTML = SKIN_IDS.map(k => `<button data-skin="${k}" aria-label="${SKINS[k].name} dice" aria-pressed="${!!mine && mine.skin === k}" ${used.includes(k) && !(mine && mine.skin === k) ? 'disabled' : ''}>${dieSVG(5, k)}</button>`).join('');
  $('rules').innerHTML = RULES.map(([k, name, tip, f]) => `<div class="rule"><span id="r-${k}">${name}</span>${tip ? `<small>${tip}</small>` : ''}<div class="seg" role="group" aria-labelledby="r-${k}">${(iHost() ? CHOICES[k] : [V.opts[k]]).map(v => `<button data-opt="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${V.opts[k] === v}" ${iHost() ? '' : 'disabled'}>${f(v)}</button>`).join('')}</div></div>`).join('');
  $('lbShake').setAttribute('aria-checked', set.shake);
  const seat = !iHost() && !mine && n < MAX_SEATS; $('bStart').hidden = !iHost() && !seat; $('bStart').disabled = iHost() && n < 2; $('bStart').textContent = seat ? 'Take a seat' : 'Start the game';
  const h = V.seats.find(s => s.pid === V.host); $('lobNote').textContent = iHost() ? (n < 2 ? 'Send the link, or add a computer player to practice.' : `${plural(n, 'player')} at the table`) : seat ? 'You don’t have a seat right now.' : mySeat() < 0 ? 'The table is full, so you’re watching.' : `${h ? h.name : 'The host'} starts the game and picks the rules.`;
}
function drawGame() {
  const S = V, t = S.t, R = S.opts, N = S.seats, mine = myTurn(), top = Math.max(...N.map(s => s.score)), who = N[t.s];
  $('gRound').textContent = S.final ? (S.final.tie ? 'Tie-break' : 'Final round') : `Round ${S.round}`; $('gGoal').textContent = `First to ${fmt(R.target)}`;
  const busted = t.stage === 'bust' && rolling, pl = N.map((s, i) => {
    const now = S.phase === 'play' && i === t.s, fk = s.fk - (busted && now ? 1 : 0), away = !s.bot && (s.gone || !s.on);
    return `<button class="pl ${now ? 'now' : ''} ${away ? 'off' : ''}" data-p="${i}" aria-label="${esc(s.name)}, ${fmt(s.score)} points${now ? ', rolling now' : ''}">${dieSVG(i + 1, s.skin)}<b>${esc(s.name)}</b><strong>${s.open || s.score ? fmt(s.score) : '–'}</strong><span class="prog" style="display:block"><i style="width:${Math.min(100, s.score / R.target * 100)}%;background:${now ? '#b3202f' : SKINS[s.skin].line}"></i></span>${s.score === top && top > 0 ? `<span class="lead">${ICON.lead}</span>` : ''}${fk > 0 && R.pen ? `<span class="xs">${ICON.x.repeat(Math.min(3, fk))}</span>` : ''}${now && R.timer ? '<i class="clock"></i>' : ''}</button>`;
  }).join('');
  if (drawGame.pl !== pl) { drawGame.pl = pl; $('players').innerHTML = pl; }
  const free = freeDice(t), s = mine ? sel : watchSel.filter(i => free.includes(i)), got = t.stage === 'pick' && !rolling && s.length ? scoreDice(s.map(i => t.d[i]), R) : null;
  const best = t.stage === 'pick' ? bestPick(t.d, free, R) : { pts: 0, sel: [] }, name = mine ? 'You' : who.name;
  $('tWho').textContent = mine ? 'Your turn' : `${who.name}’s turn`;
  $('tPts').textContent = t.stage === 'bust' && !rolling ? '0' : fmt(t.pts + (got ? got.pts : 0));
  $('tSel').textContent = got ? got.parts.map(p => `${p.name} ${fmt(p.pts)}`).join(' + ') : t.stage === 'pick' && !rolling && t.hot ? `Hot dice${t.hot > 1 ? ' x' + t.hot : ''}` : '';
  $('turnbox').hidden = S.phase !== 'play';
  // Buttons
  const act = mine && S.phase === 'play', idle = rolling || !!sent, pick = act && t.stage === 'pick' && !idle;
  $('acts').hidden = !act; $('cheer').hidden = act; $('bAll').hidden = !pick || best.sel.length === s.length; const outed = mySeat() >= 0 && N[mySeat()].gone && S.phase === 'play'; $('bBack').hidden = !outed; if (outed) { $('acts').hidden = true; $('cheer').hidden = false; $('bAll').hidden = true; }
  $('bNudge').hidden = outed || act || S.phase !== 'play' || who.bot || who.auto || mySeat() < 0 || idle;
  const roll = $('bRoll'), bank = $('bBank'), put = (b, x, y) => { b.children[0].textContent = x; b.children[1].textContent = y; b.children[1].hidden = !y; };
  let st = '';
  if (act) {
    const left = t.left && t.stage === 'ready' ? t.left : null;
    if (t.stage === 'ready') { put(roll, 'Roll all six', ''); roll.disabled = idle; $('bBank').hidden = !left; if (left) { put(bank, `Roll ${left.n === 6 ? 'hot dice' : plural(left.n, 'die').replace('dies', 'dice')}`, `Start with ${fmt(left.pts)}${set.odds ? `, ${Math.round(farkleRisk(left.n) * 100)}% farkle risk` : ''}`); bank.disabled = idle; } st = idle ? 'Rolling…' : left ? `${N[left.s].name} left ${plural(left.n, 'die').replace('dies', 'dice')} on the table` : set.shake ? 'Shake your phone, or tap the dice' : 'Tap the dice or the button'; }
    else {
      const n = free.length - s.length || 6, hot = pick && s.length === free.length, total = t.pts + best.pts, can = who.open || total >= R.open;
      $('bBank').hidden = false;
      put(roll, hot ? 'Roll all six again' : s.length && pick ? `Roll ${n} ${n === 1 ? 'die' : 'dice'}` : 'Roll again', pick && s.length ? (set.odds ? `${Math.round(farkleRisk(n) * 100)}% farkle risk` : '') : pick ? 'Pick dice first' : ''); roll.disabled = !pick;
      put(bank, t.stage === 'pick' && !rolling ? `Bank ${fmt(total)}` : 'Bank', !pick ? '' : can ? `Makes ${fmt(who.score + total)}` : `Need ${fmt(R.open)} to get on`); bank.disabled = !pick || !can;
      const topOther = Math.max(...N.filter((_, i) => i !== t.s).map(x => x.score));
      st = rolling || sent ? 'Rolling…' : t.stage === 'bust' ? (t.pts ? `That cost you ${fmt(t.pts)}` : 'Nothing scored') : t.stage === 'done' ? 'Banked' : S.final && who.score + total <= topOther ? `You need ${fmt(topOther - who.score + 1)} this turn to win` : hot ? 'All six score. You get all of them back.' : s.length ? (set.shake ? 'Shake to roll the rest, or bank' : 'Roll the rest, or bank') : 'Tap the dice you want to keep';
    }
  } else st = S.phase !== 'play' ? '' : rolling ? `${name} is rolling…` : who.auto ? `The computer is playing for ${who.name}` : t.stage === 'ready' ? `Waiting for ${name} to roll` : t.stage === 'pick' ? `${name} is choosing` : t.stage === 'bust' ? `${name} farkled` : `${name} banked ${fmt(t.pts)}`;
  if (got && $('tray').classList.contains('tight')) st = $('tSel').textContent;
  if (outed) st = 'The computer is playing your turns';
  if (S.phase === 'play' && mySeat() < 0) st += '. You’re watching.';
  $('stat').textContent = SH.on ? shakeWord : st;
  if (act && t.stage === 'ready' && drawGame.ping !== S.q) { drawGame.ping = S.q; sfx.turn(); buzz([40, 60, 40]); if (document.hidden) document.title = 'Your turn!'; }
  if (!act || !document.hidden) document.title = 'The Effin Dice Game';
}
setInterval(() => { const c = document.querySelector('.clock'); if (c && V && V.ends) { const f = Math.max(0, Math.min(1, (V.ends - Date.now()) / (V.opts.timer * 1000))); c.style.transform = `scaleX(${f})`; const s = Math.ceil((V.ends - Date.now()) / 1000); if (myTurn() && s <= 5 && s > 0 && s !== setInterval.s) { setInterval.s = s; sfx.tap(); } } else if (c) c.style.transform = 'scaleX(0)'; }, 200);

/* ---------- Chat ---------- */
const QUICK = ['Nice roll!', 'Ouch!', 'Roll again, I dare you', 'Bank it!', 'So lucky', 'Hurry up!', 'Good game'];
const seatFor = p => (V && V.seats || []).findIndex(s => s.pid === p);
function hear(m) { // messages that don't change the game
  if (m.k === 'c' && m.c && typeof m.c.id === 'string') return addChat(m.c, true);
  if (m.k === 'hist' && m.to === me && Array.isArray(m.c)) { m.c.forEach(c => addChat(c)); return drawChat(); }
  if (m.k === 'typ' && m.f !== me) { typers[m.n] = Date.now(); return drawTyping(); }
  if (m.k === 'sel' && V && V.q === m.q && V.seats[V.t.s].pid === m.f && Array.isArray(m.sel)) { watchSel = m.sel.filter(Number.isInteger); place(); return drawGame(); }
  if (m.k === 'nudge' && m.to === me) { toast(`${cleanName(m.n)} says it’s your turn`); sfx.nudge(); return buzz([120, 80, 120, 80, 200]); }
  if (m.k === 'have' && host && Array.isArray(m.ids)) return swapWith(m);
  if (m.k === 'want' && m.to === me && Array.isArray(m.ids)) return sendGames(m.ids);
  if (m.k === 'games' && Array.isArray(m.g)) keepGames(m.g, m.del);
}
function addChat(c, live) {
  if (chat.some(x => x.id === c.id)) return;
  const x = { id: c.id, p: c.p, n: c.sys ? '' : cleanName(c.n), sk: skinOf(c.sk), x: String(c.x || '').slice(0, 200), e: Number.isInteger(c.e) && EMOTES[c.e] ? c.e : -1, t: +c.t || Date.now(), sys: !!c.sys && !live };
  chat.push(x); if (!live) chat.sort((a, b) => a.t - b.t); if (chat.length > 150) chat.shift();
  SS('chat-' + code, chat.slice(-60));
  if (!live) return;
  delete typers[x.n]; drawTyping(); drawChat();
  const mine = x.p === me;
  if (!mine) { sfx.chat(); if (!chatShown()) unread++; }
  if (wide() ? x.e >= 0 : !chatShown()) bubble(x);
  drawBar();
}
function note(t) { chat.push({ id: uid(6), sys: true, x: t, t: Date.now() }); if (chat.length > 150) chat.shift(); drawChat(); }
function say(x, e = -1) { if (!net || (!x && e < 0)) return; const s = V && V.seats[mySeat()], c = { id: uid(8), p: me, n: s ? s.name : myName(), sk: s ? s.skin : LS('skin'), x, e, t: Date.now() }; net.send({ k: 'c', c }); addChat(c, true); }
const wide = () => matchMedia('(min-width:700px) and (min-height:500px)').matches && document.body.dataset.view === 'game';
const chatShown = () => wide() || $('chat').classList.contains('open');
function openChat(on) { $('chat').classList.toggle('open', on); if (on) { unread = 0; drawBar(); drawChat(); } else $('chatIn').blur(); }
function drawTyping() { const n = Object.keys(typers); $('typing').textContent = n.length ? `${n.join(' and ')} ${n.length > 1 ? 'are' : 'is'} typing…` : ''; }
function drawBar() { const c = [...chat].reverse().find(c => !c.sys); $('lastChat').textContent = c ? `${c.p === me ? 'You' : c.n}: ${c.e >= 0 ? EMOTES[c.e] + '!' : c.x}` : 'Chat with the table'; $('unread').hidden = !unread; $('unread').textContent = unread; }
function drawChat() {
  const L = $('log'), end = L.scrollHeight - L.scrollTop - L.clientHeight < 80; let prev = '';
  L.innerHTML = chat.length ? chat.map(c => { if (c.sys) { prev = ''; return `<div class="sys">${esc(c.x)}</div>`; } const head = prev !== c.p; prev = c.p; return `<div class="msg ${c.p === me ? 'me' : ''}">${head && c.p !== me ? `<small>${dieSVG(Math.max(1, seatFor(c.p) + 1), c.sk)}${esc(c.n)}</small>` : ''}${c.e >= 0 ? `<div class="stk">${emoteSVG(c.e, c.sk)}</div>` : `<p>${esc(c.x)}</p>`}</div>`; }).join('') : '<p class="none">No messages yet. Say hello, or tap one of the quick replies.</p>';
  if (end || chatShown()) L.scrollTop = L.scrollHeight; drawBar();
}
function bubble(c) {
  const b = document.createElement('div'), i = seatFor(c.p), el = document.querySelector(`.pl[data-p="${i}"]`), r = el && document.body.dataset.view === 'game' ? el.getBoundingClientRect() : { left: innerWidth / 2 - 40, width: 80, bottom: 70 };
  b.className = 'bub' + (c.e >= 0 ? ' stk' : ''); if (c.e >= 0) b.innerHTML = emoteSVG(c.e, c.sk); else b.textContent = c.x.length > 90 ? c.x.slice(0, 88) + '…' : c.x;
  document.querySelectorAll(`.bub[data-i="${i}"]`).forEach(x => x.remove()); b.dataset.i = i; $('bubbles').append(b);
  const w = b.offsetWidth || 116, cx = r.left + r.width / 2, x = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)); b.style.left = x + 'px'; b.style.top = ($('over') ? innerHeight - (c.e >= 0 ? 290 : 215) : r.bottom + 10) + 'px'; b.style.setProperty('--tip', Math.max(14, Math.min(w - 14, cx - x)) + 'px');
  setTimeout(() => b.remove(), c.e >= 0 ? 2600 : 4200);
}

/* ---------- Record book ----------
   Every phone keeps the full list of finished games. When phones meet at a
   table they compare lists and fill in what the others are missing. */
const book = Object.assign({ games: [], del: [] }, LS('book') || {});
const okGame = g => g && typeof g.id === 'string' && Array.isArray(g.p) && g.p.length > 1 && g.p.length <= MAX_SEATS && Number.isFinite(g.t) && g.p[g.w] && g.p.every(p => p && typeof p.n === 'string' && Number.isFinite(p.s)) && JSON.stringify(g).length < 6000;
function keepGames(list, del) {
  let n = 0;
  if (Array.isArray(del)) for (const id of del) if (typeof id === 'string' && !book.del.includes(id)) { book.del.push(id); book.games = book.games.filter(g => g.id !== id); n++; }
  for (const g of list) if (okGame(g) && !book.del.includes(g.id) && !book.games.some(x => x.id === g.id)) { g.h = Array.isArray(g.h) ? g.h : []; g.e = Array.isArray(g.e) ? g.e : []; g.p.forEach(p => { p.n = cleanName(p.n); p.k = skinOf(p.k); }); if (g.p.filter(p => !p.b).length > 1) { book.games.push(g); n++; } }
  if (!n) return; book.games.sort((a, b) => a.t - b.t); while (book.games.length > 400) book.games.shift(); while (book.del.length > 200) book.del.shift(); LS('book', book);
  if ($('bookBody')) drawBook();
}
function swapBook() { if (!swapped && net) { swapped = true; const n = net; setTimeout(() => { if (net === n && !host) n.send({ k: 'have', f: me, ids: book.games.map(g => g.id), del: book.del }); }, 900); } }
function swapWith(m) { const mine = book.games.map(g => g.id), theirs = new Set(m.ids); keepGames([], m.del); const lack = m.ids.filter(id => typeof id === 'string' && !mine.includes(id) && !book.del.includes(id)); if (lack.length) net.send({ k: 'want', to: m.f, ids: lack }); sendGames(mine.filter(id => !theirs.has(id)), true); }
function sendGames(ids, del) { const g = book.games.filter(x => ids.includes(x.id)); if (del && book.del.length && !g.length) net.send({ k: 'games', g: [], del: book.del }); for (let i = 0; i < g.length; i += 6) net.send({ k: 'games', g: g.slice(i, i + 6), del: i ? [] : book.del }); }
const day = t => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? 'Today' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== n.getFullYear() && { year: 'numeric' }) }); };
const RECORDS = [
  ['hiGame', 'Highest score', fmt], ['turn', 'Biggest single turn', fmt], ['winRun', 'Longest winning streak', v => plural(v, 'game')], ['loseRun', 'Longest losing streak', v => plural(v, 'game')], ['cold', 'Most farkles in a row', v => fmt(v)], ['fark', 'Most farkles in one game', v => fmt(v)],
  ['loGame', 'Lowest score', fmt], ['loWin', 'Lowest winning score', fmt], ['bust', 'Most lost on one farkle', fmt], ['back', 'Biggest comeback', v => fmt(v) + ' behind'], ['gap', 'Biggest win', v => 'by ' + fmt(v)], ['close', 'Closest win', v => 'by ' + fmt(v)],
  ['hot', 'Most hot dice in one game', v => fmt(v)], ['thr', 'Most rolls in one turn', v => fmt(v)], ['fast', 'Shortest game', v => plural(v, 'round')], ['long', 'Longest game', v => plural(v, 'round')]
];
let tab = 'wins';
function openBook(t) { tab = t || 'wins'; sheet('Record book', `<div class="tabs" role="tablist">${[['wins', 'Wins'], ['recs', 'Records'], ['rare', 'Rare rolls'], ['games', 'Games']].map(([k, n]) => `<button role="tab" data-tab="${k}">${n}</button>`).join('')}</div>`, '<div id="bookBody" style="display:grid;gap:12px"></div>', { full: true, keep: true }); drawBook(); }
function drawBook() {
  const b = readBook(book.games), B = $('bookBody'); if (!B) return;
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x.dataset.tab === tab));
  if (!b.games.length) { B.innerHTML = `<div class="empty">${dieSVG(1, 'marigold')}<b>No finished games yet</b><p>Games with at least two people are saved here when they end. Practice games against the computer aren’t counted.</p></div>`; return; }
  const streak = p => p.cur > 1 ? `on a ${p.cur}-game winning streak` : p.cur < -1 ? `${-p.cur} losses in a row` : p.cur === 1 ? 'won the last one' : 'lost the last one';
  if (tab === 'wins') B.innerHTML = `<div>${b.people.map((p, i) => `<button class="row top" data-who="${esc(p.name)}">${dieSVG(Math.min(6, i + 1), p.skin)}<div><b>${esc(p.name)}</b><small>${plural(p.games, 'game')}, ${Math.round(p.wins / p.games * 100)}% won, ${streak(p)}</small></div><strong>${p.wins}<small> ${p.wins === 1 ? 'win' : 'wins'}</small></strong></button>`).join('')}</div><p class="fine">Tap a name for their full record. People are matched by name, so use the same one each time.</p>`;
  if (tab === 'recs') B.innerHTML = `<div>${RECORDS.filter(([k]) => b.recs[k]).map(([k, n, f]) => { const r = b.recs[k]; return `<button class="row" data-game="${esc(r.id)}"><div><b>${n}</b><small>${k === 'long' || k === 'fast' ? `${esc(r.name)} won` : esc(r.name)}, ${day(r.t)}</small></div><strong>${f(r.v)}</strong></button>`; }).join('')}</div>`;
  if (tab === 'rare') {
    const log = b.games.flatMap(g => g.e.filter(e => RARE[e.k] && g.p[e.p] && !g.p[e.p].b).map(e => ({ ...e, n: g.p[e.p].n, t: g.t, id: g.id }))).slice(0, 25);
    B.innerHTML = `<div>${Object.entries(RARE).map(([k, [n, odds]]) => { const w = b.people.filter(p => p.rare[k]).sort((x, y) => y.rare[k] - x.rare[k]), sum = w.reduce((a, p) => a + p.rare[k], 0); return `<div class="row"><div><b>${n}</b><small>${odds ? odds + ' rolls. ' : ''}${w.length ? w.map(p => `${esc(p.name)} ${p.rare[k]}`).join(', ') : 'Nobody yet'}</small></div><strong>${sum}</strong></div>`; }).join('')}</div>${log.length ? `<h2 style="margin:12px 0 0">Latest</h2><div>${log.map(e => `<button class="row" data-game="${esc(e.id)}"><div><b>${esc(e.n)}</b><small>${rareText(e)}</small></div><strong><small>${day(e.t)}<br>round ${+e.r || 1}</small></strong></button>`).join('')}</div>` : ''}`;
  }
  if (tab === 'games') B.innerHTML = `<div>${b.games.map(g => `<button class="row" data-game="${esc(g.id)}">${dieSVG(g.w + 1, g.p[g.w].k)}<div><b>${esc(g.p[g.w].n)} won</b><small>${[...g.p].sort((x, y) => y.s - x.s).slice(1).map(p => `${esc(p.n)} ${fmt(p.s)}`).join(', ')}</small></div><strong>${fmt(g.p[g.w].s)}<small><br>${plural(g.r, 'round')}, ${day(g.t)}</small></strong></button>`).join('')}</div><div class="two"><button class="btn plain small" data-do="save">Save a backup</button><button class="btn plain small" data-do="load">Restore a backup</button></div>`;
}
const rareText = e => e.k === 'big' ? `Scored ${fmt(e.x)} in one turn` : e.k === 's6' || e.k === 's5' ? `${e.k === 's6' ? 'Six' : 'Five'} ${FACE_WORD[e.f] || 'of a kind'}` : e.k === 'hot3' ? 'Hot dice three times in one turn' : e.k === 'x0' ? 'Farkled on all six dice' : e.k === 'pen' ? 'Farkled three times in a row' : RARE[e.k][0];
function openPerson(name) {
  const p = readBook(book.games).people.find(x => sameName(x.name, name)); if (!p) return;
  const f = [[p.wins, p.wins === 1 ? 'win' : 'wins'], [p.games, p.games === 1 ? 'game played' : 'games played'], [fmt(p.hi), 'best score'], [fmt(p.lo), 'lowest score'], [fmt(p.sum / p.games | 0), 'average score'], [fmt(p.best), 'biggest turn'], [p.winRun, 'longest winning streak'], [p.loseRun, 'longest losing streak'], [p.runMax, 'most farkles in a row'], [(p.turns ? Math.round(p.fark / p.turns * 100) : 0) + '%', 'of turns farkled'], [fmt(p.lost), 'points farkled away'], [fmt(p.lostMax), 'worst single farkle'], [p.hot, 'hot dice'], [fmt(p.rounds), 'rounds played']];
  const r = Object.entries(RARE).filter(([k]) => p.rare[k]);
  sheet(esc(p.name), '', `<div class="facts">${f.map(([v, n]) => `<div><b>${v}</b><span>${n}</span></div>`).join('')}</div>${r.length ? `<h2 style="margin:8px 0 0">Rare rolls</h2><div class="tally">${r.map(([k, [n]]) => `<span>${n}: <b>${p.rare[k]}</b></span>`).join('')}</div>` : ''}`, { keep: true });
}
function openGame(id) {
  const g = book.games.find(x => x.id === id); if (!g) return;
  const s = sheet(`${esc(g.p[g.w].n)} won`, '', `<p class="fine">${day(g.t)}, ${plural(g.r, 'round')}, about ${plural(g.m || 1, 'minute')}, first to ${fmt(g.g)}</p>${standings(g)}<h2 style="margin:8px 0 0">Round by round</h2>${raceHTML(g)}${awardsHTML(g)}${g.e.filter(e => RARE[e.k] && g.p[e.p]).length ? `<h2 style="margin:8px 0 0">Unusual moments</h2><div>${g.e.filter(e => RARE[e.k] && g.p[e.p]).map(e => `<div class="row"><div><b>${esc(g.p[e.p].n)}</b><small>${rareText(e)}</small></div><strong><small>round ${+e.r || 1}</small></strong></div>`).join('')}</div>` : ''}<button class="btn plain small" data-do="del">Remove this game</button>`, { keep: true });
  race(s.querySelector('.race'), g);
  s.querySelector('[data-do=del]').onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.className = 'btn danger small'; b.textContent = 'Tap again to remove it for everyone'; return; } keepGames([], [id]); if (net) net.send({ k: 'games', g: [], del: [id] }); s.remove(); toast('Game removed'); };
}
const standings = g => `<div>${g.p.map((p, i) => ({ p, i })).sort((a, b) => b.p.s - a.p.s).map(({ p, i }) => `<div class="row">${dieSVG(i + 1, p.k)}<div><b>${esc(p.n)}</b><small>${plural(p.fark || 0, 'farkle')}, best turn ${fmt(p.best)}${p.hot ? `, hot dice ${p.hot === 1 ? 'once' : p.hot === 2 ? 'twice' : p.hot + ' times'}` : ''}</small></div><strong>${fmt(p.s)}</strong></div>`).join('')}</div>`;
const awardsHTML = g => { const a = gameAwards(g); return a.length ? `<h2 style="margin:8px 0 0">Awards</h2><div>${a.map(x => `<div class="row">${dieSVG(x.i + 1, g.p[x.i].k)}<div><b>${x.name}: ${esc(g.p[x.i].n)}</b><small>${x.text}</small></div></div>`).join('')}</div>` : ''; };
/* Score by round, one line per player. Touch or hover to read a round. */
const raceHTML = () => '<div class="race"><svg role="img" aria-label="Scores after each round"></svg><div class="read"></div></div>';
function race(el, g) {
  const svg = el.firstChild, read = el.lastChild, H = [g.p.map(() => 0), ...g.h.filter(r => Array.isArray(r) && r.length === g.p.length)], n = H.length - 1; if (n < 1) return el.remove();
  let at = n;
  const draw = () => {
    const W = svg.clientWidth || 320, h = 210, L = 2, Rr = 92, T = 12, B = 24, max = Math.max(g.g, ...H.flat()) * 1.04, x = i => L + i / n * (W - L - Rr), y = v => T + (1 - v / max) * (h - T - B);
    const ends = g.p.map((p, i) => ({ i, y: y(H[n][i]) })).sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 18); const over = ends[ends.length - 1].y - (h - B); if (over > 0) for (let i = ends.length - 1; i >= 0; i--) ends[i].y = Math.min(ends[i].y, h - B - (ends.length - 1 - i) * 18);
    const step = Math.max(1, Math.ceil(n / 6)), ticks = Array.from({ length: n }, (_, i) => i + 1).filter(i => i % step === 0);
    svg.innerHTML = `<line x1="${L}" x2="${W - Rr}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,226,214,.3)"/><line x1="${L}" x2="${W - Rr}" y1="${y(g.g)}" y2="${y(g.g)}" stroke="rgba(255,226,214,.3)" stroke-dasharray="3 5"/><text class="ax" x="${L}" y="${y(g.g) - 5}">${fmt(g.g)}</text>${ticks.map(i => `<text class="ax" x="${x(i)}" y="${h - 5}" text-anchor="middle">${i}</text>`).join('')}<line x1="${x(at)}" x2="${x(at)}" y1="${T}" y2="${h - B}" stroke="rgba(255,226,214,.45)"/>` +
      g.p.map((p, i) => ({ p, i })).sort((a, b) => (a.i === g.w) - (b.i === g.w)).map(({ p, i }) => `<path d="${H.map((r, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)} ${y(r[i]).toFixed(1)}`).join('')}" fill="none" stroke="${SKINS[skinOf(p.k)].line}" stroke-width="${i === g.w ? 3.5 : 2}" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(at)}" cy="${y(H[at][i])}" r="4.500" fill="${SKINS[skinOf(p.k)].line}" stroke="#3a0a14" stroke-width="2"/>`).join('') +
      ends.map(e => `<svg x="${W - Rr + 8}" y="${e.y - 8}" width="16" height="16" viewBox="0 0 48 48">${dieSVG(e.i + 1, skinOf(g.p[e.i].k)).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg><text x="${W - Rr + 28}" y="${e.y + 5}">${esc(g.p[e.i].n.slice(0, 9))}</text>`).join('');
    read.innerHTML = `<span>${at ? 'After round ' + at : 'Start'}</span>` + g.p.map((p, i) => `<span>${esc(p.n)} <b>${fmt(H[at][i])}</b></span>`).join('');
  };
  const move = e => { const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n, Math.round((e.clientX - r.left - 2) / (r.width - 94) * n))); if (i !== at) { at = i; draw(); } };
  el.onpointerdown = move; el.onpointermove = move; draw(); const ro = new ResizeObserver(draw); ro.observe(svg);
}

/* ---------- Winner screen ---------- */
function closeOver() { const o = $('over'); if (o) { o.remove(); bits = []; } document.querySelector('.ofoot')?.remove(); }
async function showOver(s, live) {
  if (live) await new Promise(r => setTimeout(r, 1500));
  if (V !== s || G.phase !== 'over' || !s.rec || $('over')) return;
  const g = JSON.parse(JSON.stringify(s.rec)), w = g.p[g.w], mine = s.seats[g.w].pid === me, counts = g.p.filter(p => !p.b).length > 1;
  g.p.forEach(p => { p.k = skinOf(p.k); });
  const now = readBook(book.games).recs, was = readBook(book.games.filter(x => x.id !== g.id)), fresh = counts && was.games.length ? RECORDS.filter(([k]) => now[k] && now[k].id === g.id && (!was.recs[k] || was.recs[k].v !== now[k].v)) : [];
  const ppl = readBook(book.games).people.slice(0, 8), o = document.createElement('div'); o.id = 'over';
  o.innerHTML = `<div class="crown"><div class="big">${emoteSVG(mine || !w.b ? 0 : 4, w.k)}</div><h1>${mine ? 'You win!' : esc(w.n) + ' wins!'}</h1><p>${fmt(w.s)} points in ${plural(g.r, 'round')}</p></div>
    <div class="osec">${fresh.slice(0, 5).map(([k, n, f]) => `<div class="new"><b>New record: ${n.toLowerCase()}</b>${esc(now[k].name)}, ${f(now[k].v)}</div>`).join('')}${standings(g)}</div>
    <div class="osec"><h2>Round by round</h2>${raceHTML()}</div><div class="osec">${awardsHTML(g)}</div>
    <div class="osec"><h2>${counts ? 'Wins so far' : 'Practice game'}</h2>${counts ? `<div>${ppl.map((p, i) => `<button class="row top" data-who="${esc(p.name)}">${dieSVG(Math.min(6, i + 1), p.skin)}<div><b>${esc(p.name)}</b><small>${plural(p.games, 'game')}, best score ${fmt(p.hi)}</small></div><strong>${p.wins}</strong></button>`).join('')}</div>` : '<p class="fine">The record book only counts games with at least two people.</p>'}</div>`;
  document.body.append(o); const f = document.createElement('div'); f.className = 'ofoot'; document.body.append(f); overFoot(); race(o.querySelector('.race'), g); openChat(false);
  if (live) { sfx.win(); buzz([60, 60, 60, 60, 200]); confetti(170, [SKINS[w.k].line, '#ffd25e', '#f7efe3', '#ff7c86']); }
}
function overFoot() {
  const f = document.querySelector('.ofoot'); if (!f || !V) return; const h = V.seats.find(s => s.pid === V.host), html = iHost() ? '<button class="btn butter" data-do="again">Play again</button><div class="two g"><button class="btn plain small" data-do="rules">Change rules</button><button class="btn plain small" data-do="book">Record book</button><button class="btn plain small" data-do="chat">Chat</button></div>' : `<p>Waiting for ${esc(h ? h.name : 'the host')} to start the next game</p><div class="two" style="grid-template-columns:1fr 1fr"><button class="btn plain small" data-do="book">Record book</button><button class="btn plain small" data-do="chat">Chat</button></div>`;
  if (f.dataset.h !== String(iHost()) + (h && h.name)) { f.dataset.h = String(iHost()) + (h && h.name); f.innerHTML = html; }
}

/* ---------- Sheets ---------- */
function sheet(title, head, body, o = {}) {
  const d = document.createElement('div'); d.className = 'back'; if (o.keep) d.dataset.keep = 1;
  d.innerHTML = `<div class="sheet ${o.full ? 'full' : ''}" role="dialog" aria-modal="true" aria-label="${title}"><header><h2>${title}</h2><button class="ic" data-close aria-label="Close">${ICON.close}</button></header>${head}<div class="body">${body}</div></div>`;
  d.onclick = e => { if (e.target === d || e.target.closest('[data-close]')) d.remove(); }; $('modals').append(d); d.querySelector('[data-close]').focus({ preventScroll: true }); return d;
}
addEventListener('keydown', e => { if (e.key !== 'Escape') return; const b = [...document.querySelectorAll('#modals .back')].pop(); if (b) b.remove(); else openChat(false); });
function openCard() {
  const R = V ? V.opts : DEFAULTS, dc = v => `<div class="dc">${v.map(x => dieSVG(x, 'bone')).join('')}</div>`, big = [4, 5, 6].map(k => R.big === 'flat' ? fmt([1000, 2000, 3000][k - 4]) : 'x' + 2 ** (k - 3));
  const rows = [[dc([1]), 'Each 1', 100], [dc([5]), 'Each 5', 50], [dc([1, 1, 1]), 'Three 1s', R.ones], [dc([2, 2, 2]), 'Three 2s', 200], [dc([3, 3, 3]), 'Three 3s', 300], [dc([4, 4, 4]), 'Three 4s', 400], [dc([5, 5, 5]), 'Three 5s', 500], [dc([6, 6, 6]), 'Three 6s', 600], [dc([3, 3, 3, 3]), 'Four of a kind', big[0]], [dc([4, 4, 4, 4, 4]), 'Five of a kind', big[1]], [dc([6, 6, 6, 6, 6, 6]), 'Six of a kind', big[2]], [dc([1, 2, 3, 4, 5, 6]), 'Straight', 1500], [dc([2, 2, 3, 3, 6, 6]), 'Three pairs', 1500], [dc([2, 2, 2, 5, 5, 5]), 'Two triplets', 2500]];
  sheet('How to play', '', `<ol class="steps"><li>Roll six dice, then tap the ones you want to keep. At least one has to score.</li><li>Roll the rest to build up points, or bank what you have.</li><li>If a roll has nothing that scores, that’s a farkle. You lose the points from that turn.</li><li>If all six dice score, you have hot dice and roll all six again.</li><li>${R.open ? `You need ${fmt(R.open)} in one turn to get on the board. ` : ''}The first to ${fmt(R.target)} sets the mark, and everyone else gets one last turn to beat it.</li>${R.pen ? '<li>Three farkles in a row costs you 1,000 points.</li>' : ''}</ol><h2 style="margin:10px 0 0">What scores</h2><table class="card">${rows.map(([d, n, p]) => `<tr><td>${d}<span>${n}</span></td><td>${typeof p === 'number' ? fmt(p) : p}</td></tr>`).join('')}</table><p class="fine">${R.big === 'flat' ? '' : 'Bigger sets multiply the three-of-a-kind score. '}Sets only count when rolled together in one throw.</p><h2 style="margin:10px 0 0">Farkle risk by number of dice</h2><div class="facts">${[1, 2, 3, 4, 5, 6].map(n => `<div><b>${Math.round(farkleRisk(n) * 100)}%</b><span>rolling ${n}</span></div>`).join('')}</div>`, { full: true, keep: true });
}
const TOGS = [['sound', 'Sound', ''], ['buzz', 'Vibration', 'Android phones only'], ['shake', 'Shake to roll', 'Shake your phone to throw the dice. Only changes your phone.'], ['odds', 'Show farkle risk', 'The chance shown on the Roll button'], ['hints', 'Dim dice that don’t score', ''], ['three', '3D dice', 'Turn this off if your phone is slow. The page reloads.']];
function openMenu() {
  const inG = !!V, hostSeat = V && V.seats.find(s => s.pid === V.host);
  const d = sheet('Menu', '', `${inG ? `<div class="tally"><span>Room <b>${esc(code)}</b></span><span>Running on <b>${iHost() ? 'your phone' : esc(hostSeat ? hostSeat.name : '') + '’s phone'}</b></span></div><button class="btn bone small" data-do="share">Send the invite link</button>` : ''}<div>${TOGS.map(([k, n, s]) => `<button class="tog" role="switch" aria-checked="${set[k]}" data-set="${k}"><span>${n}${s ? `<small>${s}</small>` : ''}</span><i></i></button>`).join('')}</div>${inG && iHost() && V.phase === 'play' ? '<button class="btn plain small" data-do="stop">End this game for everyone</button>' : ''}${inG ? '<button class="btn danger small" data-do="leave">Leave the table</button>' : ''}`);
  d.addEventListener('click', e => {
    const t = e.target.closest('[data-set]'), b = e.target.closest('[data-do]');
    if (t && t.dataset.set === 'shake') { sfx.tap(); return setShake(!set.shake).then(render); }
    if (t) { const k = t.dataset.set; set[k] = !set[k]; t.setAttribute('aria-checked', set[k]); LS('set', set); sfx.tap(); if (k === 'three') { if (host) LS('host', { at: Date.now(), S: host.S }); return location.reload(); } place(); render(); }
    if (!b) return; const k = b.dataset.do;
    if (k === 'share') return share();
    if ((k === 'stop' || k === 'leave') && !b.dataset.sure) { b.dataset.sure = 1; b.className = 'btn danger small'; b.textContent = k === 'stop' ? 'Tap again to end it. Nothing is saved.' : 'Tap again to leave'; return; }
    d.remove(); if (k === 'stop') act({ t: 'lobby' }); if (k === 'leave') leave();
  });
}
async function share() { const u = inviteURL(), text = `Come play The Effin Dice Game! Room ${code}`; try { if (navigator.share) return void await navigator.share({ title: 'The Effin Dice Game', text, url: u }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(u); toast('Invite link copied'); } catch (e) { sheet('Invite link', '', `<p style="user-select:text;-webkit-user-select:text;overflow-wrap:anywhere">${esc(u)}</p>`); } }
function openSeat(i) {
  const s = V.seats[i]; if (!s) return; const st = s.st, p = readBook(book.games).people.find(x => sameName(x.name, s.name));
  const d = sheet(esc(s.name), '', `<div class="facts"><div><b>${fmt(s.score)}</b><span>this game</span></div><div><b>${fmt(st.best)}</b><span>best turn</span></div><div><b>${st.fark}</b><span>${st.fark === 1 ? 'farkle' : 'farkles'}</span></div><div><b>${fmt(st.lost)}</b><span>farkled away</span></div><div><b>${st.hot}</b><span>hot dice</span></div><div><b>${st.rolls}</b><span>rolls</span></div></div>${p ? '<button class="btn plain small" data-do="full">All-time record</button>' : ''}${iHost() && s.pid !== me && !s.bot && !s.gone && V.phase === 'play' ? '<button class="btn plain small" data-do="kick">Let the computer play for them</button>' : ''}`);
  d.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b) return; d.remove(); if (b.dataset.do === 'full') openPerson(s.name); else act({ t: 'kick', pid: s.pid }); });
}
function saveBackup() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ farkle: 1, ...book })], { type: 'application/json' })); a.download = `effin-dice-records-${new Date().toLocaleDateString('en-CA')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function loadBackup() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const o = JSON.parse(await i.files[0].text()), n = book.games.length; if (!Array.isArray(o.games)) throw 0; keepGames(o.games); toast(`${plural(book.games.length - n, 'game')} added`); } catch (e) { toast('That isn’t a backup file from this game'); } }; i.click(); }

/* ---------- Buttons ---------- */
const tap = (id, fn) => { $(id).onclick = e => { sfx.tap(); fn(e); }; };
const needName = () => { const n = $('name').value.trim(); if (!n) { $('name').focus(); toast('Type your name first'); return false; } LS('name', cleanName(n)); return true; };
[['lbBack', 'back'], ['lbMenu', 'menu'], ['gMenu', 'menu'], ['gCard', 'card'], ['gBook', 'book'], ['chClose', 'close'], ['bStick', 'smile']].forEach(([id, k]) => { $(id).innerHTML = ICON[k]; });
$('bChat').firstElementChild.innerHTML = ICON.chat; $('chatForm').querySelector('button').innerHTML = ICON.send;
$('quick').innerHTML = QUICK.map(q => `<button class="chip">${q}</button>`).join('') ; $('quick').onclick = e => { if (e.target.closest('button')) say(e.target.textContent); };
const drawStickers = () => EMOTES.map((n, i) => `<button data-e="${i}">${emoteSVG(i, (V && V.seats[mySeat()] || {}).skin || skinOf(LS('skin')))}${n}</button>`).join('');
cheers.k = 0;
function cheers() { const k = (V && V.seats[mySeat()] || {}).skin; if (cheers.k !== k) { cheers.k = k; $('cheer').innerHTML = drawStickers(); } }
$('cheer').onclick = e => { const b = e.target.closest('[data-e]'); if (b) say('', +b.dataset.e); };
tap('bStick', () => { const d = sheet('Send a reaction', '', `<div class="stickers">${drawStickers()}</div>`); d.addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b) { d.remove(); say('', +b.dataset.e); } }); });
tap('bHost', () => needName() && startHosting()); tap('bJoinLink', () => needName() && joinRoom(linkCode()));
$('joinForm').onsubmit = e => { e.preventDefault(); const c = $('codeIn').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 5) return toast('Room codes are five letters'); if (needName()) joinRoom(c); };
tap('rejoin', () => { const o = LS('in'); if (o) resume(o); });
tap('bBook', () => openBook()); tap('gBook', () => openBook()); tap('bHelp', openCard); tap('gCard', openCard); tap('lbMenu', openMenu); tap('gMenu', openMenu); tap('lbBack', openMenu); tap('bShare', share);
tap('lbShake', () => setShake(!set.shake)); tap('bBot', () => act({ t: 'bot' })); tap('bStart', () => act(iHost() ? { t: 'start' } : { t: 'hi', name: myName(), skin: LS('skin') }));
$('seatList').onclick = e => { const b = e.target.closest('[data-kick]'); if (b) act({ t: 'kick', pid: b.dataset.kick }); };
$('skins').onclick = e => { const b = e.target.closest('[data-skin]'); if (b) { sfx.tap(); LS('skin', b.dataset.skin); act({ t: 'skin', skin: b.dataset.skin }); } };
$('rules').onclick = e => { const b = e.target.closest('[data-opt]'); if (b) { sfx.tap(); act({ t: 'opt', k: b.dataset.opt, v: JSON.parse(b.dataset.v) }); } };
$('bRoll').onclick = () => doRoll(); $('bBank').onclick = () => { if (V && V.t && V.t.stage === 'ready') doRoll(true); else doBank(); };
$('bAll').onclick = () => { if (myTurn() && V.t.stage === 'pick') choose(bestPick(V.t.d, freeDice(V.t), V.opts).sel); };
$('bNudge').onclick = e => { const s = V.seats[V.t.s]; net.send({ k: 'nudge', to: s.pid, n: V.seats[mySeat()].name }); toast(`Nudged ${s.name}`); const b = e.currentTarget; b.disabled = true; setTimeout(() => { b.disabled = false; }, 6000); };
$('bBack').onclick = () => act({ t: 'hi', name: myName() });
$('players').onclick = e => { const b = e.target.closest('[data-p]'); if (b) openSeat(+b.dataset.p); };
tap('bChat', () => openChat(true)); tap('chClose', () => openChat(false));
$('chatForm').onsubmit = e => { e.preventDefault(); const i = $('chatIn'), x = i.value.trim(); if (x) say(x); i.value = ''; };
let typT = 0; $('chatIn').oninput = () => { if (net && Date.now() - typT > 2200) { typT = Date.now(); const s = V && V.seats[mySeat()]; net.send({ k: 'typ', f: me, n: s ? s.name : myName() }); } };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tab],[data-who],[data-game],.ofoot [data-do],#bookBody [data-do]'); if (!b) return; sfx.tap(); const d = b.dataset;
  if (d.tab) { tab = d.tab; drawBook(); b.closest('.sheet').querySelector('.body').scrollTop = 0; } else if (d.who) openPerson(d.who); else if (d.game) openGame(d.game);
  else if (d.do === 'again') act({ t: 'start' }); else if (d.do === 'rules') act({ t: 'lobby' }); else if (d.do === 'book') openBook(); else if (d.do === 'chat') openChat(true); else if (d.do === 'save') saveBackup(); else if (d.do === 'load') loadBackup();
});
/* ---------- Shake to roll ----------
   Each phone has its own switch. The dice rattle while you shake and are
   thrown when you stop. */
const SH = { on: false, live: false, beats: [], still: 0, last: 0, t0: 0, told: 0, timer: 0 };
const shakeWord = 'Shaking… stop to throw';
/* The dice a shake would throw right now, or null if it isn't the moment for it. */
function shakeDice() {
  if (!set.shake || !myTurn() || rolling || sent || document.querySelector('#modals .back') || $('chat').classList.contains('open')) return null;
  const t = V.t; if (t.stage === 'ready') return [0, 1, 2, 3, 4, 5]; if (t.stage !== 'pick') return null;
  if (!sel.length) return [];
  const rest = freeDice(t).filter(i => !sel.includes(i)); return rest.length ? rest : [0, 1, 2, 3, 4, 5];
}
function onMotion(e) {
  const a = e.acceleration, g = e.accelerationIncludingGravity, len = v => Math.hypot(v.x || 0, v.y || 0, v.z || 0);
  const m = a && a.x != null ? len(a) : g && g.x != null ? Math.abs(len(g) - 9.81) : null;
  if (m == null) return; SH.live = true;
  if (!set.shake) return;
  if (m < 11) { SH.still++; return; }
  const now = Date.now(); SH.still = 0; if (SH.on) SH.last = now;
  if (SH.beats.length && now - SH.beats[SH.beats.length - 1] < 75) return;
  SH.beats = SH.beats.filter(t => now - t < 850); SH.beats.push(now);
  if (SH.on) { clack(Math.min(.9, m / 32)); return buzz(8); }
  if (SH.beats.length < 3) return; // one bump or a dropped phone isn't a shake
  if (document.body.dataset.view === 'lobby' && now - SH.told > 2500) { SH.told = now; clack(.8); buzz(30); return toast('Shake works. It rolls the dice on your turn.'); }
  const dice = shakeDice(); if (!dice) return;
  if (!dice.length) { if (now - SH.told > 2500) { SH.told = now; toast('Tap the dice you want to keep, then shake'); } return; }
  Object.assign(SH, { on: true, last: now, t0: now }); table.shake(dice); $('stat').textContent = shakeWord;
  SH.timer = setInterval(() => { // thrown when the phone settles, or after a long shake
    const n = Date.now(), ok = shakeDice(), stop = (SH.still >= 10 && n - SH.last > 240) || n - SH.last > 900 || n - SH.t0 > 3500;
    if (ok && ok.length && !stop) return;
    clearInterval(SH.timer); SH.on = false; SH.beats = [];
    if (ok && ok.length) doRoll(); else if (!rolling) { table.shaking = null; place(); render(); }
  }, 60);
}
addEventListener('devicemotion', onMotion);
/* iPhones only share motion after the player says yes, and ask again on each visit. */
const askMotion = async () => { const D = window.DeviceMotionEvent; if (!D) return false; if (!D.requestPermission) return true; try { return await D.requestPermission() === 'granted'; } catch (e) { return false; } };
async function setShake(on) {
  const ok = !on || await askMotion(); set.shake = on && ok; LS('set', set); $('lbShake').setAttribute('aria-checked', set.shake); document.querySelectorAll('[data-set=shake]').forEach(b => b.setAttribute('aria-checked', set.shake));
  if (on && !ok) return toast('This phone didn’t allow motion, so shaking won’t work here', 3600);
  if (on) { toast('Shake to roll is on'); setTimeout(() => { if (set.shake && !SH.live && !document.hidden) { setShake(false); toast('No motion sensor found, so shake to roll is off', 3600); } }, 2200); }
}
if (set.shake && window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) addEventListener('click', askMotion, { once: true });

/* ---------- Staying connected ---------- */
let lock; async function awake() { try { if (document.body.dataset.view !== 'home' && !document.hidden) { lock = lock && !lock.released ? lock : await navigator.wakeLock.request('screen'); } else if (lock) { lock.release(); lock = null; } } catch (e) {} }
const wake = () => { if (document.hidden) return; awake(); lastLoop = Date.now(); quiet = 0; if (net) { net.wake(); if (host) host.onChange(); else act({ t: 'hi', name: myName(), skin: LS('skin'), watch: watching, keep: true }); } document.title = 'The Effin Dice Game'; };
document.addEventListener('visibilitychange', wake); addEventListener('online', wake); addEventListener('pageshow', e => e.persisted && wake());
addEventListener('hashchange', () => { const c = linkCode(); if (c && c !== code) { if (net) reset(); view(); } });
if (window.visualViewport && /iP(hone|ad|od)/.test(navigator.userAgent)) visualViewport.addEventListener('resize', () => { $('chat').style.bottom = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + 'px'; });
function resume(o) { const h = LS('host'); if (o.host && h && h.S && h.S.code === o.code && h.S.host === me && Date.now() - h.at < 6 * 36e5) startHosting(h.S); else joinRoom(o.code); }

(async () => {
  $('name').value = LS('name') || '';
  await identity(); view(); await makeTable();
  const o = SS('in'), link = linkCode();
  if (o && (!link || link === o.code)) { chat = SS('chat-' + o.code) || []; code = o.code; resume(o); }
  view(); fit(); setInterval(cheers, 500);
  if (window.FARKLE_DEBUG) window.dbg = { get V() { return V; }, get G() { return G; }, get host() { return host; }, book, get sel() { return sel; }, get table() { return table; }, get net() { return net; }, get rolling() { return rolling; }, get busy() { return busy; } };
})();
