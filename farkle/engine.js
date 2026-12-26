/* ============================================================
   THE EFFIN DICE GAME, rules engine: scoring, turns, computer players and game stats.
   Runs only on the phone that is hosting. No screen code in here,
   so it can be tested on its own (see test/engine.test.js).
   ============================================================ */
'use strict';
const MAX_SEATS = 5, ROLL_MS = 2000;
const DEFAULTS = { target: 10000, open: 500, ones: 1000, big: 'flat', pen: true, left: false, timer: 0 };
const CHOICES = { target: [3000, 5000, 10000, 20000], open: [0, 300, 500, 1000], ones: [1000, 300], big: ['flat', 'double'], pen: [true, false], left: [false, true], timer: [0, 20, 40, 60] };
const SKIN_IDS = ['bone', 'marigold', 'sky', 'mint', 'lilac', 'onyx', 'blush', 'teal'];
const BOT_NAMES = ['Boxcar', 'Pip', 'Dottie', 'Lucky', 'Tumbler'];
const FACE_WORD = ['', 'ones', 'twos', 'threes', 'fours', 'fives', 'sixes'];
const COUNT_WORD = ['', '', '', 'Three', 'Four', 'Five', 'Six'];

const randInt = n => { // fair whole number from 0 to n-1
  const lim = 256 - (256 % n), b = new Uint8Array(1);
  do crypto.getRandomValues(b); while (b[0] >= lim);
  return b[0] % n;
};
const uid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

/* ---------- Scoring ---------- */
const countFaces = v => { const c = [0, 0, 0, 0, 0, 0, 0]; for (const x of v) c[x]++; return c; };

function setPoints(face, k, R) { // k of a kind, k from 3 to 6
  const three = face === 1 ? R.ones : face * 100;
  if (k === 3) return three;
  return R.big === 'double' ? three * 2 ** (k - 3) : [0, 0, 0, 0, 1000, 2000, 3000][k];
}
function specialOf(c, n) { // patterns that need all six dice
  if (n !== 6) return null;
  if (c.slice(1).every(x => x === 1)) return { k: 'st', name: 'Straight', pts: 1500 };
  if (c.filter(x => x === 3).length === 2) return { k: 't2', name: 'Two triplets', pts: 2500 };
  if (c.every(x => x % 2 === 0) && !c.includes(6)) return { k: 'p3', name: 'Three pairs', pts: 1500 };
  return null;
}
/* Best score that uses every die in v, or null if any die is worth nothing. */
function scoreDice(v, R = DEFAULTS) {
  if (!v.length) return null;
  const c = countFaces(v), parts = [];
  let pts = 0, ok = true;
  for (let f = 1; f <= 6; f++) {
    const k = c[f], single = f === 1 ? 100 : f === 5 ? 50 : 0;
    if (!k) continue;
    let best = single ? single * k : -1, set = 0;
    for (let j = 3; j <= k; j++) {
      if (k > j && !single) continue;
      const p = setPoints(f, j, R) + single * (k - j);
      if (p > best) { best = p; set = j; }
    }
    if (best < 0) { ok = false; break; }
    pts += best;
    if (set) parts.push({ name: `${COUNT_WORD[set]} ${FACE_WORD[f]}`, pts: setPoints(f, set, R), n: set });
    const rest = k - set;
    if (rest) parts.push({ name: rest === 1 ? (f === 1 ? 'One' : 'Five') : `${rest} ${FACE_WORD[f]}`, pts: single * rest, n: rest });
  }
  const sp = specialOf(c, v.length);
  if (sp && (!ok || sp.pts > pts)) return { pts: sp.pts, parts: [{ name: sp.name, pts: sp.pts, n: 6 }] };
  return ok ? { pts, parts } : null;
}
const canScore = v => { const c = countFaces(v); return !!(c[1] || c[5] || c.some(x => x >= 3) || specialOf(c, v.length)); };

/* The dice worth the most points; with a tie, the fewest dice. idx are positions in d. */
function bestPick(d, idx, R = DEFAULTS) {
  let top = { pts: 0, sel: [] };
  for (let m = 1; m < 1 << idx.length; m++) {
    const sel = idx.filter((_, i) => m >> i & 1), s = scoreDice(sel.map(i => d[i]), R);
    if (s && (s.pts > top.pts || (s.pts === top.pts && sel.length < top.sel.length))) top = { pts: s.pts, sel, parts: s.parts };
  }
  return top;
}
/* What happens when a player taps die i: the selection always stays legal. */
function tapDie(d, free, sel, i, R = DEFAULTS) {
  const val = s => s.map(x => d[x]), ok = s => !s.length || !!scoreDice(val(s), R);
  if (sel.includes(i)) {
    const less = sel.filter(x => x !== i);
    if (ok(less)) return less;
    const noFace = sel.filter(x => d[x] !== d[i]);
    return ok(noFace) ? noFace : [];
  }
  const more = [...sel, i];
  if (ok(more)) return more;
  const same = [...new Set([...sel, ...free.filter(x => d[x] === d[i])])];
  if (ok(same)) return same;
  if (free.length === 6 && ok(free)) return [...free];
  return null; // this die can't score
}
/* Chance that rolling n dice scores nothing. */
const riskMemo = [];
function farkleRisk(n) {
  if (riskMemo[n] == null) {
    let bad = 0; const tot = 6 ** n, v = [];
    for (let i = 0; i < tot; i++) { let x = i; for (let j = 0; j < n; j++) { v[j] = x % 6 + 1; x = x / 6 | 0; } if (!canScore(v)) bad++; }
    riskMemo[n] = bad / tot;
  }
  return riskMemo[n];
}
/* The unusual thing about a fresh throw, if there is one. */
function rareRoll(v) {
  const c = countFaces(v), k = Math.max(...c), f = c.indexOf(k);
  if (k === 6) return { k: 's6', f };
  if (k === 5) return { k: 's5', f };
  const sp = specialOf(c, v.length);
  if (sp) return { k: sp.k, f: 0 };
  return k === 4 ? { k: 's4', f } : null;
}

/* ---------- Computer player ---------- */
const GAIN = [0, 90, 150, 230, 330, 440, 560];
function botMove(S) {
  const t = S.t, me = S.seats[t.s], R = S.opts;
  if (t.stage === 'ready') return { t: 'roll', left: !!(t.left && t.left.pts * (1 - farkleRisk(t.left.n)) > 420) };
  const free = freeDice(t), take = bestPick(t.d, free, R), bank = t.pts + take.pts;
  const top = Math.max(...S.seats.filter((_, i) => i !== t.s).map(s => s.score));
  const need = S.final ? Math.max(1, top - me.score + 1) : me.open ? 0 : R.open;
  let best = { ev: need && bank < need ? -1 : bank, a: { t: 'bank' } };
  for (let m = 1; m < 1 << free.length; m++) {
    const sel = free.filter((_, i) => m >> i & 1), s = scoreDice(sel.map(i => t.d[i]), R);
    if (!s) continue;
    const n = free.length - sel.length || 6, ev = (1 - farkleRisk(n)) * (t.pts + s.pts + GAIN[n]);
    if (ev > best.ev) best = { ev, a: { t: 'roll', sel } };
  }
  return best.a;
}
const freeDice = t => [0, 1, 2, 3, 4, 5].filter(i => !t.k[i]);

/* ---------- The game itself ---------- */
const freshStats = () => ({ turns: 0, rolls: 0, fark: 0, run: 0, runMax: 0, lost: 0, lostMax: 0, best: 0, hot: 0, hotMax: 0, thrMax: 0, s6: 0, s5: 0, s4: 0, st: 0, p3: 0, t2: 0, x0: 0, pen: 0, down: 0 });
const cleanName = n => String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Player';
const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

class Host {
  constructor(code, pid, saved, now = Date.now) {
    this.now = now;
    this.S = saved || { v: 1, ep: 1, host: pid, code, phase: 'lobby', gid: '', opts: { ...DEFAULTS }, seats: [], watch: {}, first: -1, t: null, round: 0, n: 0, q: 0, roll: 0, final: null, hist: [], rare: [], ev: [], evn: 0, due: null, ends: 0, began: 0, rec: null, games: 0 };
    this.seen = {}; this.onChange = () => {};
    for (const s of this.S.seats) if (s.pid) this.seen[s.pid] = now();
  }
  /* Another phone picks up a game after the old host vanished. Times are in the new phone's clock. */
  static adopt(view, pid) {
    const S = JSON.parse(JSON.stringify(view)), now = Date.now();
    S.ep++; S.v++; S.host = pid;
    S.due = S.due ? { at: now + 1500, what: S.due.what } : null;
    S.ends = S.opts.timer && S.phase === 'play' ? now + S.opts.timer * 1000 : 0;
    S.began = now - (S.began || 0);
    return S;
  }
  /* Copy for the other phones. Clocks differ, so times are sent as time left. */
  view() {
    const S = this.S, now = this.now(), v = JSON.parse(JSON.stringify(S));
    v.due = S.due ? { at: Math.max(0, S.due.at - now), what: S.due.what } : null;
    v.ends = S.ends ? Math.max(0, S.ends - now) : 0;
    v.began = S.began ? now - S.began : 0;
    v.seats.forEach(s => { s.on = s.bot || this.online(s.pid); s.auto = !s.bot && this.isAuto(s); });
    return v;
  }
  online(pid) { return pid === this.S.host || this.now() - (this.seen[pid] || 0) < 16000; }
  isAuto(s) { return s.bot || s.gone || (s.pid !== this.S.host && this.now() - (this.seen[s.pid] || 0) > 25000); }
  seatOf(pid) { return this.S.seats.findIndex(s => s.pid === pid && !s.bot); }
  ev(k, x) { this.S.ev.push({ n: ++this.S.evn, k, ...x }); if (this.S.ev.length > 14) this.S.ev.shift(); }
  changed() { this.S.v++; this.onChange(); }
  freeSkin(want) { const used = this.S.seats.map(s => s.skin); return SKIN_IDS.includes(want) && !used.includes(want) ? want : SKIN_IDS.find(k => !used.includes(k)); }
  freeName(n) { const S = this.S; let x = n, i = 2; while (S.seats.some(s => sameName(s.name, x))) x = n.slice(0, 10) + ' ' + i++; return x; }

  act(pid, a) {
    const S = this.S;
    if (!a || typeof a !== 'object' || typeof pid !== 'string') return;
    const was = this.online(pid); this.seen[pid] = this.now();
    const i = this.seatOf(pid), seat = S.seats[i], isHost = pid === S.host;
    if (seat && !was) this.changed();
    switch (a.t) {
      case 'ping': return;
      case 'hi': return this.join(pid, a);
      case 'leave': return this.leave(pid);
      case 'skin':
        if (seat && S.phase !== 'play' && SKIN_IDS.includes(a.skin) && !S.seats.some(s => s.skin === a.skin)) { seat.skin = a.skin; this.changed(); }
        return;
      case 'opt':
        if (isHost && S.phase !== 'play' && CHOICES[a.k] && CHOICES[a.k].includes(a.v)) { S.opts[a.k] = a.v; this.changed(); }
        return;
      case 'bot':
        if (isHost && S.phase === 'lobby' && S.seats.length < MAX_SEATS) {
          const name = BOT_NAMES.find(n => !S.seats.some(s => sameName(s.name, n))) || 'Computer';
          S.seats.push(this.mkSeat('bot-' + uid(6), name, null, true)); this.changed();
        }
        return;
      case 'kick': {
        const j = S.seats.findIndex(s => s.pid === a.pid);
        if (!isHost || j < 0 || a.pid === S.host) return;
        if (S.phase === 'lobby') { S.out = { ...S.out, [a.pid]: 1 }; S.seats.splice(j, 1); } else S.seats[j].gone = true;
        return this.changed();
      }
      case 'start':
        if (!isHost || S.phase === 'play') return;
        this.fill();
        if (S.seats.length >= 2) this.begin(); else { S.phase = 'lobby'; S.t = S.final = null; this.changed(); }
        return;
      case 'lobby': if (isHost && S.phase !== 'lobby') { S.phase = 'lobby'; S.t = S.final = S.due = null; S.ends = 0; this.fill(); this.changed(); } return;
      case 'roll': case 'bank':
        if (S.phase === 'play' && i === S.t.s && a.q === S.q) { seat.gone = false; this.play(a); }
        return;
    }
  }
  mkSeat(pid, name, skin, bot) { return { pid, name, skin: this.freeSkin(skin), bot: !!bot, gone: false, score: 0, open: false, fk: 0, wins: 0, st: freshStats() }; }
  join(pid, a) {
    const S = this.S, name = cleanName(a.name), mine = S.seats[this.seatOf(pid)];
    if (mine) {
      const back = mine.gone && !a.keep; if (back) mine.gone = false; // keep: just a refresh, not a decision to come back
      const rename = S.phase === 'lobby' && !sameName(mine.name, name) && !a.keep;
      if (rename) { mine.name = ''; mine.name = this.freeName(name); }
      if (back) this.ev('back', { s: this.seatOf(pid) });
      return this.changed();
    }
    if (S.out && S.out[pid]) { if (a.keep) return this.changed(); delete S.out[pid]; } // removed by the host: only back in if they ask
    if (a.watch) { S.watch[pid] = { name }; return this.changed(); }
    // Same name, and that phone is gone: this is the same person on another phone.
    const old = S.seats.findIndex(s => !s.bot && sameName(s.name, name) && s.pid !== S.host && (s.gone || !this.online(s.pid)));
    if (old >= 0) { S.seats[old].pid = pid; S.seats[old].gone = false; delete S.watch[pid]; this.ev('back', { s: old }); return this.changed(); }
    if (S.phase === 'lobby' && S.seats.length < MAX_SEATS) { S.seats.push(this.mkSeat(pid, this.freeName(name), a.skin)); delete S.watch[pid]; }
    else S.watch[pid] = { name, skin: a.skin, wait: true };
    this.changed();
  }
  /* Between games: empty the seats of people who left, and seat anyone waiting. */
  fill() {
    const S = this.S;
    for (const s of S.seats) if (s.gone && this.online(s.pid)) s.gone = false; // the computer was filling in, but they're still here
    S.seats = S.seats.filter(s => s.bot || !s.gone);
    for (const [pid, w] of Object.entries(S.watch)) if (w.wait && S.seats.length < MAX_SEATS && this.online(pid)) { S.seats.push(this.mkSeat(pid, this.freeName(w.name), w.skin)); delete S.watch[pid]; }
  }
  leave(pid) {
    const S = this.S, i = this.seatOf(pid);
    delete S.watch[pid]; this.seen[pid] = 0;
    if (i >= 0) { if (S.phase === 'lobby') S.seats.splice(i, 1); else { S.seats[i].gone = true; this.ev('left', { s: i }); } }
    this.changed();
  }

  begin() {
    const S = this.S, N = S.seats.length;
    S.first = S.first < 0 || S.games === 0 ? randInt(N) : (S.first + 1) % N;
    Object.assign(S, { phase: 'play', gid: uid(10), round: 1, n: 0, final: null, hist: [], rare: [], rec: null, due: null, began: this.now(), prev: null });
    S.seats.forEach(s => { s.score = 0; s.open = !S.opts.open; s.fk = 0; s.st = freshStats(); });
    this.ev('start', { s: S.first });
    this.turn(S.first);
    this.changed();
  }
  turn(s) {
    const S = this.S, p = S.prev;
    S.q++; S.due = null;
    S.t = { s, d: [0, 0, 0, 0, 0, 0], k: [0, 0, 0, 0, 0, 0], pts: 0, stage: 'ready', thr: 0, hot: 0, got: [], left: null };
    if (S.opts.left && p && p.n) { S.t.left = { n: p.n, pts: p.pts, s: p.s }; S.t.d = p.d; S.t.k = p.k; }
    S.seats[s].st.turns++;
    this.clock(0);
  }
  clock(extra) { const S = this.S; S.ends = S.opts.timer ? this.now() + S.opts.timer * 1000 + extra : 0; }

  play(a) {
    const S = this.S, t = S.t, seat = S.seats[t.s], st = seat.st, R = S.opts;
    if (t.stage !== 'ready' && t.stage !== 'pick') return;
    if (a.t === 'bank') {
      if (t.stage !== 'pick') return;
      const pick = bestPick(t.d, freeDice(t), R), total = t.pts + pick.pts;
      if (!seat.open && total < R.open) return;
      const wasTop = Math.max(...S.seats.map(s => s.score)), led = S.seats.filter(s => s.score === wasTop).length === 1 && seat.score === wasTop;
      pick.sel.forEach(i => t.k[i] = t.thr); t.got.push(...pick.parts);
      const opened = !seat.open;
      t.pts = total; t.stage = 'done'; seat.score += total; seat.open = true; seat.fk = 0; st.run = 0;
      st.best = Math.max(st.best, total);
      const n = freeDice(t).length;
      S.prev = { n: n || 6, pts: total, s: t.s, d: n ? t.d.slice() : [0, 0, 0, 0, 0, 0], k: n ? t.k.map(x => x ? 1 : 0) : [0, 0, 0, 0, 0, 0] };
      this.ev('bank', { s: t.s, pts: total, tot: seat.score, opened });
      if (total >= 3000) S.rare.push({ p: t.s, k: 'big', r: S.round, x: total });
      if (seat.score > wasTop && !led && wasTop > 0) this.ev('lead', { s: t.s });
      if (!S.final && seat.score >= R.target) {
        const N = S.seats.length;
        S.final = { by: t.s, left: Array.from({ length: N - 1 }, (_, i) => (t.s + 1 + i) % N), tie: false };
        this.ev('final', { s: t.s, tot: seat.score });
      }
      S.q++; S.ends = 0; S.due = { at: this.now() + 1900, what: 'next' };
      return this.changed();
    }
    if (t.stage === 'ready') {
      if (a.left && t.left) { t.pts = t.left.pts; t.took = t.left; } else { t.k = [0, 0, 0, 0, 0, 0]; }
      t.left = null;
    } else {
      const free = freeDice(t), sel = Array.isArray(a.sel) ? [...new Set(a.sel)].filter(i => free.includes(i)) : [];
      const s = scoreDice(sel.map(i => t.d[i]), R);
      if (!s) return;
      t.pts += s.pts; t.got.push(...s.parts);
      sel.forEach(i => t.k[i] = t.thr);
      if (!freeDice(t).length) {
        t.k = [0, 0, 0, 0, 0, 0]; t.hot++; t.got.push({ hot: 1 }); st.hot++; st.hotMax = Math.max(st.hotMax, t.hot);
        this.ev('hot', { s: t.s, n: t.hot });
        if (t.hot === 3) S.rare.push({ p: t.s, k: 'hot3', r: S.round });
      }
    }
    this.throwDice();
    this.changed();
  }
  throwDice() {
    const S = this.S, t = S.t, seat = S.seats[t.s], st = seat.st, free = freeDice(t);
    const v = this.nextRoll ? this.nextRoll(free.length) : free.map(() => randInt(6) + 1);
    free.forEach((i, j) => t.d[i] = v[j]);
    t.thr++; S.roll++; S.q++; st.rolls++; st.thrMax = Math.max(st.thrMax, t.thr);
    const rare = rareRoll(v);
    if (rare) {
      st[rare.k]++;
      if (rare.k !== 's4') S.rare.push({ p: t.s, k: rare.k, r: S.round, f: rare.f });
      this.ev('rare', { s: t.s, k2: rare.k, f: rare.f });
    }
    if (canScore(v)) { t.stage = 'pick'; this.clock(ROLL_MS); return; }
    // Farkle
    const lost = t.pts, tie = S.final && S.final.tie;
    t.stage = 'bust'; seat.fk++; st.fark++; st.run++; st.runMax = Math.max(st.runMax, st.run); st.lost += lost; st.lostMax = Math.max(st.lostMax, lost);
    if (v.length === 6) { st.x0++; S.rare.push({ p: t.s, k: 'x0', r: S.round }); }
    let pen = 0;
    if (S.opts.pen && seat.fk >= 3 && !tie) { pen = Math.min(1000, seat.score); seat.score -= pen; seat.fk = 0; st.pen++; S.rare.push({ p: t.s, k: 'pen', r: S.round }); }
    if (S.rare.length > 40) S.rare.splice(40);
    this.ev('farkle', { s: t.s, lost, pen, six: v.length === 6, run: st.run });
    S.prev = null; S.ends = 0;
    S.due = { at: this.now() + ROLL_MS + 2300, what: 'next' };
  }
  next() {
    const S = this.S, N = S.seats.length;
    S.due = null; S.n++;
    if (S.n % N === 0 || (S.final && !S.final.left.length)) {
      const sc = S.seats.map(s => s.score), top = Math.max(...sc);
      S.hist.push(sc); S.seats.forEach((s, i) => s.st.down = Math.max(s.st.down, top - sc[i]));
    }
    if (S.final) {
      if (!S.final.left.length) {
        const top = Math.max(...S.seats.map(s => s.score)), tied = S.seats.map((s, i) => i).filter(i => S.seats[i].score === top);
        if (tied.length === 1) return this.finish(tied[0]);
        S.final = { by: -1, left: tied, tie: true };
        this.ev('tie', { who: tied });
      }
      if (S.n % N === 0) S.round++;
      return this.turn(S.final.left.shift());
    }
    if (S.n % N === 0) S.round++;
    this.turn((S.t.s + 1) % N);
  }
  finish(w) {
    const S = this.S;
    S.phase = 'over'; S.due = null; S.ends = 0; S.games++; S.seats[w].wins++;
    const keep = ['turns', 'rolls', 'fark', 'runMax', 'lost', 'lostMax', 'best', 'hot', 'hotMax', 'thrMax', 's6', 's5', 's4', 'st', 'p3', 't2', 'x0', 'pen', 'down'];
    S.rec = { id: S.gid, t: this.now(), r: S.hist.length, g: S.opts.target, m: Math.max(1, Math.round((this.now() - S.began) / 60000)), w,
      p: S.seats.map(s => { const o = { n: s.name, s: s.score, k: s.skin }; if (s.bot) o.b = 1; for (const k of keep) if (s.st[k]) o[k] = s.st[k]; return o; }),
      h: S.hist, e: S.rare };
    this.ev('over', { s: w });
  }
  /* Called a few times a second. */
  tick() {
    const S = this.S, now = this.now();
    const on = S.seats.map(s => (this.online(s.pid) ? 1 : 0) + (this.isAuto(s) ? 2 : 0)).join();
    if (on !== this.lastOn) { const first = this.lastOn == null; this.lastOn = on; if (!first) this.changed(); }
    for (const pid in S.watch) if (!this.online(pid)) { delete S.watch[pid]; this.changed(); }
    if (S.phase !== 'play') return;
    if (S.due) {
      if (now < S.due.at) return;
      const what = S.due.what; S.due = null;
      if (what === 'next') { this.next(); this.changed(); }
      else if (this.isAuto(S.seats[S.t.s])) this.play(botMove(S)); // they may have come back in the meantime
      return;
    }
    if (this.isAuto(S.seats[S.t.s])) { S.due = { at: now + (S.t.stage === 'ready' ? 1300 : ROLL_MS + 1100), what: 'auto' }; return; }
    if (S.ends && now > S.ends) { this.ev('timeout', { s: S.t.s }); this.play(botMove(S)); }
  }
}

/* ---------- Awards for one finished game ---------- */
function gameAwards(rec) {
  const P = rec.p, out = [], top = (k, min) => { const v = Math.max(...P.map(p => p[k] || 0)); return v >= min ? { v, i: P.findIndex(p => (p[k] || 0) === v) } : null; };
  const add = (name, r, text) => { if (r) out.push({ name, i: r.i, text: text(r.v) }); };
  const n = x => x.toLocaleString('en-US');
  const w = P[rec.w];
  if ((w.down || 0) >= rec.g * .25) out.push({ name: 'Comeback', i: rec.w, text: `Won after trailing by ${n(w.down)}` });
  add('Biggest turn', top('best', 1), v => `${n(v)} in one turn`);
  add('Heartbreaker', top('lostMax', 500), v => `Lost ${n(v)} on one roll`);
  add('On fire', top('hot', 1), v => `Hot dice ${v === 1 ? 'once' : v + ' times'}`);
  add('Farkle magnet', top('fark', 3), v => `${v} farkles`);
  add('Coldest streak', top('runMax', 3), v => `${v} farkles in a row`);
  add('Nerves of steel', top('thrMax', 5), v => `${v} rolls in one turn`);
  return out;
}

/* ---------- Record book: works from the list of finished games ---------- */
const RARE = {
  s6: ['Six of a kind', '1 in 7,776'], s5: ['Five of a kind', '1 in 259'], t2: ['Two triplets', '1 in 156'], st: ['Straight', '1 in 65'], p3: ['Three pairs', '1 in 21'],
  x0: ['Farkle on all six dice', '1 in 43'], hot3: ['Hot dice three times in a turn', ''], big: ['3,000 or more in one turn', ''], pen: ['Three farkles in a row', '']
};
function readBook(games) {
  const G = games.filter(g => g.p.filter(p => !p.b).length > 1).sort((a, b) => a.t - b.t), who = {}, recs = {};
  const rec = (k, v, name, g, better = (a, b) => a > b) => { if (!recs[k] || better(v, recs[k].v)) recs[k] = { v, name, t: g.t, id: g.id }; };
  const low = (a, b) => a < b;
  for (const g of G) {
    g.p.forEach((p, i) => {
      if (p.b) return;
      const key = p.n.toLowerCase();
      const m = who[key] = who[key] || { name: p.n, skin: p.k, games: 0, wins: 0, sum: 0, hi: null, lo: null, cur: 0, winRun: 0, loseRun: 0, best: 0, rounds: 0, turns: 0, fark: 0, runMax: 0, lost: 0, lostMax: 0, hot: 0, rare: {}, last: 0 };
      const won = i === g.w;
      m.name = p.n; m.skin = p.k; m.games++; m.last = g.t; m.sum += p.s; m.rounds += g.r;
      m.hi = m.hi == null ? p.s : Math.max(m.hi, p.s); m.lo = m.lo == null ? p.s : Math.min(m.lo, p.s);
      if (won) { m.wins++; m.cur = m.cur > 0 ? m.cur + 1 : 1; m.winRun = Math.max(m.winRun, m.cur); } else { m.cur = m.cur < 0 ? m.cur - 1 : -1; m.loseRun = Math.max(m.loseRun, -m.cur); }
      for (const k of ['turns', 'fark', 'lost', 'hot']) m[k] += p[k] || 0;
      for (const k of ['best', 'runMax', 'lostMax']) m[k] = Math.max(m[k], p[k] || 0);
      for (const k of ['s6', 's5', 't2', 'st', 'p3', 'x0', 'pen']) if (p[k]) m.rare[k] = (m.rare[k] || 0) + p[k];
      rec('hiGame', p.s, p.n, g); rec('loGame', p.s, p.n, g, low);
      if (won) rec('loWin', p.s, p.n, g, low);
      if (p.best) rec('turn', p.best, p.n, g);
      if (p.lostMax) rec('bust', p.lostMax, p.n, g);
      if (p.fark) rec('fark', p.fark, p.n, g);
      if (p.runMax > 1) rec('cold', p.runMax, p.n, g);
      if (p.hot) rec('hot', p.hot, p.n, g);
      if (p.thrMax) rec('thr', p.thrMax, p.n, g);
      if (won) rec('winRun', m.cur, p.n, g); else rec('loseRun', -m.cur, p.n, g);
    });
    (g.e || []).forEach(e => { const p = g.p[e.p]; if (p && !p.b && (e.k === 'hot3' || e.k === 'big')) { const m = who[p.n.toLowerCase()]; m.rare[e.k] = (m.rare[e.k] || 0) + 1; } });
    const win = g.p[g.w], next = Math.max(...g.p.filter((_, i) => i !== g.w).map(p => p.s));
    if (!win.b) {
      rec('gap', win.s - next, win.n, g); rec('close', win.s - next, win.n, g, low);
      if (win.down) rec('back', win.down, win.n, g);
      rec('fast', g.r, win.n, g, low);
    }
    rec('long', g.r, win.n, g);
  }
  const people = Object.values(who).sort((a, b) => b.wins - a.wins || b.wins / b.games - a.wins / a.games || b.sum / b.games - a.sum / a.games);
  return { games: G.reverse(), people, recs };
}

if (typeof module !== 'undefined') module.exports = { DEFAULTS, CHOICES, SKIN_IDS, ROLL_MS, RARE, scoreDice, canScore, bestPick, tapDie, farkleRisk, rareRoll, botMove, freeDice, Host, gameAwards, readBook, uid, randInt, cleanName };
