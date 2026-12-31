// Rooms for playing together. One player opens a "door" with a six-letter code; everybody who knocks with the right code is told
// who is inside and then connects to each of them directly. The free PeerJS service only makes the introductions; the game itself
// travels straight from computer to computer. If the player who keeps the door leaves, the next one in line opens it again.
export const MAX = 8, VERSION = 1;
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PREFIX = 'empire-nights-v1-';
export const newCode = () => [...crypto.getRandomValues(new Uint32Array(6))].map((v) => ABC[v % ABC.length]).join('');
/** What somebody typed, tidied up: null if it cannot be a room code. */
export const tidy = (s) => { const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 6 && [...c].every((k) => ABC.includes(k)) ? c : null; };
const token = () => [...crypto.getRandomValues(new Uint8Array(12))].map((v) => v.toString(16).padStart(2, '0')).join('');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export class Trouble extends Error { constructor(kind) { super(kind); this.kind = kind; } }

// ---------------------------------------------------------------- the real thing: PeerJS and WebRTC
let loading = null; const library = () => loading || (loading = new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../lib/peerjs.min.js', import.meta.url).href; s.onload = () => ok(); s.onerror = () => { loading = null; s.remove(); no(new Trouble('library')); }; document.head.appendChild(s); }));
/** A two-way connection. send: arrives, in order. fast: may get lost, never waits. */
class PeerPipe {
  constructor(conn) {
    this.c = conn; this.up = true; this.onmessage = this.onclose = null; const got = (d) => this.onmessage?.(d); conn.on('data', got); conn.on('close', () => this.close()); conn.on('error', () => this.close());
    try { const q = this.q = conn.peerConnection.createDataChannel('fast', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 }); q.binaryType = 'arraybuffer'; q.onmessage = (e) => got(e.data); } catch { this.q = null; }
  }
  send(d) { if (this.up) try { this.c.send(d); } catch { /* closing */ } }
  fast(d) { const q = this.q; if (!this.up) return; if (q?.readyState !== 'open') return; if (q.bufferedAmount < 60000) try { q.send(d); } catch { /* closing */ } }
  close() { if (!this.up) return; this.up = false; try { this.c.close(); } catch { /* already gone */ } this.onclose?.(); }
}
class PeerEnd {
  static async open(id) {
    await library(); const e = new PeerEnd(), P = window.Peer; return new Promise((ok, no) => {
      const t = setTimeout(() => { p.destroy(); no(new Trouble('service')); }, 15000), p = e.p = id ? new P(id, { debug: 0 }) : new P({ debug: 0 }); e.calls = new Map();
      p.on('open', (k) => { clearTimeout(t); e.id = k; ok(e); }); p.on('connection', (c) => c.on('open', () => e.onpipe?.(new PeerPipe(c)))); p.on('disconnected', () => { if (!e.shut) setTimeout(() => { if (!e.shut && !p.destroyed && p.disconnected) p.reconnect(); }, 2500); });
      p.on('error', (x) => { if (x.type === 'peer-unavailable') { const w = String(x.message).split(' ').pop(); e.calls.get(w)?.(new Trouble('nobody')); return; } if (e.id) return; clearTimeout(t); p.destroy(); no(new Trouble(x.type === 'unavailable-id' ? 'taken' : x.type === 'browser-incompatible' ? 'browser' : 'service')); });
    });
  }
  dial(id, ms = 14000) { return new Promise((ok, no) => { const c = this.p.connect(id, { serialization: 'raw', reliable: true }); if (!c) { no(new Trouble('service')); return; } const end = (e) => { clearTimeout(t); this.calls.delete(id); if (e) { try { c.close(); } catch { /* never opened */ } no(e); } }, t = setTimeout(() => end(new Trouble('blocked')), ms); this.calls.set(id, end); c.on('open', () => { end(); ok(new PeerPipe(c)); }); c.on('error', () => end(new Trouble('blocked'))); }); }
  close() { this.shut = true; this.p.destroy(); }
}

// ---------------------------------------------------------------- for tests: pages side by side in one tab, with a bad line if wanted
class TestPipe { constructor(o) { this.o = o; this.up = true; this.L = []; } _put(d, fast) { const W = this.o, t = W.now(); if (!this.up || fast && Math.random() < W.loss) return; const at = t + W.lag * (1 + Math.random() * .5), q = this.other; q.L.push([fast ? at : (q.at = Math.max(q.at || 0, at)), typeof d === 'string' ? d : d.slice(0)]); W.bytes += d.length || d.byteLength; W.count++; } send(d) { this._put(d, false); } fast(d) { this._put(d, true); } close() { if (!this.up) return; this.up = false; this.onclose?.(); this.other.close(); } poll() { const t = this.o.now(); if (!this.onmessage) return; for (let i = 0; i < this.L.length;) if (this.L[i][0] <= t) { const [[, d]] = this.L.splice(i, 1); this.onmessage?.(d); } else i++; } }
class TestEnd { static async open(id) { const W = window.parent.WIRE, e = new TestEnd(); e.id = id || token(); if (W.ends.has(e.id)) throw new Trouble('taken'); W.ends.set(e.id, e); e.W = W; e.pipes = []; return e; } async dial(id) { const q = this.W.ends.get(id); if (!q) throw new Trouble('nobody'); if (this.W.cut?.(this.id, id)) throw new Trouble('blocked'); const a = new TestPipe(this.W), b = new TestPipe(this.W); a.other = b; b.other = a; this.pipes.push(a); q.pipes.push(b); this.W.pipes.push(a, b); q.onpipe?.(b); return a; } close() { this.W.ends.delete(this.id); } }

// ---------------------------------------------------------------- a room
/** Someone we can only reach through the player at the door. */
class ViaPipe { constructor(R, n) { this.R = R; this.n = n; this.up = true; } send(d) { this.R.pipes.get(this.R.first)?.send(JSON.stringify({ t: 'via', to: this.n, s: d })); } fast(d) { const b = new Uint8Array(d.byteLength + 2); b[0] = 254; b[1] = this.n; b.set(new Uint8Array(d), 2); this.R.pipes.get(this.R.first)?.fast(b.buffer); } close() { if (this.up) { this.up = false; this.onclose?.(); } } }

export class Room {
  /** on: { join(n, card), leave(n, card), text(n, message), data(n, buffer), lead(), welcome(message) }. card: what everybody may know about a player. */
  constructor(on, card, test) { this.on = on; this.card = card; this.End = test ? TestEnd : PeerEnd; this.pipes = new Map(); this.cards = new Map(); this.seats = new Map(); this.n = 0; this.top = 0; this.dead = false; }
  get first() { return Math.min(this.n, ...this.pipes.keys()); } get leads() { return this.first === this.n; } get others() { return [...this.pipes.keys()]; }

  async host(code) { this.code = code; this.key = token(); this.n = this.top = 1; this.me = await this._open(); await this._door(); return this; }
  async _open() { const e = await this.End.open(); e.onpipe = (p) => this._called(p); return e; }
  async _door() { const d = await this.End.open(PREFIX + this.code); if (this.dead) { d.close(); return; } this.door = d; d.onpipe = (p) => { p.onmessage = (s) => { let m; try { m = JSON.parse(s); } catch { p.close(); return; } this._knock(p, m); }; }; }
  _knock(p, m) {
    const no = (why) => { p.send(JSON.stringify({ t: 'no', why })); setTimeout(() => p.close(), 1500); }, now = Date.now(); if (m?.t !== 'knock' || typeof m.id !== 'string' || m.id.length > 80) { p.close(); return; } if (m.v !== VERSION) { no('version'); return; } for (const [n, s] of this.seats) if (!this.pipes.has(n) && now - s.at > 40000) this.seats.delete(n); if (this.seats.size + 1 >= MAX) { no('full'); return; }
    const n = ++this.top; if (n > 250) { no('full'); return; } const L = [{ n: this.n, id: this.me.id }, ...[...this.seats].map(([k, s]) => ({ n: k, id: s.id }))]; this.seats.set(n, { id: m.id, at: now }); for (const q of this.pipes.values()) q.send(JSON.stringify({ t: 'seat', n, id: m.id })); p.send(JSON.stringify({ t: 'in', n, key: this.key, L })); setTimeout(() => p.close(), 4000);
  }
  async join(code) {
    this.code = code; this.me = await this._open(); const p = await this.me.dial(PREFIX + code), A = await new Promise((ok, no) => { const t = setTimeout(() => no(new Trouble('blocked')), 12000); p.onmessage = (s) => { clearTimeout(t); try { ok(JSON.parse(s)); } catch { no(new Trouble('blocked')); } }; p.onclose = () => { clearTimeout(t); no(new Trouble('nobody')); }; p.send(JSON.stringify({ t: 'knock', v: VERSION, id: this.me.id })); }); p.onclose = null; p.close();
    if (A.t !== 'in') throw new Trouble(A.why === 'full' || A.why === 'version' ? A.why : 'nobody'); this.n = this.top = A.n | 0; this.key = String(A.key); const L = (Array.isArray(A.L) ? A.L : []).slice(0, MAX).sort((a, b) => a.n - b.n), far = []; for (const s of L) this.seats.set(s.n, { id: s.id, at: Date.now() });
    const reach = async (s) => { try { const q = await this.me.dial(s.id); q.send(this._hi()); await this._greet(q, s.n); } catch { far.push(s.n); } }; await Promise.all(L.map(reach)); if (!this.pipes.size) throw new Trouble('blocked'); for (const n of far) if (n !== this.first) this._via(n, true); return this;
  }
  _hi() { return JSON.stringify({ t: 'hi', n: this.n, key: this.key, card: this.card }); }
  _via(n, hello) { const q = new ViaPipe(this, n); if (hello) q.send(this._hi()); this._greet(q, n).catch(() => {}); return q; }
  /** Wait for the other side to say who they are, then let them in. */
  _greet(q, want) { return new Promise((ok, no) => { const t = setTimeout(() => { q.close(); no(new Trouble('blocked')); }, 9000); q.onclose = () => { clearTimeout(t); no(new Trouble('blocked')); }; q.onmessage = (s) => { let m; try { m = JSON.parse(s); } catch { return; } if (m.t !== 'hi' || m.key !== this.key || want && m.n !== want || !(m.n > 0 && m.n < 251) || m.n === this.n || this.pipes.has(m.n)) return; clearTimeout(t); if (!want) q.send(this._hi()); this._seat(q, m); ok(m.n); }; }); }
  _called(p) { this._greet(p, 0).catch(() => {}); }
  _seat(q, m) {
    const n = m.n; this.top = Math.max(this.top, n); this.pipes.set(n, q); if (!this.seats.has(n)) this.seats.set(n, { id: '', at: Date.now() }); q.heard = Date.now(); q.onclose = () => this._gone(n, q); q.onmessage = (d) => { q.heard = Date.now(); if (typeof d === 'string') { let o; try { o = JSON.parse(d); } catch { return; } if (o && typeof o === 'object') this._text(n, o); } else if (d instanceof ArrayBuffer || d?.byteLength !== undefined) this._bytes(n, d); }; this.on.join(n, m.card);
  }
  _text(n, o) {
    if (o.t === 'seat') { this.top = Math.max(this.top, o.n | 0); this.seats.set(o.n | 0, { id: String(o.id), at: Date.now() }); return; } if (o.t === 'bye') { this.pipes.get(n)?.close(); return; }
    if (o.t === 'via') { const p = this.pipes.get(o.to); if (p && !(p instanceof ViaPipe)) p.send(JSON.stringify({ t: 'from', n, s: o.s })); return; }
    if (o.t === 'from') { const k = o.n | 0; if (n !== this.first || k === this.n) return; let q = this.pipes.get(k) || this.vias?.get(k); if (q && !(q instanceof ViaPipe)) return; if (!q) { q = this._via(k, false); (this.vias || (this.vias = new Map())).set(k, q); q.onmessage && setTimeout(() => this.vias?.delete(k), 10000); this._greetVia(q, k); } q.onmessage?.(o.s); return; } this.on.text(n, o);
  }
  _greetVia(q, k) { const f = q.onmessage; q.onmessage = (s) => { f(s); if (this.pipes.get(k) === q) q.send(this._hi()); }; }
  _bytes(n, d) { const b = new Uint8Array(d); if (b[0] === 254) { const p = this.pipes.get(b[1]); if (p && !(p instanceof ViaPipe)) { const o = b.slice(); o[0] = 255; o[1] = n; p.fast(o.buffer); } return; } if (b[0] === 255) { if (n === this.first && this.pipes.get(b[1]) instanceof ViaPipe) { this.pipes.get(b[1]).heard = Date.now(); this.on.data(b[1], b.slice(2).buffer); } return; } this.on.data(n, d); }
  _gone(n, q) { if (this.pipes.get(n) !== q) return; const was = this.first; this.pipes.delete(n); this.seats.delete(n); if (n === was) for (const [k, p] of [...this.pipes]) if (p instanceof ViaPipe) p.close(); this.on.leave(n); if (this.leads && !this.door && !this.dead) { this.on.lead(); this._reopen(); } }
  /** The old door can take a while to be forgotten by the service. */
  async _reopen() { for (let i = 0; i < 20 && !this.dead && !this.door && this.leads; i++) { try { await this._door(); return; } catch { await wait(5000); } } }
  send(n, m) { this.pipes.get(n)?.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  all(m) { const s = JSON.stringify(m); for (const p of this.pipes.values()) p.send(s); }
  fast(n, b) { this.pipes.get(n)?.fast(b); }
  /** Cut off anybody who has said nothing for a while. */
  sweep(ms) { const t = Date.now(); for (const p of [...this.pipes.values()]) if (t - p.heard > ms) p.close(); }
  close() { if (this.dead) return; this.all({ t: 'bye' }); this.dead = true; setTimeout(() => { for (const p of [...this.pipes.values()]) p.close(); this.door?.close(); this.me?.close(); }, 250); }
}
