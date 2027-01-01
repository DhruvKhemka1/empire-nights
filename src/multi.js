// Playing together. Everybody runs their own copy of the city; every car and person in it belongs to exactly one player, who
// works out what it does and tells the others. What belongs to somebody else is a "ghost" here: it only follows what we are told.
// Where two players are close, the one who joined first fills the streets, so nobody sees two crowds in one place.
import { G } from './g.js';
import { bus, clamp, damp, dampAngle, wrap, rand } from './core.js';
import { Room } from './link.js';
import { ARMS } from './arms.js';
import { level, lower, reload, club, box, fist } from './grip.js';
import { vault, strike } from './motion.js';
import { wreck } from './dents.js';
import { sitIn, rise, ride, seatFor } from './boarding.js';
import { Pack } from './skydive.js';

export const COLOURS = ['#ffb02e', '#5fd0ff', '#ff7ad1', '#9be36b', '#c79bff', '#ff8a5c', '#7ff0d0', '#f4e06a'];
export const colour = (n) => COLOURS[(n - 1) % COLOURS.length];
const FAR = { car: 300, man: 135 }, SLACK = 1.14, ONE = 2 ** 24, STEP = 1 / 15, REC = 40, HEAD = 12, FULL = 28;
const ARM = Object.keys(ARMS), STATES = ['idle', 'walk', 'stand', 'flee', 'dodge', 'cower', 'group', 'photo', 'wait', 'roam', 'gawp', 'hail', 'talk', 'call', 'air', 'down', 'rise', 'leave', 'done'];
const num = (v, a, b, d = 0) => { v = +v; return v >= a && v <= b ? v : d; }, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000, i16 = (v) => clamp(Math.round(v), -32767, 32767), i8 = (v) => clamp(Math.round(v), -127, 127);
const X = (v) => num(v, -30000, 30000), Y = (v) => num(v, -60, 3000), V = (v, m = 150) => (Number.isFinite(+v) ? clamp(+v, -m, m) : 0);
/** Names are shown to other people: short, one line, no odd characters. */
export const cleanName = (s) => String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const own = (p) => p.kind === 'crowd' || p.kind === 'vendor' || p.kind === 'cop' || p.kind === 'cast' && !p.god && !p.onTalk && !p.who && !p.rider;   // shopkeepers and friends of the family are the same for everybody anyway

export class Multi {
  constructor(name, look) {
    this.card = { name: cleanName(name) || 'Player', look }; this.mates = new Map(); this.ents = new Map(); this.mine = new Map(); this.known = new Map(); this.asks = new Map(); this.wants = new Map(); this.refused = new Set(); this.coming = new Set(); this.pairs = new Map(); this.fx = []; this.ctr = 0; this.off = 0; this.rtt = 9; this.acc = 0; this.slow = 0; this.wt = 0; this.pt = 0; this.sc = 0; this.pvp = true; this.cheats = true; this.took = new Set(); this.n = 0; this.stats = { out: 0, in: 0 };
    this.room = new Room({ join: (n, c) => this._join(n, c), leave: (n) => this._leave(n), text: (n, m) => { try { this._text(n, m); } catch (e) { this.err = e; console.error(e); } }, data: (n, b) => { try { this._data(n, b); } catch (e) { this.err = e; console.error(e); } }, lead: () => { if (this.live) G.ui.notice('You are the host now', 'soft'); this.wt = 0; if (G.sky_) G.sky_.t = 200; for (const a of G.people?.av.values() || []) a.retire = false; this.onchange?.(); } }, this.card, !!(G.sim && window.parent?.WIRE));
  }
  now() { return G.sim ? G.time : performance.now() / 1000; }
  /** The clock everybody shares. */
  get T() { return this.now() + this.off; }
  get leads() { return this.room.leads; } get code() { return this.room.code; }
  async host(code) { await this.room.host(code); this.n = this.room.n; }
  async join(code) { await this.room.join(code); this.n = this.room.n; }
  /** From the title screen into the city. */
  begin() {
    G.multi = this; this.live = true; const g = G.fx, a = G.audio, M = this; this._shot = g.shot.bind(g); this._gun = a.gun.bind(a); g.shot = (m, e, k) => { M._shot(m, e, k); M.fx.push(['s', r2(m.x), r2(m.y), r2(m.z), r2(e.x), r2(e.y), r2(e.z), k]); }; a.gun = (x, z, q) => { M._gun(x, z, q); M.fx.push(['g', r2(x), r2(z), q || 1]); };
    bus.on('explode', (c) => { if (!c.ghost && c.nid) this.room.all({ t: 'bang', i: c.nid }); }); bus.on('died', (p, by) => { if (p.ghost) return; if (by?.mate) this.room.send(by.mate, { t: 'did', i: this.id(p), w: 'died' }); if (p.kind === 'player') this.room.all({ t: 'out', by: by?.mate || 0 }); }); bus.on('ko', (p, by) => { if (!p.ghost && by?.mate) this.room.send(by.mate, { t: 'did', i: this.id(p), w: 'ko' }); });
    bus.on('crash', (e) => { if (e.v > 2 && !this.hush) this.fx.push(['c', r2(e.x), r2(e.y), r2(e.z), r2(e.v)]); }); bus.on('smash', (s, c, v) => { if (!this.hush) this.near(s[0], s[1], 320, { t: 'smash', x: s[0], z: s[1], v: r2(v) }); }); bus.on('honk', (c) => { if (!c.ghost) this.fx.push(['h', r2(c.x), r2(c.z), c.nid || 0]); });
    for (const id of G.fleet.taken) this.took.add(id); for (const m of this.mates.values()) this._body(m); this.onchange?.();
  }

  // ------------------------------------------------------------ who is here
  _join(n, card) {
    const c = card && typeof card === 'object' ? card : {}, m = { n, name: cleanName(c.name) || `Player ${n}`, look: String(c.look || ''), x: 0, y: 0, z: 0, h: 0, at: 0, p: null, packs: [] }; for (const q of this.mates.values()) if (q.name === m.name) m.name += ` ${n}`; this.mates.set(n, m); this.known.set(n, new Map()); if (this.live) { this._body(m); G.ui.notice(`${m.name} joined`, 'soft'); } if (this.leads) this.wt = 0; if (this.took.size) this.room.send(n, { t: 'took', L: [...this.took] }); this.rtt = 9; this.pt = 0; this.onchange?.();
  }
  /** Give another player a body. */
  async _body(m) { const P = G.people, look = P.chars[m.look] ? m.look : 'Male_Adult_07'; await P.avatar(look, false); if (m.p || !this.mates.has(m.n)) return; const p = P.add(look, { x: m.x, z: m.z, h: m.h, kind: 'mate', tone: 0, scale: 1, seed: .5, hp: 100 }); if (!p) return; p.av.keep = true; p.nid = m.n * ONE; p.ghost = p.mate = m.n; p.title = m.name; p.walk = p.g === 'm' ? 'walk_cool_01' : 'walk_neutral'; p.rest = 'idle_neutral_01'; p.hide = !m.at; p.net = null; p.heard = this.T; p.jp = { u: null, wind: 0, land: 9, hard: 0, run: 0, lead: 'L', v0: 3.9 }; m.p = p; this.ents.set(p.nid, p); }
  _leave(n) {
    const m = this.mates.get(n); if (!m) return; this.mates.delete(n); this.known.delete(n); if (m.p) { this.ents.delete(m.p.nid); if (m.p.seat?.c.pilot === n) m.p.seat.c.pilot = 0; G.people.remove(m.p); m.pack && (m.pack.mesh.visible = false); } if (this.live) G.ui.notice(`${m.name} left`, 'soft');
    for (const e of [...this.ents.values()]) if (e.ghost === n) { if (e.pilot === n) e.pilot = 0; const r = e.S ? FAR.car : FAR.man, L = [[this.n, G.player.x, G.player.z], ...[...this.mates.values()].map((q) => [q.n, q.x, q.z])].filter((q) => Math.hypot(q[1] - e.x, q[2] - e.z) < r).sort((a, b) => a[0] - b[0]); e.heard = this.T; if (!L.length) this._bin(e); else if (L[0][0] === this.n) this._adopt(e); } this.onchange?.();
  }
  /** Somebody who joined before us is this close to a spot: it is theirs to fill. */
  senior(x, z, r) { for (const m of this.mates.values()) if (m.n < this.n && m.at && Math.hypot(m.x - x, m.z - z) < r) return true; return false; }
  /** May we put something new here? Not on a senior's ground, and not in front of anybody's eyes. */
  may(x, z, r, eye) { for (const m of this.mates.values()) { if (!m.at) continue; const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz); if (m.n < this.n && d < r || d < 14 || d < eye && dx * Math.sin(m.h) + dz * Math.cos(m.h) > d * .3) return false; } return true; }
  close() { this.room.close(); }

  // ------------------------------------------------------------ telling the others
  id(e) { if (e === G.player.p) return this.n * ONE; if (!e.nid) e.nid = this.n * ONE + ++this.ctr; if (!e.ghost && !this.mine.has(e.nid)) this.mine.set(e.nid, e); return e.nid; }
  near(x, z, r, msg) { const s = JSON.stringify(msg); for (const m of this.mates.values()) if (m.at && Math.hypot(m.x - x, m.z - z) < r) this.room.send(m.n, s); }
  _holds(e, msg) { const s = JSON.stringify(msg); for (const [n, K] of this.known) if (K.has(e.nid)) this.room.send(n, s); }
  _look(c) { return { d: c.dn ? [...c.dn].map(r2) : 0, p: c.parts || 0, k: c.dents || 0, j: c.jar ? c.jar.map(r2) : 0, f: c.flat ? c.flat.map(r2) : 0, h: c.holes ? [...c.holes] : 0, c: [...c.tint].map(r3) }; }
  _car(c) { const L = this._look(c); c.lookS = JSON.stringify(L); return { t: 'car', i: this.id(c), y: c.type, x: r2(c.x), e: r2(c.y), z: r2(c.z), h: r3(wrap(c.h)), L, q: c.parkedId || 0, s: c.site !== undefined ? 1 : 0, u: c.driver ? [...c.driver].slice(0, 3).map(r2) : 0, D: c.dead ? 1 : 0 }; }
  _man(p) { return { t: 'man', i: this.id(p), a: p.av.name, k: p.kind, s: r3(p.seed), o: p.tone, c: r3(p.scale), w: p.walk, r: p.rest, x: r2(p.x), e: r2(p.y), z: r2(p.z), h: r3(wrap(p.h)), l: p.title || 0, v: p.cart ? cartKey(p.cart) : 0, f: p.foe ? 1 : 0, g: p.hp <= 0 ? 1 : 0, pl: p.plaza ? 1 : 0 }; }
  _range(c) { return c === G.player.car || c.wing?.air ? 1100 : FAR.car; }
  /** Every so often: who needs to hear about what. */
  _interest() {
    for (const m of this.mates.values()) { if (!m.at) continue; const K = this.known.get(m.n), drop = []; const look = (e, r, say) => { const d = Math.hypot(e.x - m.x, e.z - m.z), has = e.nid && K.has(e.nid); if (!has && d < r) { this.room.send(m.n, say(e)); K.set(e.nid, 0); if (e.S === undefined && e.down) this.room.send(m.n, { t: 'kd', i: e.nid, T: r3(this.T), x: Math.sin(e.h), z: Math.cos(e.h), v: .4, u: 0 }); } else if (has && d > r * SLACK) { K.delete(e.nid); drop.push(e.nid); } };
      for (const c of G.fleet.cars) if (!c.ghost && !c.gone) look(c, this._range(c), (e) => this._car(e)); for (const p of G.people.list) if (!p.ghost && p !== G.player.p && own(p)) look(p, FAR.man, (e) => this._man(e)); if (drop.length) this.room.send(m.n, { t: 'drop', L: drop }); }
    for (const c of G.fleet.cars) if (!c.ghost && c.nid && this.mine.has(c.nid) && (c.dn || c.parts || c.jar || c.flat || c.holes || c.lookS)) { const L = this._look(c), s = JSON.stringify(L); if (s !== c.lookS) { c.lookS = s; this._holds(c, { t: 'look', i: c.nid, L }); } }
    const taken = G.fleet.taken; if (taken.size !== this.tk) { this.tk = taken.size; const L = []; for (const id of taken) if (!this.took.has(id)) { this.took.add(id); L.push(id); } if (L.length) this.room.all({ t: 'took', L }); }
    const pk = G.arms.packs.map((k) => { if (k.car && !k.car.gone) { const [x, z] = k.car.point(k.lx, k.lz); return [r2(x), r2(k.y), r2(z), r2(k.h)]; } return [r2(k.x), r2(k.y), r2(k.z), r2(k.h)]; }), ps = JSON.stringify(pk); if (ps !== (this.pk || '[]')) { this.pk = ps; this.room.all({ t: 'packs', L: pk }); }
  }
  _world() {
    const v = G.view, W = G.sky_; this.room.all({ t: 'world', T: r3(this.T), h: G.hour, d: G.day, c: r3(v.cloud), r: r3(G.rain), w: r3(v.wet), W: [r3(W.cloud), r3(W.rain), W.kind], f: r3(G.fleet.time), P: this.pvp ? 1 : 0, C: this.cheats ? 1 : 0, F: [...G.people.av.values()].filter((a) => a.live && !a.retire && !a.keep && G.people.pool.includes(a.name)).map((a) => a.name) });
  }
  /** One car, forty bytes. */
  _putCar(D, o, c) {
    const P = G.player, rail = c.mode === 'rail', v = rail ? c.v || 0 : 0, vx = rail ? c.fx * v : c.vx, vz = rail ? c.fz * v : c.vz, T = this.T; if (rail) { const dt = T - (c.nt || 0); if (dt > .04) { c.nyr = dt < .6 ? clamp(wrap(c.h - c.nh) / dt, -2, 2) : 0; c.nh = c.h; c.nt = T; } }
    D.setUint32(o, c.nid); D.setFloat32(o + 4, c.x); D.setFloat32(o + 8, c.y); D.setFloat32(o + 12, c.z); D.setInt16(o + 16, i16(wrap(c.h) * 1e4)); D.setInt16(o + 18, i16(wrap(c.pitch) * 1e4)); D.setInt16(o + 20, i16(wrap(c.roll) * 1e4)); D.setInt16(o + 22, i16(vx * 100)); D.setInt16(o + 24, i16(vz * 100)); D.setInt16(o + 26, i16((c.wing?.air ? c.wing.v || 0 : 0) * 100)); D.setInt16(o + 28, i16((rail ? c.nyr || 0 : c.yr) * 1000)); D.setInt8(o + 30, i8(c.steer * 100));
    const L = c.light; D.setUint8(o + 31, (c.dead ? 1 : 0) | (c.burn > 0 && !c.dead ? 2 : 0) | (c.driver || c.real ? 4 : 0) | (L[1] > 0 ? 8 : 0) | (L[3] === 1 ? 16 : 0) | (c === P.car && P.horn ? 32 : 0) | (rail ? 0 : 64) | (c.wing?.air ? 128 : 0)); D.setUint8(o + 32, (L[2] === 0 ? 0 : L[2] === .5 ? 1 : L[2] === 1 ? 2 : 3) | (L[3] === 2 ? 4 : 0) | (c.sink > .1 ? 8 : 0)); D.setUint8(o + 33, clamp(Math.ceil(c.hp / c.S.hp * 200), 0, 255)); D.setUint8(o + 34, clamp(Math.round((c.rot || 0) * 200), 0, 255)); D.setUint8(o + 35, clamp(Math.round((c.gas || 0) * 200), 0, 255)); D.setInt8(o + 36, i8((c.lean || 0) * 80)); D.setInt8(o + 37, i8((c.fork || 0) * 80)); D.setUint8(o + 38, clamp(Math.round(c.wing?.high || 0), 0, 255)); D.setUint8(o + 39, 0);
  }
  _sigCar(c) { return (c.dead ? 1 : 0) + (c.burn > 0 ? 2 : 0) + (c.driver || c.real ? 4 : 0) + (c.light[1] > 0 ? 8 : 0) + c.light[2] * 32 + c.light[3] * 256 + (c === G.player.car && G.player.horn ? 2048 : 0); }
  /** What somebody has in their hand, whether it is up, and how steeply it points. */
  _armOf(p) { if (p === G.player.p) { const P = G.player; return [ARM.indexOf(P.arm), P.aiming ? 1 : 0, P.reloading ? 1 : 0, -P.pitch]; } if (p.gunner) return [ARM.indexOf(p.gunner.kind), p.up > .2 ? 1 : 0, 0, 0]; if (p.kind === 'cop' && p.up > .2) return [ARM.indexOf('pistol'), 1, 0, p.aim || 0]; return [0, 0, 0, 0]; }
  _codes(g) { const k = '_c' + g; if (!this[k]) { const L = Object.keys(G.people.rigs[g].clips).slice(0, 254); this[k] = { L, m: new Map(L.map((n, i) => [n, i + 1])) }; } return this[k]; }
  _putMan(D, o, p) {
    const me = p === G.player.p, P = G.player, J = me && G.air.jump_, C = this._codes(p.g).m, A = this._armOf(p), s = p.seat && p.seat.mode !== 'out' ? p.seat : null, c = me ? P.car : s?.c, k = me && P.guest ? P.guest.k : s ? s.k : 0; let nid = 0; if (c && !c.gone && (!me || P.car || s)) nid = this.id(c); const vx = J ? J.vx : p.vx, vz = J ? J.vz : p.vz, vy = J ? J.vy : me && P.hop > 0 ? P.hv : 0;
    D.setUint32(o, this.id(p)); D.setFloat32(o + 4, p.x); D.setFloat32(o + 8, p.y); D.setFloat32(o + 12, p.z); D.setInt16(o + 16, i16(wrap(p.h) * 1e4)); D.setInt16(o + 18, i16(vx * 100)); D.setInt16(o + 20, i16(vz * 100)); D.setInt16(o + 22, i16(vy * 100)); D.setUint8(o + 24, Math.max(0, STATES.indexOf(p.state))); D.setUint8(o + 25, clamp(Math.ceil(p.hp / p.max * 200), 0, 255)); D.setUint8(o + 26, C.get(p.idle) || 0); D.setUint8(o + 27, p.over && p.owT ? C.get(p.over.name) || 0 : 0);
    D.setUint8(o + 28, (p.back ? 1 : 0) | (p.overFrom === 2 ? 2 : 0) | (A[1] ? 4 : 0) | (A[2] ? 8 : 0) | (me && P.hop > 0 ? 16 : 0) | (p.hide && !me ? 32 : 0) | (p.bench ? 64 : 0) | (me && (P.jp.wind > 0 || P.hop > 0) ? 128 : 0)); D.setUint8(o + 29, A[0]); D.setInt8(o + 30, i8(A[3] * 60)); D.setUint8(o + 31, J ? (J.open ? 3 : p.pack ? 2 : 1) : 0); D.setUint32(o + 32, nid); D.setUint8(o + 36, k); D.setInt8(o + 37, i8(wrap(p.pitch) * 40)); D.setInt8(o + 38, i8((J ? J.b || 0 : 0) * 100)); D.setUint8(o + 39, J?.open ? Math.round(J.open * 200) : 0);
  }
  _sigMan(p) { const A = this._armOf(p); return `${p.state}|${p.idle || ''}|${p.over && p.owT ? p.over.name : ''}|${A[0]}${A[1]}${A[2]}|${p.seat ? p.seat.k + p.seat.mode : ''}|${p.hide ? 1 : 0}`; }
  _send() {
    const T = this.T, P = G.player, cars = [], men = []; for (const c of G.fleet.cars) if (!c.ghost && c.nid && this.mine.has(c.nid)) { const s = this._sigCar(c); if (s !== c.sig_) { c.sig_ = s; c.sigT = T; } cars.push(c); } for (const p of G.people.list) if (!p.ghost && p.nid && p !== P.p && this.mine.has(p.nid)) { const s = this._sigMan(p); if (s !== p.sig_) { p.sig_ = s; p.sigT = T; } men.push(p); }
    const me = P.p; const s0 = this._sigMan(me) + (P.car ? P.car.nid : 0); if (s0 !== me.sig_) { me.sig_ = s0; me.sigT = T; }
    for (const m of this.mates.values()) {
      const K = this.known.get(m.n), A = [], B = [], due = (e, last, d, v) => { const still = v < .05, near = d < 50 ? STEP : d < 130 ? .13 : .26; return T - last >= (still && T - (e.sigT || 0) > .3 ? 1.1 : near) - .01; };
      for (const c of cars) { const last = K.get(c.nid); if (last === undefined) continue; const d = Math.hypot(c.x - m.x, c.z - m.z); if (c === P.car ? T - last >= (d < 300 ? STEP : .2) - .01 : due(c, last, d, c.mode === 'rail' ? c.v : c.speed + Math.abs(c.yr))) { K.set(c.nid, T); A.push(c); } } for (const p of men) { const last = K.get(p.nid); if (last !== undefined && due(p, last, Math.hypot(p.x - m.x, p.z - m.z) * 1.6, p.speed + (p.state === 'air' ? 1 : 0))) { K.set(p.nid, T); B.push(p); } }
      const d = Math.hypot(P.x - m.x, P.z - m.z); if (T - (m.told || 0) >= (d < 300 || !m.at ? STEP : .3) - .01) { m.told = T; B.unshift(me); } this._pack(m.n, 1, A, T); this._pack(m.n, 2, B, T);
    }
  }
  _pack(n, kind, L, T) { for (let i = 0; i < L.length; i += FULL) { const k = Math.min(FULL, L.length - i), b = new ArrayBuffer(HEAD + k * REC), D = new DataView(b); D.setUint8(0, kind); D.setUint8(1, 1); D.setUint16(2, k); D.setFloat64(4, T); for (let j = 0; j < k; j++) if (kind === 1) this._putCar(D, HEAD + j * REC, L[i + j]); else this._putMan(D, HEAD + j * REC, L[i + j]); this.stats.out += b.byteLength; this.room.fast(n, b); } }

  // ------------------------------------------------------------ hearing from them
  _data(n, b) {
    const D = new DataView(b); if (b.byteLength < HEAD || !this.live) return; const kind = D.getUint8(0), k = D.getUint16(2), t = D.getFloat64(4), T = this.T; if (D.getUint8(1) !== 1 || kind !== 1 && kind !== 2 || b.byteLength !== HEAD + k * REC || !Number.isFinite(t) || Math.abs(t - T) > 20 && this.synced) return; this.stats.in += b.byteLength; const miss = [];
    for (let j = 0; j < k; j++) {
      const o = HEAD + j * REC, i = D.getUint32(o), x = D.getFloat32(o + 4), y = D.getFloat32(o + 8), z = D.getFloat32(o + 12); if (!(Math.abs(x) < 30000 && Math.abs(z) < 30000 && y > -60 && y < 3000)) continue; const q = { t, x, y, z, h: D.getInt16(o + 16) / 1e4 };
      if (kind === 1) { q.p = D.getInt16(o + 18) / 1e4; q.r = D.getInt16(o + 20) / 1e4; q.vx = D.getInt16(o + 22) / 100; q.vz = D.getInt16(o + 24) / 100; q.vy = D.getInt16(o + 26) / 100; q.yr = D.getInt16(o + 28) / 1000; q.st = D.getInt8(o + 30) / 100; q.f = D.getUint8(o + 31); q.g = D.getUint8(o + 32); q.hp = D.getUint8(o + 33) / 200; q.rot = D.getUint8(o + 34) / 200; q.gas = D.getUint8(o + 35) / 200; q.lean = D.getInt8(o + 36) / 80; q.fork = D.getInt8(o + 37) / 80; q.high = D.getUint8(o + 38); }
      else { q.vx = D.getInt16(o + 18) / 100; q.vz = D.getInt16(o + 20) / 100; q.vy = D.getInt16(o + 22) / 100; q.yr = 0; q.st = STATES[D.getUint8(o + 24)] || 'idle'; q.hp = D.getUint8(o + 25) / 200; q.idle = D.getUint8(o + 26); q.over = D.getUint8(o + 27); q.f = D.getUint8(o + 28); q.arm = ARM[D.getUint8(o + 29)] || 'fists'; q.ap = D.getInt8(o + 30) / 60; q.fall = D.getUint8(o + 31); q.seat = D.getUint32(o + 32); q.k = clamp(D.getUint8(o + 36), 0, 3); q.tip = D.getInt8(o + 37) / 40; q.bank = D.getInt8(o + 38) / 100; q.open = D.getUint8(o + 39) / 200; if (i === n * ONE) { const m = this.mates.get(n); if (m && t > m.at) { m.at = t; m.x = x; m.y = y; m.z = z; m.h = q.h; m.car = !!q.seat; } } }
      const e = this.ents.get(i); if (!e) { if (i !== n * ONE && !this.mine.has(i) && !this.refused.has(i)) miss.push(i); continue; } if (e.ghost !== n || (e.S ? 1 : 2) !== kind || e.net && t <= e.net.t) continue; this._place(e, q, T);
    }
    if (miss.length) { const L = miss.filter((i) => { if (this.coming.has(i) || (this.wants.get(i) || -9) > T - 1.5) return false; this.wants.set(i, T); return true; }); if (this.wants.size > 600) this.wants.clear(); if (L.length) this.room.send(n, { t: 'what', L }); }
  }
  /** Where a ghost should be by now. */
  _guess(q, T, o) { const a = clamp(T - q.t, 0, .55), w = q.yr * a, c = Math.cos(w / 2), s = Math.sin(w / 2); o.x = q.x + (q.vx * c + q.vz * s) * a; o.z = q.z + (q.vz * c - q.vx * s) * a; o.y = q.y + q.vy * a; o.h = q.h + w; return o; }
  /** Take in a new report without a visible jump: whatever we had wrong fades away over a fifth of a second. */
  _place(e, q, T) { const G_ = this._guess(q, T, O1), E = e.err || (e.err = { x: 0, y: 0, z: 0, h: 0 }), first = !e.net; e.net = q; e.heard = T; if (first || Math.hypot(e.x - G_.x, e.z - G_.z) > 7 + Math.hypot(q.vx, q.vz) * .5 || Math.abs(e.y - G_.y) > 4 + Math.abs(q.vy) * .3) { E.x = E.y = E.z = E.h = 0; if (!e.down) { e.x = G_.x; e.y = G_.y; e.z = G_.z; e.h = G_.h; } } else { E.x = e.x - G_.x; E.y = e.y - G_.y; E.z = e.z - G_.z; E.h = wrap(e.h - G_.h); } }
  _follow(e, dt, k) { const g = this._guess(e.net, this.T, O1), E = e.err, f = Math.exp(-k * dt); E.x *= f; E.y *= f; E.z *= f; E.h *= f; e.x = g.x + E.x; e.y = g.y + E.y; e.z = g.z + E.z; return wrap(g.h + E.h); }

  /** A frame in the life of somebody else's car. */
  car(c, dt) {
    const q = c.net; if (this.T - c.heard > 6 && !(c.ghost && this.mates.get(c.ghost)?.quiet)) { this._bin(c); return; } if (!q) return; const v0 = c.fwd; c.h = this._follow(c, dt, 7); c.vx = q.vx; c.vz = q.vz; c.yr = q.yr; c.pitch = damp(c.pitch, q.p, 12, dt); c.roll = damp(c.roll, q.r, 12, dt); c.steer = damp(c.steer, q.st, 12, dt); const f = c.fwd; c.v = f; c.acc = damp(c.acc || 0, (f - v0) / Math.max(dt, .001), 6, dt); c.spin += f * dt / c.V.r; c.asleep = 0; const F = q.f, L = c.light;
    c.loose_ = !!(F & 64); c.sirens = !!(F & 16); c.horn_ = !!(F & 32); L[1] = F & 8 ? 1 : 0; L[2] = [0, .5, 1, 2][q.g & 3]; L[3] = F & 16 ? 1 : q.g & 4 ? 2 : 0; c.rot = q.rot; c.gas = q.gas; c.lean = q.lean; c.fork = q.fork; if (F & 128 || c.V.craft && c.wing) { const W = c.wing || (c.wing = { up: 0 }); W.air = !!(F & 128); W.v = q.vy; W.high = q.high > 254 ? 300 : q.high; } else if (c.wing && !c.V.craft) c.wing = null;
    if (F & 1) { if (!c.dead) this._wreck(c); } else { c.burn = F & 2 ? 5 : 0; c.hp = Math.max(1, q.hp * c.S.hp); if (F & 4) { if (!c.driver) c.setDriver(true, c.col_ || null); } else if (c.driver) c.setDriver(false); } if (c.sinking = !!(q.g & 8)) c.spin -= f * dt / c.V.r; if (c.horn_ && c.d < 90 && (c.hornT = (c.hornT || 0) - dt) < 0) { c.hornT = .35; G.audio.honk(c, .38); }
  }
  _wreck(c) { c.dead = true; c.burn = 0; c.hp = 0; c.deadT = 0; c.driver = null; c.light.fill(0); c.tint[3] = Math.floor(c.tint[3]) + .98; wreck(c); }
  /** A frame in the life of somebody else's person. */
  person(p, dt) {
    const s = p.net, T = this.T, P = G.people; if (!p.mate && T - p.heard > 7) { this._bin(p); return; } if (!s) { p.hide = !!p.mate; p.stop(); p.speed = 0; return; } p.hitT = Math.max(0, (p.hitT || 0) - dt); if (p.flinch > 0) p.flinch -= dt; p.stop(); if (!(p.down && p.hp <= 0)) p.hp = s.hp * p.max;
    if (s.seat && !p.down) { const c = this.ents.get(s.seat) || this.mine.get(s.seat); p.arm_ = null; if (!c || c.gone || c.dead) { if (p.seat) this._up(p); p.hide = true; this._follow(p, dt, 12); return; } if (p.doll || p.froz) { p.doll = p.froz = null; p.pose = null; p.state = 'idle'; } if (p.air || p.fell_) { this._landed(p); p.air = null; } const k = c.V.seats ? seatFor(c, s.k) : s.k; if (p.in_ !== c || p.k_ !== k) { if (p.seat) rise(p); if (p.in_ && p.in_.pilot === p.mate) p.in_.pilot = 0; sitIn(p, c, k); p.in_ = c; p.k_ = k; if (p.d < 40) G.audio.door(c.x, c.z); } if (p.mate && !k) c.pilot = p.mate; if (p.seat) { ride(p, dt); p.hide = false; } else { p.hide = true; p.x = c.x; p.y = c.y; p.z = c.z; } p.vx = p.vz = p.speed = 0; p.state = 'idle'; return; }
    if (p.in_) this._up(p); if (p.seat) rise(p); const flat = s.st === 'air' || s.st === 'down', fresh = s.t > (p.kdT ?? -9) + .15;
    if (flat && !p.down && p.state !== 'rise' && fresh && (p.flatT = (p.flatT || 0) + dt) > .35) { p.flatT = 0; P.knock(p, Math.sin(p.h), Math.cos(p.h), .5, 0); } else if (!flat) p.flatT = 0;
    if (p.down) { if (p.state === 'down') p.t = 9; P._fallen(p, dt); if (p.state === 'down') p.t = 9; if (fresh && T - (p.kdT ?? -9) > .3) { const ex = s.x - p.x, ez = s.z - p.z, d = Math.hypot(ex, ez); if (d > .08) { const k = d > 25 ? 1 : Math.min(1, (.5 + d * 3.2) * dt / d), D = p.doll; p.x += ex * k; p.z += ez * k; if (D) { D.x += ex * k; D.z += ez * k; } } } if (!flat && fresh && s.hp > 0) { p.hp = s.hp * p.max; if (p.doll) P._getUp(p); else { p.state = 'rise'; p.t = 1.25; } } return; }
    if (p.state === 'rise') { p.t -= dt; p.vx = p.vz = p.speed = 0; if (p.froz) { const u = 1 - p.t / 1.7, a = 1 - Math.min(1, Math.max(0, u / .6)); p.froz.w = a * a * (3 - 2 * a); if (u > .56) p.pose = null; } else { p.pitch = damp(p.pitch, 0, 5, dt); p.limp = damp(p.limp, 0, 4, dt); } if (p.t <= 0) { p.froz = null; p.pose = null; p.pitch = p.limp = p.dip = 0; p.state = 'idle'; const g = this._guess(s, T, O1); p.err = { x: p.x - g.x, y: 0, z: p.z - g.z, h: wrap(p.h - g.h) }; } return; }
    const h = this._follow(p, dt, 8); p.h = p.mate ? h : dampAngle(p.h, h, 11, dt); p.vx = s.vx; p.vz = s.vz; const v = Math.hypot(s.vx, s.vz); p.speed = s.fall || v < .04 ? 0 : v; p.back = !!(s.f & 1); p.hide = !!(s.f & 32); p.state = s.st; if (p.pose && !p.froz) p.pose = null; const L = this._codes(p.g).L; p.idle = s.idle ? L[s.idle - 1] || null : null; if (s.over !== (p.ovc || 0)) { p.ovc = s.over; p.gesture(s.over ? L[s.over - 1] : null, 9999, s.f & 2 ? 2 : 3); }
    if (s.f & 64) { const S = p.scale; p.hips = [0, .605 / S, -.13, 1]; p.toeL = [.11, .085, .30, 1, 0]; p.toeR = [-.11, .085, .30, 1, 0]; p.bench_ = true; } else if (p.bench_) { p.bench_ = false; p.hips = p.toeL = p.toeR = null; }
    if (s.fall) { p.y = Math.max(p.y, G.city.ground(p.x, p.z, p.y) - .3); p.hopY = 0; this._sky(p, s, dt); } else { if (p.fell_) this._landed(p); if (p.mate) this._arms(p, s, dt); else this._aims(p, s, dt); } p.arm_ = s.arm;
  }
  _up(p) { if (p.in_?.pilot === p.mate) p.in_.pilot = 0; if (p.seat) rise(p); if (p.in_ && p.d < 40) G.audio.door(p.in_.x, p.in_.z); p.in_ = null; p.hide = false; if (p.net) { const g = this._guess(p.net, this.T, O1); p.x = g.x; p.y = g.y; p.z = g.z; p.err = { x: 0, y: 0, z: 0, h: 0 }; } }
  /** What another player's arms are doing: the same moves as our own. */
  _arms(p, s, dt) {
    const A = ARMS[s.arm], S = p.swing_, J = p.jp, aim = !!(s.f & 4), re = !!(s.f & 8), hop = !!(s.f & 16); p.twist = p.bend = p.hipY = p.lunge = 0; p.reachR = p.reachL = p.holdR = p.holdL = null; p.grip = s.arm === 'bar' ? 1 : s.arm === 'fists' ? 0 : 4;
    if (aim || re) { p.aimK = damp(p.aimK || 0, aim ? 1 : .9, 14, dt); p.bend = -s.ap * .35 * p.aimK; p.reT = re ? (p.reT || 0) + dt : 0; if (aim || !A.reload) level(p, s.ap, p.aimK, 0, s.arm === 'pistol' ? 0 : 1); else reload(p, Math.min(1, p.reT / A.reload), p.aimK); } else { p.reT = 0; p.aimK = damp(p.aimK || 0, 0, 12, dt); if (S) { S.t += dt; const u = S.t / S.d; if (s.arm === 'bar') club(p, Math.min(1, u)); else { p.upK = damp(p.upK || 0, 1, 26, dt); box(p, Math.min(1, u), S.side, p.upK); } if (u >= 1) { p.swing_ = null; p.guard = 1.2; } } else if (s.arm === 'fists' && (p.upK || 0) > .02) { p.guard = (p.guard || 0) - dt; p.upK = damp(p.upK, p.guard > .3 ? 1 : 0, 9, dt); box(p, -1, 1, p.upK); } }
    // a jump is played back here from take-off to landing; following it report by report would jerk the legs about
    const g = G.city.ground(p.x, p.z, p.y); if (hop && !p.hop_) { p.hv = J.v0 = s.vy > 4.2 ? 9 : 3.9; p.hopY = .01; J.wind = 0; J.run = clamp((p.speed - 1.6) / 1.6, 0, 1); const K = p.ankles || [0, 0, 0, 0], up = K[0] - K[2]; J.lead = (Math.abs(up) > .05 ? up : K[1] - K[3]) > 0 ? 'L' : 'R'; } p.hop_ = hop; if (!(p.hopY > 0)) J.wind = s.f & 128 && !hop ? .1 : Math.max(0, J.wind - dt);
    if (p.hopY > 0) { p.hv -= 11.5 * dt; p.hopY = Math.max(0, p.hopY + p.hv * dt); if (p.hopY <= 0) { J.land = 0; J.hard = clamp(-p.hv * (p.speed > 2 ? .09 : .21), .2, 1); if (p.d < 40) G.audio.step(p.x, p.z, false, G.rain); } } p.y = hop && !(p.hopY > 0) && p.y > g + .3 ? p.y : g + (p.hopY || 0); p.leap = p.hopY > .02; J.u = p.hopY > 0 ? p.hv / J.v0 : null; vault(p, J, dt);
  }
  _aims(p, s, dt) { const aim = !!(s.f & 4); if (aim) { p.up = Math.min(1, (p.up || 0) + dt * 2.8); level(p, s.ap, p.up, 0, s.arm === 'pistol' ? 0 : 1); } else if (p.up > 0) { p.up = Math.max(0, p.up - dt * 3); for (const r of [p.reachR, p.reachL]) if (r) r[3] = p.up; for (const r of [p.holdR, p.holdL]) if (r) r[6] = p.up; if (!p.up) lower(p); } }
  /** Falling, diving or hanging under a parachute. */
  _sky(p, s, dt) {
    if (!p.fell_) { p.fell_ = { t: 0, f: 0 }; p.twist = p.bend = p.hipY = p.lunge = 0; p.reachR = p.reachL = p.holdR = p.holdL = null; } const J = p.fell_; J.t += dt; p.leap = true; const open = s.fall === 3, has = s.fall > 1, w = .5 + .5 * Math.sin(J.t * (open ? 1.5 : 2.3)); let want; if (open) want = { hangA: w, hangB: 1 - w }; else if (has) { J.f = damp(J.f, s.tip > 1.7 ? 1 : 0, 4, dt); const on = clamp((J.t - .35) / 1.1, 0, 1); want = { diveA: w * on * (1 - J.f), diveB: (1 - w) * on * (1 - J.f), dart: on * J.f, top: 1 - on }; } else { const q = Math.sin(J.t * 6.6), e = Math.min(1, J.t / .3); want = { flailL: Math.max(0, q) ** 1.3 * e, flailR: Math.max(0, -q) ** 1.3 * e, flailX: (1 - Math.abs(q)) * e, top: 1 - e }; }
    strike(p, want, open ? 6 : has ? 7 : 13, dt); p.pitch = wrap(p.pitch + wrap(s.tip - p.pitch) * (1 - Math.exp(-9 * dt))); p.lnR = damp(p.lnR || 0, s.bank, 6, dt); p.pack = has; p.open_ = open ? s.open : 0;
  }
  _landed(p) { p.fell_ = null; p.leap = p.pack = false; p.pitch = 0; p.lnR = 0; p.open_ = 0; if (p.jp) { p.jp.land = 0; p.jp.hard = .6; } }

  // ------------------------------------------------------------ messages
  _text(n, m) {
    const T = this.T, F = G.fleet, P = G.people; if (!this.live && !['ping', 'pong', 'world', 'took'].includes(m.t)) return;
    switch (m.t) {
      case 'ping': this.room.send(n, { t: 'pong', a: m.a, b: this.T }); break;
      case 'pong': { if (n !== this.room.first) break; const t = this.now(), r = t - num(m.a, 0, 1e9, t - 9), o = num(m.b, -1e9, 1e9) + r / 2 - t; if (r < this.rtt * 1.15 || !this.synced) { this.rtt = Math.min(this.rtt, r); this.off = !this.synced || Math.abs(o - this.off) > .25 ? o : this.off + (o - this.off) * .4; this.synced = true; } this.rtt *= 1.03; break; }
      case 'world': if (n === this.room.first) this._sync(m); break;
      case 'car': this._gotCar(n, m); break; case 'man': this._gotMan(n, m); break;
      case 'drop': for (const i of (m.L || []).slice(0, 800)) { const e = this.ents.get(i); if (e && e.ghost === n && !e.mate) this._bin(e); this.refused.delete(i); } break;
      case 'look': { const c = this.ents.get(m.i); if (c?.S && c.ghost === n) this._dress(c, m.L); break; }
      case 'what': { const K = this.known.get(n); for (const i of (m.L || []).slice(0, 200)) { const e = this.mine.get(i); if (e && !e.gone && K.has(i)) this.room.send(n, e.S ? this._car(e) : this._man(e)); else { K.delete(i); this.room.send(n, { t: 'drop', L: [i] }); } } break; }
      case 'kd': { const p = this.ents.get(m.i); if (!p || p.S || p.ghost !== n) break; if (p.seat) this._up(p); const soon = p.down && T - (p.kdT ?? -9) < 1.2; p.kdT = num(m.T, 0, 1e9, T); if (!soon && !p.off) P.knock(p, V(m.x), V(m.z), num(m.v, 0, 20, 1), num(m.u, 0, 3)); break; }
      case 'hurt': this._gotHurt(n, m); break;
      case 'did': { const p = this.ents.get(m.i); if (!p || p.S || p.ghost !== n) break; if (m.w === 'died') { p.hp = 0; bus.emit('died', p, G.player.p); } else bus.emit('ko', p, G.player.p); break; }
      case 'hit': { const c = this.mine.get(m.i), by = this.mates.get(n)?.p; if (!c?.S || c.gone || !by || c === G.player.car && !this.pvp) break; G.strike({ kind: 'car', who: c, x: X(m.x), y: Y(m.y), z: X(m.z) }, { x: V(m.d?.[0], 1), y: V(m.d?.[1], 1), z: V(m.d?.[2], 1) }, num(m.g, 0, 200), by); break; }
      case 'harm': { const c = this.mine.get(m.i); if (c?.S && !c.gone && !(c === G.player.car && !this.pvp)) c.damage(num(m.d, 0, 1000), false); break; }
      case 'bump': this._gotBump(n, m); break;
      case 'bang': { const c = this.ents.get(m.i); if (c?.S && c.ghost === n && !c.banged) { c.banged = true; if (!c.dead) this._wreck(c); bus.emit('explode', c); } break; }
      case 'blast': { const p = this.mates.get(n)?.p; G.blast(X(m.x), Y(m.y), X(m.z), m.m && p || null, num(m.r, 1, 12, 9), num(m.k, .1, 1.5, 1), true); break; }
      case 'fire': G.arms.blaze(X(m.x), X(m.z), this.mates.get(n)?.p || null, num(m.r, .5, 6, 3), num(m.d, 0, 15, 8), true); break;
      case 'toss': if (m.k === 'bottle' || m.k === 'charge') G.arms.shots.push({ kind: m.k, x: X(m.x), y: Y(m.y), z: X(m.z), vx: V(m.a, 40), vy: V(m.b, 40), vz: V(m.c, 40), t: 0, h: V(m.h, 7), ghost: true }); break;
      case 'packs': { const q = this.mates.get(n); if (q) q.packs = (m.L || []).slice(0, 30).map((k) => [X(k[0]), Y(k[1]), X(k[2]), V(k[3], 99)]); break; }
      case 'sw': { const p = this.mates.get(n)?.p; if (p) { p.swing_ = { t: 0, d: num(m.d, .1, 1.5, .4), side: m.s < 0 ? -1 : 1 }; if (p.d < 40) G.audio.swish(p.x, p.z); } break; }
      case 'fx': for (const e of (m.L || []).slice(0, 60)) this._fx(e); break;
      case 'scare': this.hush = true; try { P.scare(X(m.x), X(m.z), num(m.r, 0, 130), m.l > 1 ? 2 : 1); } finally { this.hush = false; } break;
      case 'flee': { const p = this.mine.get(m.i); if (p && !p.S && !p.gone && p.kind === 'crowd' && !p.down) P.flee(p, X(m.x), X(m.z), num(m.d, 0, 20, 8)); break; }
      case 'took': for (const id of (m.L || []).slice(0, 20000)) if (Number.isFinite(id)) this._gone(id); break;
      case 'smash': this.hush = true; try { G.street.near(X(m.x), X(m.z), .4, (s) => { if (s[4] === 'gone' || Math.hypot(s[0] - m.x, s[1] - m.z) > .3) return; bus.emit('smash', s, null, num(m.v, 0, 60, 5)); s[4] = 'gone'; }); } finally { this.hush = false; } break;
      case 'claim': { const e = this.mine.get(m.i), P_ = G.player; if (e && !e.gone && (e.S ? e !== P_.car && e !== P_.entering?.c && !e.dead : e.kind === 'crowd' && !e.seat && !e.down && !e.calling && e.state !== 'talk' && G.talk.busy?.p !== e)) this._give(e, n); else this.room.send(n, { t: 'nope', i: m.i }); break; }
      case 'nope': { const a = this.asks.get(m.i); this.asks.delete(m.i); if (a && !a.quiet) G.ui.toast('Someone else has that one'); break; }
      case 'give': { const D = m.D; if (!D || typeof D !== 'object') break; if (D.t === 'car') this._gotCar(n, D); else if (D.t === 'man') this._gotMan(n, D); const e = this.ents.get(D.i), a = this.asks.get(D.i); this.asks.delete(D.i); if (e && e.ghost === n && !e.mate) { this._adopt(e, !!a); a?.then?.(e); } break; }
      case 'out': { const q = this.mates.get(n), k = m.by === this.n ? 'You' : this.mates.get(m.by)?.name; if (q) G.ui.notice(k ? `${k} knocked out ${q.name}` : `${q.name} is out cold`, 'soft'); break; }
    }
  }
  _fx(e) {
    if (!Array.isArray(e)) return; const k = e[0], P = G.player; if (k === 's') this._shot({ x: X(e[1]), y: Y(e[2]), z: X(e[3]) }, { x: X(e[4]), y: Y(e[5]), z: X(e[6]) }, ['body', 'wall', 'ground', 'car', 'none'].includes(e[7]) ? e[7] : 'none'); else if (k === 'g') this._gun(X(e[1]), X(e[2]), num(e[3], .4, 2, 1)); else if (k === 'h') { const c = this.ents.get(e[3]); if (c?.S && c.d < 120) G.audio.honk(c); }
    else if (k === 'c') { const x = X(e[1]), y = Y(e[2]), z = X(e[3]), v = num(e[4], 0, 60); if (Math.hypot(x - P.x, z - P.z) > 160 || this.hitAt && this.T - this.hitAt[2] < .6 && Math.hypot(x - this.hitAt[0], z - this.hitAt[1]) < 9) return; G.audio.crash(v, x, z); G.fx.burst('spark', clamp(v * 1.4, 1, 18) | 0, x, y, z, 2 + v * .4, 1); if (v > 5) G.fx.burst('glass', clamp(v, 1, 14) | 0, x, y + .4, z, 2 + v * .25, 1.5); }
  }
  /** Time, weather, traffic lights and the faces in the crowd come from the host. */
  _sync(m) {
    const v = G.view, W = G.sky_, late = clamp(this.T - num(m.T, 0, 1e9, this.T), 0, 3); this.pvp = !!m.P; this.cheats = !!m.C; const h = num(m.h, 0, 24, G.hour); if (!this.set || Math.abs(wrap((h - G.hour) / 12 * Math.PI)) > .003) G.hour = h; G.day = num(m.d, 0, 1e6, G.day) | 0; const w = m.W || []; W.cloud = num(w[0], 0, 1, W.cloud); W.rain = num(w[1], 0, 1); W.kind = ['clear', 'cloudy', 'rain'].includes(w[2]) ? w[2] : 'clear'; W.t = 1e9; if (!this.set) { v.cloud = num(m.c, 0, 1, v.cloud); G.rain = num(m.r, 0, 1); v.wet = num(m.w, 0, 1); }
    const f = num(m.f, 0, 1e8) + late; if (Math.abs(f - G.fleet.time) > .15) G.fleet.time = f; if (!this.cheats && G.cheats?.on.size) for (const id of [...G.cheats.on]) G.cheats.toggle(id); this.set = true; const P = G.people, L = (Array.isArray(m.F) ? m.F : []).filter((q) => typeof q === 'string' && P.pool.includes(q)).slice(0, 26); if (L.length > 5) { for (const q of L) if (!P.av.has(q)) P.avatar(q).then((a) => { a.born = P.time; }); for (const a of [...P.av.values()]) if (a.live && !a.keep && P.pool.includes(a.name)) { a.retire = !L.includes(a.name); if (a.retire && !a.users) { a.drop(); P.av.delete(a.name); } } } this.onchange?.();
  }
  _gone(id) { this.took.add(id); const F = G.fleet; if (F.taken.has(id)) return; F.taken.add(id); this.tk = F.taken.size; for (const L of F.parked.values()) { const i = L.findIndex((q) => q.id === id); if (i >= 0) { L.splice(i, 1); break; } } }
  _dress(c, L) { if (!L || typeof L !== 'object') return; const A = (v, n, a, b) => (Array.isArray(v) && v.length === n ? v.map((q) => num(q, a, b)) : null); const d = A(L.d, 6, 0, 1); c.dn = d ? Float32Array.from(d) : null; c.dents = num(L.k, 0, 2 ** 24); c.parts = num(L.p, 0, 511) | 0; c.jar = A(L.j, 4, 0, 1.2); c.flat = A(L.f, 4, 0, 1); const h = A(L.h, 4, 0, 2 ** 25); c.holes = h ? Float32Array.from(h) : null; const t = A(L.c, 4, 0, 100); if (t) c.tint.set(t); }
  _gotCar(n, m) {
    const F = G.fleet, i = m.i; if (!Number.isInteger(i) || !Object.hasOwn(F.view.types, m.y)) return; const mine = this.mine.get(i); if (mine) { if (n > this.n || mine === G.player.car) return; this._ghost(mine, n); } let c = this.ents.get(i); if (c && !c.S) return; const x = X(m.x), z = X(m.z);
    if (!c) { const twin = m.q ? F.cars.find((o) => !o.ghost && o.parkedId === m.q && o !== G.player.car) : null; if (twin) { if (n < this.n) F.remove(twin); else { this.refused.add(i); return; } } if (m.q) this._gone(m.q); if (m.s) { const o = F.cars.find((q) => !q.ghost && q.site !== undefined && !q.drove && q.type === m.y && Math.hypot(q.x - x, q.z - z) < 3); if (o) { if (n < this.n) F.remove(o); else { this.refused.add(i); return; } } } const t = Array.isArray(m.L?.c) ? m.L.c.map((q) => num(q, 0, 100)) : null; c = F.make(m.y, x, z, V(m.h, 7), t && t.length === 4 ? t : null); c.nid = i; c.mode = 'ghost'; c.y = Y(m.e); c.keep = c.stay = true; c.brain = null; F.add(c); this.ents.set(i, c); }
    c.ghost = n; c.heard = this.T; c.d = Math.hypot(x - G.player.x, z - G.player.z); if (Array.isArray(m.u)) { c.col_ = m.u.slice(0, 3).map((q) => num(q, 0, 1)); if (!m.D) c.setDriver(true, c.col_); } this._dress(c, m.L); if (m.D && !c.dead) { this._wreck(c); c.banged = true; c.deadT = 99; }
  }
  _gotMan(n, m) {
    const P = G.people, i = m.i; if (!Number.isInteger(i) || !Object.hasOwn(P.chars, m.a) || !['crowd', 'vendor', 'cop', 'cast'].includes(m.k)) return; const mine = this.mine.get(i); if (mine) { if (n > this.n) return; this._ghost(mine, n); } let p = this.ents.get(i); if (p?.S) return; if (p) { p.ghost = n; p.heard = this.T; p.kind = m.k; return; }
    const a = P.av.get(m.a); if (!a?.live) { if (this.coming.has(i)) return; this.coming.add(i); P.avatar(m.a).then(() => { this.coming.delete(i); if (this.mates.has(n)) this._gotMan(n, m); }, () => this.coming.delete(i)); return; } const x = X(m.x), z = X(m.z), cart = m.v ? P.carts.get(String(m.v)) : null; if (cart?.p && !cart.p.ghost) { if (n < this.n) P.remove(cart.p); else { this.refused.add(i); return; } }
    p = P.add(m.a, { x, z, h: V(m.h, 7), kind: m.k, seed: num(m.s, 0, 1, .5), tone: num(m.o, 0, 1), scale: num(m.c, .8, 1.15, 1) }); if (!p) return; p.nid = i; p.ghost = n; p.y = Y(m.e); p.heard = this.T; const C = p.rig.clips; if (typeof m.w === 'string' && C[m.w]) p.walk = m.w; if (typeof m.r === 'string' && C[m.r]) { p.rest = m.r; p.a = C[m.r]; } p.title = m.l ? cleanName(m.l) : undefined; p.plaza = !!m.pl; p.foe = !!m.f; p.mute = m.k === 'cast'; p.q = []; p.net = null; if (cart) { cart.p = p; p.cart = cart; } this.ents.set(i, p); p.d = Math.hypot(x - G.player.x, z - G.player.z); if (m.g) { p.hp = 0; P.knock(p, Math.sin(p.h), Math.cos(p.h), .4, 0); p.kdT = this.T; }
  }

  // ------------------------------------------------------------ changing hands
  /** Ours no longer: from now on it follows somebody else's reports. */
  _ghost(e, n) { this.mine.delete(e.nid); if (e.S) { if (e.track) { const i = e.track.cars.indexOf(e); if (i >= 0) e.track.cars.splice(i, 1); e.track = null; } if (e.mode === 'rail') { e.vx = e.fx * (e.v || 0); e.vz = e.fz * (e.v || 0); } e.mode = 'ghost'; e.mg = e.detour = e.auto = null; e.brain = null; e.keep = e.stay = true; e.unit = null; } else { G.people._break(e); e.brain = null; e.calling = null; e.gunner = null; e.unit = null; } e.ghost = n; const rail = e.S, T = this.T; e.net = e.S ? { t: T - .001, x: e.x, y: e.y, z: e.z, h: e.h, p: e.pitch, r: e.roll, vx: e.vx, vz: e.vz, vy: 0, yr: 0, st: e.steer, f: (e.driver ? 4 : 0) | (e.dead ? 1 : 0) | 64, g: 0, hp: e.hp / e.S.hp, rot: e.rot || 0, gas: e.gas || 0, lean: 0, fork: 0, high: 0 } : null; void rail; e.err = { x: 0, y: 0, z: 0, h: 0 }; e.heard = T; this.ents.set(e.nid, e); for (const K of this.known.values()) K.delete(e.nid); }
  _give(e, n) { this.id(e); if (e.S && e.real && !e.real.ghost && e.real !== G.player.p) { G.people.remove(e.real); if (!e.dead) e.setDriver(true); } const D = e.S ? this._car(e) : this._man(e); this.room.send(n, { t: 'give', D }); if (e.S) this._ghost(e, n); else { const q = { t: this.T - .001, x: e.x, y: e.y, z: e.z, h: e.h, vx: e.vx, vz: e.vz, vy: 0, yr: 0, st: 'walk', hp: e.hp / e.max, idle: 0, over: 0, f: 0, arm: 'fists', ap: 0, fall: 0, seat: 0, k: 0, tip: 0, bank: 0, open: 0 }; this._ghost(e, n); e.net = q; } }
  /** It wandered out of our reach: is anybody else there to look after it? */
  hand(e) { if (e.ghost) return true; if (!e.nid || e.S === undefined && !own(e) || e.S && e.mine) return false; const r = e.S ? FAR.car * .92 : FAR.man * .92; let b = null, B = r; for (const m of this.mates.values()) { const d = Math.hypot(m.x - e.x, m.z - e.z); if (m.at && d < B) { B = d; b = m; } } if (!b) return false; this._give(e, b.n); return true; }
  /** Ours from now on. hold: somebody is about to climb in or start talking, so it stays put. */
  _adopt(e, hold) {
    const P = G.people, F = G.fleet; this.ents.delete(e.nid); e.ghost = 0; this.mine.set(e.nid, e); e.net = null; this.refused.delete(e.nid);
    if (e.S) { e.mode = 'phys'; e.pilot = 0; e.crashed = 0; e.asleep = 0; e.stay = false; e.keep = false; e.bumpT = -9; e.light[3] = e.type === 'taxi' && e.light[3] === 2 ? 2 : 0; if (e.wing && !e.V.craft) e.wing = null; if (e.V.craft) e.keep = true; e.in = { t: 0, b: hold ? 1 : .5, s: 0, hb: hold || !e.driver }; if (hold) e.stay = true; else if (e.driver && !e.dead && e.d > 4) F.rejoin(e); return; }
    if (e.seat) { rise(e); P.remove(e); return; } e.q = []; if (e.kind === 'cast') { e.kind = 'crowd'; e.foe = false; } if (e.kind === 'cop') { e.brain = G.police._stroll; e.state = 'idle'; lower(e); return; } if (e.kind === 'vendor') { e.state = 'idle'; e.fh = e.h; return; } if (e.hp <= 0 || e.down) { e.t = e.hp <= 0 ? 45 : 2; return; }
    e.idle = null; e.gesture(null); e.hips = e.toeL = e.toeR = null; e.plaza = false; const r = P.net.nearest(e.x, e.z, (E) => P._ok(E, 1) || P._ok(E, -1)); if (!r || r.d > 60) { if (!hold) P.remove(e); return; } const E = P.net.edges[r.e], o = P.net.on(E, r.s, {}); e.e = r.e; e.s = r.s; e.sd = P._ok(E, r.side) ? r.side : -r.side; e.dir = o.dx * e.vx + o.dz * e.vz >= 0 ? 1 : -1; e.lane = Math.random(); e.state = 'walk'; e.t = 0;
  }
  /** Ask its owner for it, then do something with it. */
  claim(e, then, quiet) { if (!e.ghost) { then?.(e); return; } if (this.asks.has(e.nid)) return; this.asks.set(e.nid, { then, quiet, t: this.T }); this.room.send(e.ghost, { t: 'claim', i: e.nid }); }
  _bin(e) { this.ents.delete(e.nid); if (e.S) { if (G.player.car === e) this.getOut(true); G.fleet.remove(e); } else { if (e.seat) rise(e); G.people.remove(e); } }
  /** Something was taken out of the city: called for every car and person that goes. */
  lost(e) { if (!e.nid || e.mate) return; if (e.ghost) { this.ents.delete(e.nid); return; } this.mine.delete(e.nid); for (const [n, K] of this.known) if (K.delete(e.nid)) this.room.send(n, { t: 'drop', L: [e.nid] }); }

  // ------------------------------------------------------------ hurting and breaking what is not ours
  hurt(p, dmg, by, dx, dz, force, soft) { const me = by === G.player.p; if (p.dead || p.mate && me && !this.pvp) return; p.hitT = .25; if (me) bus.emit('hurt', p, dmg, by); this.room.send(p.ghost, { t: 'hurt', i: p.nid, d: r2(dmg), x: r2(dx), z: r2(dz), f: r2(force), s: soft ? 1 : 0, m: me ? 1 : 0, c: p.by?.nid || 0 }); if (force > 2.4 && !p.mate && !p.down && !p.off) { p.kdT = this.T; G.people.knock(p, dx, dz, force, .8); } }
  _gotHurt(n, m) { const me = m.i === this.n * ONE, p = me ? G.player.p : this.mine.get(m.i); if (!p || p.S || p.gone || me && m.m && !this.pvp || p.off) return; const c = m.c ? this.ents.get(m.c) || this.mine.get(m.c) : null; p.by = c?.S ? c : null; G.people.hurt(p, num(m.d, 0, 500), m.m ? this.mates.get(n)?.p || null : null, V(m.x), V(m.z), num(m.f, 0, 14), !!m.s); p.by = null; if (p.kind === 'crowd' && !p.dead && !p.down) { const q = this.mates.get(n); if (q) G.people.flee(p, q.x, q.z, rand(8, 14)); } }
  knocked(p, dx, dz, v, up) { const msg = { t: 'kd', i: p === G.player.p ? this.n * ONE : p.nid, T: r3(this.T), x: r2(dx), z: r2(dz), v: r2(v), u: r2(up) }; if (p === G.player.p) this.near(p.x, p.z, 200, msg); else if (p.nid) this._holds(p, msg); }
  /** A bullet into somebody else's car. */
  shot(h, d, dmg, by) { const c = h.who; if (c.pilot && by === G.player.p && !this.pvp) return; this.room.send(c.ghost, { t: 'hit', i: c.nid, x: r2(h.x), y: r2(h.y), z: r2(h.z), d: [r3(d.x), r3(d.y), r3(d.z)], g: r2(dmg) }); }
  harm(c, d) { if (c.pilot && !this.pvp) return; this.room.send(c.ghost, { t: 'harm', i: c.nid, d: r2(d) }); }
  /** With damage between players off, what one of them sets off leaves the others alone. */
  spare(e, by) { return !!by?.mate && !this.pvp && (e === G.player.p || e === G.player.car); }
  boom(x, y, z, by, r, k) { this.near(x, z, 700, { t: 'blast', x: r2(x), y: r2(y), z: r2(z), r, k, m: by === G.player.p ? 1 : 0 }); }
  blaze(x, z, r, t) { this.near(x, z, 400, { t: 'fire', x: r2(x), z: r2(z), r, d: t }); }
  tossed(s) { this.near(s.x, s.z, 250, { t: 'toss', k: s.kind, x: r2(s.x), y: r2(s.y), z: r2(s.z), a: r2(s.vx), b: r2(s.vy), c: r2(s.vz), h: r2(s.h) }); }
  swung(S) { const P = G.player; this.near(P.x, P.z, 160, { t: 'sw', d: r2(S.d), s: S.side }); }
  scared(x, z, r, l) { if (this.hush || r < 14 || G.time - this.sc < .25) return; this.sc = G.time; this.near(x, z, r + 160, { t: 'scare', x: r2(x), z: r2(z), r, l }); }
  fled(p, x, z, t) { if (p.mate || (p.fledT || 0) > G.time) return; p.fledT = G.time + 1; this.room.send(p.ghost, { t: 'flee', i: p.nid, x: r2(x), z: r2(z), d: r2(t) }); }
  /** Our car ran into somebody else's: ours bounces here, theirs bounces there. */
  touch(c, o, k) {
    const F = G.fleet, w = c.mass / (c.mass + o.mass), s = [o.x, o.z, o.vx, o.vz, o.yr], rv = Math.hypot(c.vx - o.vx, c.vz - o.vz); if (!o.loose_ && rv < 1.1) { c.x += k.nx * k.d; c.z += k.nz * k.d; return; } const v = F._hit(c, o, k), dv = [o.vx - s[2], o.vz - s[3], o.yr - s[4]]; [o.x, o.z, o.vx, o.vz, o.yr] = s; c.x += k.nx * k.d * w; c.z += k.nz * k.d * w; if (!v) return; this.id(c); const id = c.nid + ':' + o.nid; let q = this.pairs.get(id); const T = this.T, theirs = q && T - (q.rx ?? -9) < .35; if (!q) this.pairs.set(id, q = { c, o, x: 0, z: 0, w: 0, v: 0, at: -9 }); q.tx = T; if (theirs) return; q.x += dv[0]; q.z += dv[1]; q.w += dv[2]; if (v > q.v) { q.v = v; q.k = { ...k }; } if (v > 1.2) { this._bump(q); F._crash(c, o, v, k); }
  }
  _bump(q) { const { c, o, k } = q; q.at = this.T; if (!o.gone && o.ghost && k) this.room.send(o.ghost, { t: 'bump', i: o.nid, o: c.nid, x: r2(q.x), z: r2(q.z), w: r2(q.w), v: r2(q.v), p: [r2(k.px), r2(k.pz), r2(k.nx), r2(k.nz)], m: c === G.player.car ? 1 : 0 }); q.x = q.z = q.w = q.v = 0; }
  _gotBump(n, m) {
    const c = this.mine.get(m.i), F = G.fleet; if (!c?.S || c.gone) return; const T = this.T, id = c.nid + ':' + m.o; let q = this.pairs.get(id); if (q && T - (q.tx ?? -9) < .35) return; if (!q) this.pairs.set(id, q = { c, o: this.ents.get(m.o) || {}, x: 0, z: 0, w: 0, v: 0, at: T }); q.rx = T; if (c.mode === 'rail') { const v = c.v; F.loosen(c); c.vx = c.fx * v; c.vz = c.fz * v; } c.asleep = 0; if (c.wasParked && !c.driver) c.alarm = Math.max(c.alarm || 0, 9); c.vx += V(m.x, 40); c.vz += V(m.z, 40); c.yr = clamp(c.yr + V(m.w, 6), -5, 5); const v = num(m.v, 0, 80), p = (m.p || []).map((a) => +a || 0);
    if (v > 1.2) { const me = c === G.player.car; if (me && m.m && !this.pvp) { G.shake = Math.min(3, v * .2); G.audio.crash(v, c.x, c.z); } else { this.hush = true; try { F._crash(c, null, v, { px: p[0], pz: p[1], nx: p[2], nz: p[3] }); } finally { this.hush = false; } } this.hitAt = [c.x, c.z, T]; }
  }

  // ------------------------------------------------------------ riding along
  /** F next to a car that is not ours: ask for it, or climb in beside whoever drives it. */
  enter(c) { if (c.pilot) { this.getIn(c); return; } this.claim(c, () => { const P = G.player, p = P.p; if (!P.car && !P.entering && !p.down && Math.hypot(c.x - p.x, c.z - p.z) < 12) P.tryEnter(c); else c.stay = false; }); }
  getIn(c) {
    const P = G.player, p = P.p, used = new Set([0]); for (const m of this.mates.values()) if (m.p?.in_ === c) used.add(m.p.k_); let k = 0; const most = c.V.seats ? (seatFor(c, 2) === 2 ? 3 : 1) : c.type === 'liner' || c.V.craft === 'heli' || c.V.craft === 'boat' ? 6 : 1; for (let i = 1; i <= most; i++) if (!used.has(i)) { k = i; break; } if (!k) { G.ui.toast('No seats left'); return; } if (c.speed > 6) return;
    P.entering = null; P.swing = null; P.guest = { c, k: Math.min(3, k) }; P.car = c; p.car = c; p.vx = p.vz = p.speed = 0; P.hop = P.hv = 0; sitIn(p, c, Math.min(3, k)); if (c.V.seats) { c.swing(k, 1); c.swing(k, 0, .35); } P.cam.orbit = 0; P.cam.idle = 9; P.cam.op = 0; P.heading = c.h; G.audio.door(c.x, c.z); G.ui.toast(`Riding with ${this.mates.get(c.pilot)?.name || 'a friend'}`);
  }
  rideAlong(dt, free) { const P = G.player, p = P.p, c = P.car; if (c.dead) { this.getOut(true); G.people.hurt(p, 200, null, rand(-1, 1), rand(-1, 1), 6); return; } if (c.gone || !c.ghost) { this.getOut(true); return; } P._window(dt, free); P.horn = false; p.x = c.x; p.y = c.y; p.z = c.z; p.h = c.h; }
  getOut(quiet, air) {
    const P = G.player, p = P.p, c = P.car, g = P.guest, C = G.city; P.guest = null; P.car = null; p.car = null; if (p.seat) rise(p); p.hide = false; p.state = 'idle'; P.yaw = wrap(c.h + P.cam.orbit * .5); P.pitch = .1; p.h = p.fh = c.h; if (air) return; let ok = false; const s = g && g.k & 1 ? -1 : 1; for (const [l, f] of [[s, .2], [-s, .2], [s, -1.2], [-s, -1.2]]) { const [x, z] = c.point(l * (c.hw + .6), f), q = { x, z }; if (!C.push(q, .3, c.y + .8) && C.surface(x, z, c.y) !== 0) { p.x = x; p.z = z; ok = true; break; } } if (!ok) { const w = G.net.walkSpot(c.x, c.z, 1.8); p.x = w.x; p.z = w.z; } p.y = C.ground(p.x, p.z, c.y); if (c.speed > 4 && !c.dead) { G.people.knock(p, c.vx, c.vz, Math.min(16, c.speed * .8), .3); if (!p.god) p.hp = Math.max(1, p.hp - c.speed * 1.4); } if (!quiet) { if (c.V.seats && g) { c.swing(g.k, 1); c.swing(g.k, 0, .4); } G.audio.door(c.x, c.z); }
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    if (!this.live) return; const T = this.T; if ((this.pt -= dt) < 0) { this.pt = this.synced && this.rtt < 5 ? 2 : .35; if (!this.leads) this.room.send(this.room.first, { t: 'ping', a: this.now() }); else this.synced = true; } if ((this.wt -= dt) < 0) { this.wt = 2; if (this.leads) this._world(); }
    if (!this.synced) return; if ((this.slow -= dt) < 0) { this.slow = .35; this._interest(); for (const [i, a] of this.asks) if (T - a.t > 3) this.asks.delete(i); for (const [k, q] of this.pairs) if (T - Math.max(q.tx ?? -9, q.rx ?? -9) > 3 || q.c.gone) this.pairs.delete(k); if (!G.sim) this.room.sweep(25000); }
    for (const q of this.pairs.values()) if (q.v > .02 && T - q.at > .1) this._bump(q); if ((this.acc += dt) >= STEP) { this.acc = Math.min(this.acc - STEP, STEP); this._send(); if (this.fx.length) { const L = this.fx.splice(0).slice(0, 60), P = G.player; this.near(P.x, P.z, 330, { t: 'fx', L }); } }
  }
  /** Guns, packs and parachutes of everybody else. */
  draw(F) {
    for (const p of this.ents.values()) { if (p.S || !p.vis || p.down || p.seat || !p.joints || !p.arm_ || p.arm_ === 'fists') continue; const a = p.arm_; if (ARMS[a].gun) p.muzzle = fist(p, F, a) || p.muzzle; else if (a === 'bar') fist(p, F, 'bar', .080, .028, 0, 'bar'); else fist(p, F, a, .080, .030, 0, a === 'bottle' ? 'cup' : null); }
    for (const m of this.mates.values()) { for (const [x, y, z, h] of m.packs) { F.hold('charge', x, y, z, h); if (Math.sin(G.time * 9) > .6) F.put('spark', x, y + .12, z, 0, .2, 0, 1.2); } if (m.p?.pack && !m.pack) m.pack = new Pack(G.view.scene); m.pack?.draw(m.p); }
  }
  canopies(F) { for (const m of this.mates.values()) { const p = m.p, o = p?.open_; if (o && !p.hide) { const [r, g, b] = rgb(colour(m.n)); F.add(p.x, p.y + .05, p.z, p.h, .25 + .75 * o, .5 + .5 * o, .25 + .75 * o, r, g, b); } } }
  /** The nearest siren that is not one of ours. */
  siren(P) { let b = null, B = 260; for (const c of this.ents.values()) if (c.S && c.sirens && !c.dead) { const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < B) { B = d; b = c; } } return b; }
}
const O1 = { x: 0, y: 0, z: 0, h: 0 }, cartKey = (c) => Math.round(c.x * 8) + ',' + Math.round(c.z * 8), rgb = (s) => [1, 3, 5].map((i) => (parseInt(s.slice(i, i + 2), 16) / 255) ** 2.2);
