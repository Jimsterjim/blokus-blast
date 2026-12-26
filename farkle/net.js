/* ============================================================
   NETWORK: phones talk through free public MQTT relays over secure
   WebSockets, so there is no server to run. Every message goes to all
   relays, so the game keeps going if one is down. Everything is
   encrypted with a key made from the room code.
   ============================================================ */
'use strict';
const RELAYS = window.FARKLE_RELAYS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org/mqtt', 'wss://public:public@public.cloud.shiftr.io/mqtt'];

class Relay { // a minimal MQTT 3.1.1 client: subscribe, publish, reconnect
  constructor(url, topic, onMsg, onState) {
    const login = url.match(/\/\/(.+):(.+)@/); // user:password@ is optional
    Object.assign(this, { url: url.replace(/\/\/.+@/, '//'), login, topic, onMsg, onState, ok: false, tries: 0, dead: false });
    this.open();
  }
  static str(s) { const b = new TextEncoder().encode(s); return [b.length >> 8, b.length & 255, ...b]; }
  static packet(type, body) {
    const h = [type]; let n = body.length;
    do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; h.push(d); } while (n);
    const o = new Uint8Array(h.length + body.length); o.set(h); o.set(body, h.length); return o;
  }
  open() {
    if (this.dead) return;
    clearTimeout(this.rt);
    let ws;
    try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch (e) { return this.retry(); }
    ws.binaryType = 'arraybuffer';
    this.buf = new Uint8Array(0); this.last = Date.now();
    ws.onopen = () => ws.send(Relay.packet(0x10, [...Relay.str('MQTT'), 4, this.login ? 194 : 2, 0, 45, ...Relay.str('farkle' + uid(14)), ...(this.login ? [...Relay.str(this.login[1]), ...Relay.str(this.login[2])] : [])]));
    ws.onmessage = e => { if (ws === this.ws) { this.last = Date.now(); this.feed(new Uint8Array(e.data)); } };
    ws.onclose = () => { if (ws === this.ws) this.retry(); };
    clearInterval(this.kt);
    this.kt = setInterval(() => { if (this.ok && ws.readyState === 1) ws.send(new Uint8Array([0xC0, 0])); if (Date.now() - this.last > 34000) this.reset(); }, 15000);
  }
  reset() { const w = this.ws; this.ws = null; try { w && w.close(); } catch (e) {} this.retry(true); }
  retry(fast) {
    this.ok = false; this.onState();
    clearInterval(this.kt); clearTimeout(this.rt);
    if (!this.dead) this.rt = setTimeout(() => this.open(), fast ? 50 : Math.min(8000, 600 * 2 ** this.tries++));
  }
  feed(d) {
    const b = new Uint8Array(this.buf.length + d.length); b.set(this.buf); b.set(d, this.buf.length); this.buf = b;
    for (;;) {
      let i = 1, len = 0, m = 1, x;
      do { if (i >= this.buf.length) return; x = this.buf[i++]; len += (x & 127) * m; m *= 128; } while (x & 128);
      if (this.buf.length < i + len) return;
      const type = this.buf[0] >> 4, p = this.buf.slice(i, i + len);
      this.buf = this.buf.slice(i + len);
      if (type === 2) { if (p[1]) { this.ws.close(); return; } this.ws.send(Relay.packet(0x82, [0, 1, ...Relay.str(this.topic), 0])); }
      else if (type === 9) { this.ok = true; this.tries = 0; this.onState(); }
      else if (type === 3) { const tl = (p[0] << 8) | p[1]; this.onMsg(new TextDecoder().decode(p.slice(2 + tl))); }
    }
  }
  send(text) { if (this.ok && this.ws && this.ws.readyState === 1) this.ws.send(Relay.packet(0x30, [...Relay.str(this.topic), ...new TextEncoder().encode(text)])); }
  close() { this.dead = true; clearInterval(this.kt); clearTimeout(this.rt); try { this.ws && this.ws.close(); } catch (e) {} }
}

const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

class Net { // one room, on every relay; duplicate copies are dropped
  constructor(code, onMsg, onState) {
    this.relays = []; this.ids = new Set(); this.dead = false; this.wait = [];
    this.tx = this.rx = Promise.resolve();
    this.start(code, onMsg, onState).catch(() => {});
  }
  async start(code, onMsg, onState) {
    const enc = new TextEncoder(), sub = crypto.subtle;
    const base = await sub.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await sub.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('farkle-table-v1'), iterations: 80000 }, base, 384));
    this.key = await sub.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    if (this.dead) return;
    const topic = 'farkle-table/' + Array.from(bits.slice(32), x => x.toString(16).padStart(2, '0')).join('');
    const got = text => {
      const tag = text.slice(0, 32);
      if (this.ids.has(tag)) return;
      this.ids.add(tag); if (this.ids.size > 500) { const it = this.ids.values(); for (let i = 0; i < 250; i++) this.ids.delete(it.next().value); }
      this.rx = this.rx.then(async () => {
        try {
          const b = unb64(text), m = JSON.parse(new TextDecoder().decode(await sub.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, this.key, b.slice(12))));
          if (!this.dead && m && typeof m === 'object') onMsg(m);
        } catch (e) { if (window.FARKLE_DEBUG) console.error(e); }
      });
    };
    this.relays = RELAYS.map(u => new Relay(u, topic, got, () => { if (!this.dead) onState(this.ok); }));
  }
  get ok() { return this.relays.some(r => r.ok); }
  get live() { return this.relays.some(r => r.ok && Date.now() - r.last < 20000); }
  send(m) {
    this.tx = this.tx.then(async () => {
      if (!this.key || this.dead) return;
      const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, new TextEncoder().encode(JSON.stringify(m))));
      const u = new Uint8Array(12 + ct.length); u.set(iv); u.set(ct, 12);
      const t = b64(u);
      this.ids.add(t.slice(0, 32)); // skip our own echo
      this.relays.forEach(r => r.send(t));
    }).catch(() => {});
  }
  wake() { this.relays.forEach(r => { if (!r.ok || !r.ws || r.ws.readyState !== 1 || Date.now() - r.last > 20000) { r.tries = 0; r.reset(); } }); }
  close() { const end = () => { this.dead = true; this.relays.forEach(r => r.close()); }; this.tx.then(() => setTimeout(end, 60)); }
}
