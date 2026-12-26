/* ============================================================
   DICE TABLE: six 3D dice in a felt-lined tray. A quick physics run
   decides how they tumble; the values always come from the game.
   Table2D is the plain version for phones without 3D.
   ============================================================ */
'use strict';
const SKINS = {
  bone: { name: 'Bone', c: '#f5ebdc', hi: '#ffffff', lo: '#c9b79d', pip: '#2a1218', one: '#c01f33', line: '#f5ebdc' },
  marigold: { name: 'Marigold', c: '#f5b32b', hi: '#ffd873', lo: '#b87706', pip: '#3a1c02', line: '#f5b32b' },
  sky: { name: 'Sky', c: '#6dc0f2', hi: '#b5e2ff', lo: '#2f7fb5', pip: '#0a2439', line: '#6dc0f2' },
  mint: { name: 'Mint', c: '#74ddae', hi: '#bdf6da', lo: '#2f9a6c', pip: '#07301f', line: '#74ddae' },
  lilac: { name: 'Lilac', c: '#b497f5', hi: '#dccdff', lo: '#7250c2', pip: '#1d0d47', line: '#b497f5' },
  onyx: { name: 'Onyx', c: '#2c2630', hi: '#6a6172', lo: '#120e15', pip: '#f7f0e4', line: '#a79db0' },
  blush: { name: 'Blush', c: '#f79db1', hi: '#ffd3dc', lo: '#c05a73', pip: '#4a0d20', line: '#f79db1' },
  teal: { name: 'Teal', c: '#11808a', hi: '#4fc3cb', lo: '#07474e', pip: '#f2fffd', line: '#2fb4bd' }
};
const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
/* Flat die picture, used for avatars, the score card and the 2D table. */
function dieSVG(v, skin, cls = '') {
  const s = SKINS[skin] || SKINS.bone;
  return `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true"><rect x="2" y="4" width="44" height="42" rx="10" fill="${s.lo}"/><rect x="2" y="2" width="44" height="41" rx="10" fill="${s.c}"/><path d="M8 7.5q3-3 8-3h16" stroke="${s.hi}" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".9"/>${(PIPS[v] || []).map(p => `<circle cx="${12 + p % 3 * 12}" cy="${10.8 + (p / 3 | 0) * 11.7}" r="${v === 1 ? 5.6 : 4.1}" fill="${v === 1 && s.one || s.pip}"/>`).join('')}</svg>`;
}
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const permute = a => a.length < 2 ? [a] : a.flatMap((x, i) => permute([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));

/* Where resting dice sit. Shared by both tables; units are die widths. */
function restSpots(n) {
  const row = (k, z) => Array.from({ length: k }, (_, i) => [(i - (k - 1) / 2) * 1.62, z]);
  return n <= 3 ? row(n, 0) : [...row(Math.ceil(n / 2), -.8), ...row(Math.floor(n / 2), .8)];
}

class Table3D {
  constructor(canvas) {
    const T = V3;
    this.cv = canvas; this.d = []; this.playing = null; this.shaking = null; this.mood = 1; this.moodTo = 1; this.onHit = () => {};
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.outputColorSpace = T.SRGBColorSpace;
    const sc = this.sc = new T.Scene();
    const pm = new T.PMREMGenerator(r); sc.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; sc.environmentIntensity = .3; pm.dispose();
    this.cam = new T.PerspectiveCamera(26, 1, 1, 80);
    this.hemi = new T.HemisphereLight('#fff3e2', '#7a1826', .62); sc.add(this.hemi);
    const k = this.key = new T.SpotLight('#fff0da', 520, 0, .6, .8, 2); k.position.set(-6.4, 12.5, -5.6); k.castShadow = true;
    k.shadow.mapSize.set(1024, 1024); k.shadow.camera.near = 5; k.shadow.camera.far = 24; k.shadow.bias = -.0006; k.shadow.normalBias = .02; k.shadow.radius = 5;
    sc.add(k, k.target);
    this.felt = this.feltTex(); this.wood = this.woodTex();
    this.geo = this.dieGeo(); this.mats = {};
    const ring = new T.RingGeometry(.73, .86, 48); ring.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const m = new T.Mesh(this.geo, this.skinMat('bone').clone()); m.castShadow = m.receiveShadow = true;
      const g = new T.Mesh(ring, new T.MeshBasicMaterial({ color: '#ffd25e', transparent: true, opacity: 0, depthWrite: false }));
      g.position.y = .02; sc.add(m, g);
      this.d.push({ m, g, p: new T.Vector3(0, .5, 0), q: new T.Quaternion(), s: 1, dim: 0, ring: 0, gp: new T.Vector3(0, .5, 0), gq: new T.Quaternion(), gs: 1, gdim: 0, gring: 0, v: 1, yaw: (Math.random() - .5) * .22 });
    }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.kick(); });
  }
  dieGeo() {
    const g = new V3.RoundedBoxGeometry(1, 1, 1, 6, .15), uv = g.attributes.uv, per = uv.count / 6, VAL = [3, 4, 1, 6, 2, 5];
    for (let f = 0; f < 6; f++) { const v = VAL[f] - 1; for (let i = f * per; i < (f + 1) * per; i++) uv.setXY(i, (v % 3 + .012 + uv.getX(i) * .976) / 3, 1 - ((v / 3 | 0) + .012 + (1 - uv.getY(i)) * .976) / 2); }
    g.clearGroups(); return g;
  }
  skinMat(id) {
    if (this.mats[id]) return this.mats[id];
    const s = SKINS[id] || SKINS.bone, Z = 256, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Z * 3; c.height = Z * 2;
    const b = document.createElement('canvas'), y = b.getContext('2d'); b.width = Z * 3; b.height = Z * 2;
    x.fillStyle = s.c; x.fillRect(0, 0, c.width, c.height); y.fillStyle = '#fff'; y.fillRect(0, 0, c.width, c.height);
    for (let v = 1; v <= 6; v++) {
      const ox = (v - 1) % 3 * Z, oy = ((v - 1) / 3 | 0) * Z;
      for (const p of PIPS[v]) {
        const cx = ox + Z * (.24 + p % 3 * .26), cy = oy + Z * (.24 + (p / 3 | 0) * .26), R = Z * (v === 1 ? .135 : .095), col = v === 1 && s.one || s.pip;
        const lip = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R); lip.addColorStop(.25, s.lo); lip.addColorStop(.85, s.hi);
        x.fillStyle = lip; x.beginPath(); x.arc(cx, cy, R * 1.12, 0, 7); x.fill();
        x.fillStyle = col; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
        const g = x.createRadialGradient(cx + R * .35, cy + R * .4, 0, cx, cy, R); g.addColorStop(0, 'rgba(255,255,255,.26)'); g.addColorStop(.7, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
        y.fillStyle = '#6b6b6b'; y.beginPath(); y.arc(cx, cy, R * 1.05, 0, 7); y.fill();
      }
    }
    const map = new V3.CanvasTexture(c); map.colorSpace = V3.SRGBColorSpace; map.anisotropy = 4;
    const bump = new V3.CanvasTexture(b);
    return this.mats[id] = new V3.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 1.6, roughness: .5, clearcoat: .4, clearcoatRoughness: .3 });
  }
  feltTex() {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 256;
    x.fillStyle = '#a81a2b'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) { x.strokeStyle = `rgba(${Math.random() < .5 ? '255,170,160' : '50,0,10'},${.03 + Math.random() * .07})`; const a = Math.random() * 6.3, px = Math.random() * 256, py = Math.random() * 256; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 5, py + Math.sin(a) * 5); x.stroke(); }
    const t = new V3.CanvasTexture(c); t.wrapS = t.wrapT = V3.RepeatWrapping; t.colorSpace = V3.SRGBColorSpace; return t;
  }
  woodTex() {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 256; c.height = 256;
    x.fillStyle = '#6d3a20'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) { const yy = Math.random() * 256, w = 1 + Math.random() * 3; x.strokeStyle = `rgba(${Math.random() < .6 ? '45,18,8' : '190,120,70'},${.08 + Math.random() * .2})`; x.lineWidth = w; x.beginPath(); x.moveTo(0, yy); x.bezierCurveTo(80, yy + 5 * Math.random(), 170, yy - 5 * Math.random(), 256, yy); x.stroke(); }
    const t = new V3.CanvasTexture(c); t.wrapS = t.wrapT = V3.RepeatWrapping; t.colorSpace = V3.SRGBColorSpace; t.repeat.set(.25, .25); return t;
  }
  /* Rebuilds the tray to fill the space it has. rail: show the strip for kept dice. */
  resize(w, h, rail = true) {
    if (!w || !h) return;
    const T = V3, a = w / h, key = [w, h, rail].join(); if (key === this.key2) return; this.key2 = key;
    this.w = w; this.h = h;
    let TW, TD;
    if (a > .98) { TD = 5.5; TW = Math.min(12, 5.5 * a); } else { TW = 5.4; TD = Math.min(8.4, 5.4 / a); }
    this.TW = TW; this.TD = TD; this.rail = rail;
    this.splitZ = rail ? TD / 2 - 1.14 : TD / 2; // where the kept-dice strip starts
    if (this.tray) { this.sc.remove(this.tray); this.tray.traverse(o => o.geometry && o.geometry.dispose()); }
    const g = this.tray = new T.Group();
    const felt = new T.Mesh(new T.PlaneGeometry(TW + .4, TD + .4), new T.MeshStandardMaterial({ map: this.felt, roughness: 1, envMapIntensity: .25 }));
    this.felt.repeat.set((TW + .4) / 2.4, (TD + .4) / 2.4); felt.rotation.x = -Math.PI / 2; felt.receiveShadow = true; g.add(felt);
    const RW = .27, rr = (s, x, y, r) => { s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; };
    const shp = rr(new T.Shape(), TW / 2 + RW, TD / 2 + RW, .62), hole = rr(new T.Path(), TW / 2, TD / 2, .34); shp.holes.push(hole);
    const wood = new T.MeshPhysicalMaterial({ map: this.wood, roughness: .42, clearcoat: .55, clearcoatRoughness: .3 });
    const rim = new T.Mesh(new T.ExtrudeGeometry(shp, { depth: .5, bevelEnabled: true, bevelSize: .07, bevelThickness: .09, bevelSegments: 4, curveSegments: 14 }), wood);
    rim.rotation.x = -Math.PI / 2; rim.castShadow = rim.receiveShadow = true; g.add(rim);
    if (rail) {
      const bar = new T.Mesh(new T.RoundedBoxGeometry(TW + .1, .3, .13, 3, .05), wood); bar.position.set(0, .13, this.splitZ); bar.castShadow = bar.receiveShadow = true; g.add(bar);
      const dk = new T.Mesh(new T.PlaneGeometry(TW, TD / 2 - this.splitZ), new T.MeshBasicMaterial({ color: '#2a0208', transparent: true, opacity: .34 })); dk.rotation.x = -Math.PI / 2; dk.position.set(0, .006, (TD / 2 + this.splitZ) / 2); g.add(dk);
    }
    this.sc.add(g);
    this.key.target.position.set(0, 0, 0);
    this.r.setSize(w, h, false);
    // Move the camera back until the whole rim fits.
    const cam = this.cam; cam.aspect = a; const tilt = .2, X = TW / 2 + RW + .1, Z = TD / 2 + RW + .1; let lo = 6, hi = 60;
    const fits = dist => {
      cam.position.set(0, Math.cos(tilt) * dist, Math.sin(tilt) * dist); cam.lookAt(0, 0, .04); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      return [[-X, -Z], [X, -Z], [-X, Z], [X, Z]].every(([x, z]) => { const p = new T.Vector3(x, .3, z).project(cam); return Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1; });
    };
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; fits(m) ? hi = m : lo = m; }
    fits(hi); this.kick();
  }
  setSkin(id) { if (id === this.skin) return; this.skin = id; const src = this.skinMat(id); for (const d of this.d) { d.m.material.dispose(); d.m.material = src.clone(); } this.kick(); }
  axis(v) { return { 3: [1, 0, 0], 4: [-1, 0, 0], 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1] }[v]; }
  /* Face v up, turned as little as possible from how the die lies now. */
  faceUp(v, q, yaw) {
    const T = V3, up = new T.Quaternion().setFromUnitVectors(new T.Vector3(...this.axis(v)), new T.Vector3(0, 1, 0));
    let best = null, bd = -1;
    for (let i = 0; i < 4; i++) { const c = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), i * Math.PI / 2 + yaw).multiply(up), dot = Math.abs(c.dot(q)); if (dot > bd) { bd = dot; best = c; } }
    return best;
  }
  /* Rest positions. st: { d: values, k: kept flags, sel, dim: dice that can't score } */
  place(st, snap) {
    const free = [], kept = [];
    for (let i = 0; i < 6; i++) (st.k[i] ? kept : free).push(i);
    kept.sort((a, b) => st.k[a] - st.k[b] || st.d[a] - st.d[b]);
    const cz = ((-this.TD / 2) + this.splitZ) / 2 + (this.rail ? .6 : .1), wide = this.TW > 9 && free.length > 3;
    const ready = !st.d.some(Boolean); // before the first roll: a neat block of dice
    const spots = (ready ? restSpots(free.length).map(([x, z]) => [x * .665, z * .67]) : wide ? Array.from({ length: free.length }, (_, i) => [(i - (free.length - 1) / 2) * 1.6, 0]) : restSpots(free.length)).map(([x, z]) => [x, z + cz]);
    const id = free.join() + '|' + spots.length + '|' + this.key2 + '|' + (st.roll || 0);
    if (id !== this.spotKey && !st.rolling) { // keep each die near where it landed
      this.spotKey = id; let best = null, bd = 1e9;
      for (const p of permute(spots.map((_, i) => i))) { let s = 0; for (let j = 0; j < free.length && s < bd; j++) { const d = this.d[free[j]].p, t = spots[p[j]]; s += (d.x - t[0]) ** 2 + (d.z - t[1]) ** 2; } if (s < bd) { bd = s; best = p; } }
      this.assign = best || [];
    }
    if (!st.rolling) free.forEach((i, j) => {
      const D = this.d[i], t = spots[this.assign[j]] || [0, 0], on = st.sel.includes(i);
      D.gp.set(t[0], on ? .78 : .5, t[1]); D.gs = on ? 1.09 : 1; D.gring = on ? 1 : 0; D.gdim = st.dim.includes(i) ? 1 : 0; D.blank = !st.d[i];
      if (st.d[i]) D.v = st.d[i];
      D.gq.copy(this.faceUp(D.v, D.q, ready ? 0 : D.yaw));
    });
    const step = Math.min(.92, (this.TW - .3) / 6), z = (this.TD / 2 + this.splitZ) / 2;
    kept.forEach((i, j) => { const D = this.d[i]; D.gp.set((j - (kept.length - 1) / 2) * step, .36, z); D.gs = .72; D.gring = 0; D.gdim = 0; D.v = st.d[i] || D.v; D.gq.copy(this.faceUp(D.v, D.q, 0)); });
    if (snap || calm()) for (const D of this.d) { D.p.copy(D.gp); D.q.copy(D.gq); D.s = D.gs; D.dim = D.gdim; D.ring = D.gring; }
    this.kick();
  }
  /* Screen position of each resting die, for the tap targets. */
  spots() { const f = this.h / (2 * Math.tan(this.cam.fov * Math.PI / 360)); return this.d.map(D => { const p = D.gp.clone(), dist = this.cam.position.distanceTo(p); p.project(this.cam); return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, r: f / dist * D.gs }; }); }
  shake(idx) { if (calm()) return; this.shaking = { idx, t0: performance.now() }; this.kick(); }
  simulate(n) {
    const C = V3, w = new C.World({ gravity: new C.Vec3(0, -46, 0) }), die = new C.Material(), flat = new C.Material();
    w.allowSleep = true; w.defaultContactMaterial.restitution = .3;
    w.addContactMaterial(new C.ContactMaterial(die, flat, { friction: .22, restitution: .38 })); w.addContactMaterial(new C.ContactMaterial(die, die, { friction: .05, restitution: .45 }));
    const wall = (x, y, z, ax, ay) => { const b = new C.Body({ mass: 0, material: flat, shape: new C.Plane() }); b.position.set(x, y, z); b.quaternion.setFromEuler(ax, ay, 0); w.addBody(b); };
    const X = this.TW / 2, Z0 = -this.TD / 2, Z1 = this.splitZ - .05;
    wall(0, 0, 0, -Math.PI / 2, 0); wall(-X, 0, 0, 0, Math.PI / 2); wall(X, 0, 0, 0, -Math.PI / 2); wall(0, 0, Z0, 0, 0); wall(0, 0, Z1, 0, Math.PI);
    const hits = [], R = () => Math.random() - .5, side = R() * 2; let step = 0;
    const bodies = Array.from({ length: n }, (_, i) => {
      const b = new C.Body({ mass: 1, material: die, shape: new C.Box(new C.Vec3(.49, .49, .49)), sleepSpeedLimit: .5, sleepTimeLimit: .12, linearDamping: .06, angularDamping: .12 });
      b.position.set((i % 3 - 1) * 1.15 + R() * .1, 2.1 + (i / 3 | 0) * 1.2 + R() * .2, Z1 - .8 - Math.random() * .2);
      b.quaternion.setFromEuler(R() * 6, R() * 6, R() * 6);
      b.velocity.set(side * 6 + R() * 5, -3 - Math.random() * 3, -11 - Math.random() * 6);
      b.angularVelocity.set(-14 - Math.random() * 14, R() * 22, R() * 26);
      b.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 1.6) hits.push([step, Math.min(1, v / 16)]); });
      w.addBody(b); return b;
    });
    const frames = [];
    for (; step < 112; step++) {
      w.step(1 / 60);
      frames.push(bodies.map(b => [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]));
      if (step > 20 && bodies.every(b => b.sleepState === 2)) break;
    }
    return { frames, hits };
  }
  /* Tumbles dice idx so they land showing vals. Resolves when they have settled. */
  roll(idx, vals) {
    const T = V3; this.shaking = null; this.finish && this.finish();
    if (calm()) return Promise.resolve();
    const sim = this.simulate(idx.length), last = sim.frames[sim.frames.length - 1];
    const fix = idx.map((_, j) => { // turn the picture on each die so the wanted face ends up on top
      const q = new T.Quaternion(last[j][3], last[j][4], last[j][5], last[j][6]); let top = 1, by = -2;
      for (let v = 1; v <= 6; v++) { const y = new T.Vector3(...this.axis(v)).applyQuaternion(q).y; if (y > by) { by = y; top = v; } }
      return new T.Quaternion().setFromUnitVectors(new T.Vector3(...this.axis(vals[j])), new T.Vector3(...this.axis(top)));
    });
    idx.forEach((i, j) => { const D = this.d[i]; D.v = vals[j]; D.gs = 1; D.gdim = D.gring = 0; D.ring = 0; D.from = D.p.clone(); D.fromQ = D.q.clone(); D.blank = false; });
    return new Promise(res => {
      const end = () => { if (!this.playing) return; clearTimeout(kill); this.playing = null; this.finish = null; res(); };
      const kill = setTimeout(end, ROLL_MS + 300); this.finish = end;
      this.playing = { idx, sim, fix, t0: performance.now(), hit: 0, end }; this.kick();
    });
  }
  setMood(m) { this.moodTo = m; this.kick(); }
  kick() { if (this.on || this.lost) return; this.on = true; this.pt = performance.now(); requestAnimationFrame(t => this.frame(t)); }
  frame(now) {
    const T = V3, dt = Math.min(.05, (now - this.pt) / 1000 || .016); this.pt = now; let busy = false;
    const P = this.playing, inPlay = P ? P.idx : [], SH = this.shaking;
    if (P) {
      busy = true;
      const lead = 130, el = now - P.t0, f = Math.max(0, (el - lead) / 1000 * 60 * 1.18), n = P.sim.frames.length - 1, a = Math.min(n, f | 0), b = Math.min(n, a + 1), k = Math.min(1, f - a), mix = Math.min(1, el / lead);
      while (P.hit < P.sim.hits.length && P.sim.hits[P.hit][0] <= f) this.onHit(P.sim.hits[P.hit++][1]);
      const qa = new T.Quaternion(), qb = new T.Quaternion();
      P.idx.forEach((i, j) => {
        const D = this.d[i], A = P.sim.frames[a][j], B = P.sim.frames[b][j];
        D.p.set(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
        D.q.copy(qa.set(A[3], A[4], A[5], A[6]).slerp(qb.set(B[3], B[4], B[5], B[6]), k)).multiply(P.fix[j]);
        if (mix < 1) { D.p.lerpVectors(D.from, D.p, mix); D.q.copy(D.fromQ.clone().slerp(D.q, mix)); }
        D.s += (1 - D.s) * Math.min(1, dt * 14); D.dim += (0 - D.dim) * Math.min(1, dt * 14);
      });
      if (f >= n) P.end();
    }
    const e = 1 - Math.exp(-dt * 13), jig = SH && now - SH.t0 < 4000;
    this.d.forEach((D, i) => {
      if (!inPlay.includes(i)) {
        if (jig && SH.idx.includes(i)) { // gathered in the hand, rattling
          busy = true; const j = SH.idx.indexOf(i), t = now / 1000, x = (j % 3 - 1) * .95 + Math.sin(t * 31 + i * 2) * .13, z = this.splitZ - 1 + (j / 3 | 0) * .2, y = 2 + (j / 3 | 0) * .95 + Math.cos(t * 37 + i) * .16;
          D.p.lerp(new T.Vector3(x, y, z), 1 - Math.exp(-dt * 11)); D.q.multiply(new T.Quaternion().setFromEuler(new T.Euler(dt * 13, dt * (7 + i), dt * 9))).normalize(); D.s += (1 - D.s) * e; D.ring *= 1 - e; D.dim *= 1 - e;
        } else {
          D.p.lerp(D.gp, e); D.q.slerp(D.gq, e); D.s += (D.gs - D.s) * e; D.dim += (D.gdim - D.dim) * e; D.ring += (D.gring - D.ring) * e;
          if (D.p.distanceToSquared(D.gp) > 1e-5 || Math.abs(D.q.dot(D.gq)) < .99998 || Math.abs(D.s - D.gs) > .002 || Math.abs(D.dim - D.gdim) > .01 || Math.abs(D.ring - D.gring) > .01) busy = true;
        }
      }
      D.m.position.copy(D.p); D.m.quaternion.copy(D.q); D.m.scale.setScalar(D.s);
      const c = 1 - D.dim * .6; D.m.material.color.setRGB(c, c, c);
      D.g.position.set(D.p.x, .02, D.p.z); D.g.material.opacity = D.ring; D.g.visible = D.ring > .02;
    });
    if (Math.abs(this.mood - this.moodTo) > .01) { busy = true; this.mood += (this.moodTo - this.mood) * (1 - Math.exp(-dt * 6)); } else this.mood = this.moodTo;
    this.key.intensity = 520 * this.mood; this.hemi.intensity = .62 * (.35 + .65 * this.mood); this.sc.environmentIntensity = .3 * (.3 + .7 * this.mood);
    this.r.render(this.sc, this.cam);
    if (busy) requestAnimationFrame(t => this.frame(t)); else this.on = false;
  }
}

class Table2D { // same calls, drawn with plain pictures on the tap targets
  constructor() { this.flat = true; this.d = Array.from({ length: 6 }, () => ({ v: 1 })); this.onHit = () => {}; }
  resize(w, h, rail = true) { this.w = w; this.h = h; this.rail = rail; this.u = Math.min(w / 5.6, h / (rail ? 5.4 : 4.4)); }
  setSkin(s) { this.skin = s; this.draw(); }
  setMood(m) { document.getElementById('tray').style.setProperty('--dark', 1 - m); }
  place(st) {
    const free = [], kept = [], u = this.u, bot = this.rail ? u * 1.25 : 0; for (let i = 0; i < 6; i++) (st.k[i] ? kept : free).push(i);
    kept.sort((a, b) => st.k[a] - st.k[b] || st.d[a] - st.d[b]);
    const tight = st.d.some(Boolean) ? 1 : .67, S = restSpots(free.length).map(([x, z]) => [x * tight, z * tight]);
    free.forEach((i, j) => Object.assign(this.d[i], { x: this.w / 2 + S[j][0] * u, y: (this.h - bot) / 2 + (S[j][1] + .55) * u, r: u * (st.sel.includes(i) ? 1.06 : .98), v: st.d[i] || this.d[i].v, on: st.sel.includes(i), dim: st.dim.includes(i) }));
    kept.forEach((i, j) => Object.assign(this.d[i], { x: this.w / 2 + (j - (kept.length - 1) / 2) * u * .84, y: this.h - bot / 2, r: u * .72, v: st.d[i], on: false, dim: false }));
    this.draw();
  }
  spots() { return this.d.map(d => ({ x: d.x || 0, y: d.y || 0, r: d.r || 50 })); }
  draw() { this.d.forEach((d, i) => { const b = document.getElementById('die' + i); if (!b) return; b.innerHTML = dieSVG(d.v, this.skin); b.classList.toggle('dim', !!d.dim); }); }
  shake() {}
  roll(idx, vals) {
    if (calm()) return Promise.resolve();
    return new Promise(res => { let n = 0; const t = setInterval(() => { idx.forEach((i, j) => { this.d[i].v = n > 9 ? vals[j] : randInt(6) + 1; this.d[i].dim = this.d[i].on = false; }); this.draw(); if (n % 2 === 0) this.onHit(.5); if (++n > 10) { clearInterval(t); res(); } }, 95); });
  }
}
