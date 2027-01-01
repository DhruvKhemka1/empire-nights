// Going indoors. While you are in a building the city is put away completely: its squares are freed, its traffic and crowds
// are gone, and the map shows the floor plan. Stepping out loads the street again around the door.
import { G, hit, key } from './g.js';
import { bus, rand, pick, chance, clamp, dist2, wrap } from './core.js';
import { Room } from './room.js';
import { outlook, glass, hang } from './outlook.js';
import { TV } from './tv.js';
import { PLACES, LAYOUT } from './rooms.js';
import { speak } from './kit.js';
import { RESERVED } from './people.js';

const doorOf = (d) => { if (!d.w) { const w = G.net.walkSpot(d.x, d.z, 1.8); d.w = { x: w.x, z: w.z, h: w.h }; } return d.w; };
const SIT = 'sit_chair_idle_neutral_01';
export const sitDown = (p, h) => { const S = p.scale, w = rand(.08, .14); p.bench = true; p.idle = SIT; p.hips = [0, (h || .605) / S, -.13, 1]; p.toeL = [w, .085, rand(.24, .34), 1, 0]; p.toeR = [-w, .085, rand(.24, .34), 1, 0]; p.a = p.rig.clips[SIT]; };
export const standUp = (p) => { p.bench = false; p.idle = null; p.hips = p.toeL = p.toeR = null; };

const BUSY = new Set(['garage', 'street', 'sleep', 'sell', 'bench', 'dice', 'tape', 'tv', 'wall', 'den']);
export class Inside {
  constructor() {
    this.room = null; this.place = null; this.door = null; this.away = null; this.locals = []; this.busy = false; this.locked = null; this.hid = [];
    bus.on('gunshot', () => this.room && this.scare(G.player.x, G.player.z, 60, 2)); bus.on('explode', (c) => this.room && this.scare(c.x, c.z, 60, 2));
  }
  get on() { return !!this.room; }
  /** Where the game should put you if it has to start again from here: on the pavement, outside the door. */
  at() { return this.room ? { x: this.door.x, z: this.door.z, h: this.door.h } : null; }
  get(id) { return PLACES.find((p) => p.id === id); }
  doorOf(id) { return doorOf(typeof id === 'string' ? this.get(id) : id); }

  // ------------------------------------------------------------ in
  /** o.at: which spot to arrive at; o.bring: people who come along; o.car: the car you are in comes too; o.keep: leave the screen dark. */
  async enter(id, o = {}) {
    const D = typeof id === 'string' ? this.get(id) : id, mine = (o.bring || []).filter((q) => q && !q.gone); if (!D || this.busy || G.multi) return null; this.busy = true; const P = G.player, was = G.black, swap = this.on, ui = G.ui; G.black = true; P.p.stop?.(); P.p.mx = P.p.mz = 0;
    try {
      if (!ui.black.classList.contains('on')) await ui.fade(true, .4); ui.loading(D.name, .1); const car = o.car && P.car ? P.car : null; if (P.car) P.leave(true); await this._beat();
      if (!swap) { const V = D.home && D.room === 'garage' ? this.get(D.home === 'danny' ? 'danny' : 'home_' + D.home) || D : D, w = doorOf(V); ui.loading(D.name, .15); if (!G.city.ready(w.x, w.z)) await G.move(w.x, w.z, w.h); await outlook(V, w).catch((e) => console.error(e)); }
      if (swap) { for (const q of mine) { const i = G.people.list.indexOf(q); if (i >= 0) G.people.list.splice(i, 1); } this._clear(); } else this._putAway(); const w = this.door = swap && !D.x ? this.door : { ...doorOf(D) }, y = swap ? this.y : (this.y = G.city.ground(w.x, w.z)); if (!swap) this._emptyCity(); ui.loading(D.name, .4); await this._beat();
      const R = new Room({ x: w.x, y, z: w.z, name: D.title || D.name, h: D.h || 2.9 }); R.quiet = o.quiet; this.place = D; this.locked = null; LAYOUT[D.room](R, D, this); R.finish(); hang(R); R.folk = () => G.people.list; R.creak = (x, z, o) => { if (o) G.audio.noise(620, 3, .22, .10, x, z, { to: 380 }); else G.audio.thud?.(x, z); }; this.room = R; this.set = R.tvs[0] ? new TV(R, R.tvs[0]) : null; if (this.set) R.tick.push((dt) => this.set?.update(dt)); if (!swap) { for (const p of [...G.people.list]) if (p !== P.p && !mine.includes(p) && p.kind !== 'cast') G.people.remove(p); for (const c of [...G.fleet.cars]) if (c !== car) G.fleet.remove(c); } G.city.enterRoom(R); G.view.enterRoom(R); ui.loading(D.name, .7);
      const s = R.spots[o.at || 'in'] || { x: w.x, z: w.z + 1, h: 0 }; P.place(s.x, s.z, s.h); P.p.y = y; P.cam.snap = true; for (const q of o.bring || []) { if (!q || q.gone) continue; if (this.away) this.away.people = this.away.people.filter((p) => p !== q); if (!G.people.list.includes(q)) G.people.list.push(q); q.x = s.x - Math.sin(s.h) * .1 + Math.cos(s.h) * (.9 + .6 * o.bring.indexOf(q)); q.z = s.z - Math.sin(s.h) * (.9 + .6 * o.bring.indexOf(q)); q.y = y; q.h = q.fh = s.h; G.city.push(q, .3, y + .8); }
      await Promise.all(R.cast.map((c) => this.cast(c))); await D.enter?.(this, car); this.place.seen = true; ui.loading(D.name, .95); for (let i = 0; i < 4; i++) await this._beat(); this.since = G.time; bus.emit('entered', D.id);
    } catch (e) { console.error(e); G.err ||= String(e.stack || e); this.busy = false; const d = this.door, R = this.room; if (R) this.drop(); else { for (const m of this.hid) m.visible = true; this.hid = []; G.city.enterRoom(null); G.view.enterRoom(null); const L = this.away; this.away = null; G.street.fresh = true; this._bringBack(L); } await G.move(d.x, d.z, d.h); ui.loading(null); await ui.fade(false, .4); G.black = was; return null; } finally { this.busy = false; ui.loading(null); }
    if (!o.keep) { await ui.fade(false, .45); G.black = was; } return this.room;
  }
  // ------------------------------------------------------------ out
  /** Back to the street. o.car: drive out in this; o.to: somewhere else to come out. */
  async leave(o = {}) {
    if (!this.room || this.busy) return; this.busy = true; const P = G.player, was = G.black, ui = G.ui, heat = Math.max(G.police.heat, o.heat || 0), name = o.to?.name || G.net.street(this.door.x, this.door.z) || 'Outside', car = o.car; G.black = true; const bring = (o.bring || []).filter((q) => q && !q.gone);
    try {
      await ui.fade(true, .4); ui.loading(name, .15); await this._beat(); const d = o.to || this.door, L = this.away; if (P.car) P.leave(true); for (const q of bring) G.people.list.splice(G.people.list.indexOf(q), 1); this.drop(true); ui.loading(name, .35);
      if (car) { car.gone = false; car.keep = true; } await G.move(d.x, d.z, d.h); ui.loading(name, .9); this._bringBack(L);
      bring.forEach((q, i) => { q.x = P.x - Math.sin(d.h) * .2 + Math.cos(d.h) * (1 + i * .7); q.z = P.z - Math.sin(d.h) * (1 + i * .7); G.city.push(q, .3, P.y + .8); q.y = G.city.ground(q.x, q.z, P.y); G.people.list.push(q); });
      if (car) { const k = o.kerb || G.net.kerbSpot(d.x, d.z); G.fleet.clearSpot(k.x, k.z, 10, car); if (!G.fleet.cars.includes(car)) G.fleet.add(car); car.x = k.x; car.z = k.z; car.h = k.h; car.vx = car.vz = car.yr = 0; car.y = G.city.ground(k.x, k.z); car.settle(.016); car.in.hb = false; car.stay = true; P.sit(car); P.cam.snap = true; }
      if (heat) G.police.set(heat); for (let i = 0; i < 3; i++) await this._beat(); bus.emit('outside');
    } finally { this.busy = false; ui.loading(null); }
    if (!o.keep) { await ui.fade(false, .5); G.black = was; }
  }
  /** Take the room away at once. Used when the game moves you somewhere else (a hospital bed, a checkpoint). */
  drop(mine) { if (!this.room) return; const L = this.away; this._clear(); this.room = null; this.place = null; G.city.enterRoom(null); G.view.enterRoom(null); for (const m of this.hid) m.visible = true; this.hid = []; this.away = null; G.street.fresh = true; if (!mine) this._bringBack(L); }

  _beat() { return G.sim ? new Promise((r) => setTimeout(r, 15)) : new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); }
  _clear() { const R = this.room, P = G.player; if (!R) return; this.set?.stop(); this.set = null; this.stand(true); if (P.car) P.leave(true); for (const p of this.locals) { G.arms.disarm(p); G.people.remove(p); } this.locals = []; for (const p of [...G.people.list]) if (p !== P.p) G.people.remove(p); for (const s of R.slots) if (s.c && !s.c.out) G.fleet.remove(s.c); this.place?.leave?.(this); G.view.scene.remove(R.group); R.dispose(); this.locked = null; }
  _putAway() {
    const P = G.player, F = G.fleet, L = (this.away = { cars: [], people: [] }); G.police.clear(true); for (const c of [...F.cars]) if (c === P.car || !c.dead && (c.keep || c.mine || c.drove && Math.hypot(c.x - P.x, c.z - P.z) < 70)) { L.cars.push(c); F.cars.splice(F.cars.indexOf(c), 1); } else F.remove(c);
    for (const p of [...G.people.list]) { if (p === P.p) continue; if (p.kind === 'crowd' || p.kind === 'vendor' || p.kind === 'cop') G.people.remove(p); else { L.people.push(p); G.people.list.splice(G.people.list.indexOf(p), 1); } } G.people.cross.length = 0;
  }
  _bringBack(L) { if (!L) return; for (const c of L.cars) if (!c.gone && !G.fleet.cars.includes(c)) { G.fleet.cars.push(c); c.asleep = 0; } for (const p of L.people) if (!p.gone && !G.people.list.includes(p)) G.people.list.push(p); }
  /** Somebody removes a car or a person that is waiting outside. */
  forget(q) { const A = this.away; if (!A) return false; for (const L of [A.cars, A.people]) { const i = L.indexOf(q); if (i >= 0) { L.splice(i, 1); return true; } } return false; }
  _emptyCity() { const C = G.city; for (const k of [...C.near.keys()]) C._drop(k, true); for (const k of [...C.far.keys()]) C._drop(k, false); C.queue.length = 0; C._mask(); const keep = new Set([G.view.near, G.view.near.target, G.view.far, G.view.hemi, G.fleet.root, G.people.root, G.fx.root, G.fx.beam, G.fx.beam.target]); this.hid = G.view.scene.children.filter((m) => m.visible && !keep.has(m) && !m.isLight); for (const m of this.hid) m.visible = false; }

  // ------------------------------------------------------------ who is in there
  /** c: { who, x, z (in the room), h, title, voice, sit, idle, gesture, say: [lines], talk: f(p), text, brain, staff, hp } */
  async cast(c) {
    const R = this.room, [x, z] = R.w(c.x, c.z); let p; if (c.who === 'crowd' || Array.isArray(c.who)) { const L = [...G.people.av.values()].filter((a) => a.live && !RESERVED.has(a.name) && !a.retire && (!c.g || a.g === c.g)), a = Array.isArray(c.who) ? null : pick(L); p = a ? G.people.add(a.name, { x, z, h: c.h || 0, kind: 'local', hp: c.hp }) : await G.people.cast(Array.isArray(c.who) ? pick(c.who) : 'guard', { x, z, h: c.h || 0, kind: 'local', hp: c.hp }); } else p = await G.people.cast(c.who, { x, z, h: c.h || 0, kind: 'local', hp: c.hp, title: c.title });
    if (!p) return null; if (this.room !== R) { G.people.remove(p); return null; } p.kind = 'local'; p.local = c; p.x = x; p.z = z; p.y = R.y; p.h = p.fh = c.h || 0; p.home = { x, z, h: c.h || 0 }; if (c.title) p.title = c.title; if (c.voice) p.voice = c.voice; p.state = 'room'; if (c.sit) sitDown(p, c.sit === true ? 0 : c.sit); else p.idle = c.idle || null; if (c.gesture) p.gesture(c.gesture, 1e6, 3); p.brain = (q, dt) => this._local(q, dt); p.mute = !(c.say || c.talk); if (c.talk) p.onTalk = () => c.talk(p); else if (c.say) p.onTalk = async () => { const L = c.say, n = (p.said = (p.said ?? Math.floor(rand(0, L.length))) + 1); await speak(L[n % L.length], { [c.as || c.who]: p }); }; if (c.text) p.verb = c.text; if (c.key) this.room.who = { ...this.room.who, [c.key]: p }; this.locals.push(p); return p;
  }
  _local(p, dt) {
    const c = p.local, P = G.player; if (c.brain && !p.scared) { if (c.brain(p, dt) !== false) return; }
    if (p.scared) { if (p.bench) { standUp(p); p.gesture(null); } p.scared -= dt; if (p.runs) { const w = this._walk(p, this.room.x + this.room.way[0], this.room.z + .6, 4.4, dt); if (w) { G.people.remove(p); this.locals.splice(this.locals.indexOf(p), 1); } return; } p.stop(); p.idle = 'crouch_idle'; p.look = null; if (p.scared <= 0) { p.scared = 0; p.idle = c.idle || null; } return; }
    if (p.bench) { p.stop(); p.look = p.d < 2.6 ? P.p : null; return; } const d = Math.hypot(p.home.x - p.x, p.home.z - p.z); if (d > .35 && !G.talk.busy) { this._walk(p, p.home.x, p.home.z, 1.3, dt); return; } p.stop(); p.look = p.d < 5 ? P.p : null; if (p.d < 3.4 && !c.idle && !c.gesture) p.turnTo(P.x, P.z); else if (!G.talk.busy) p.fh = p.home.h;
  }
  /** Walk round the furniture to a point; true on arrival. */
  _walk(p, x, z, v, dt) { if (!p.way || p.wx !== x || p.wz !== z || (p.wayT -= dt) < 0) { p.way = this.room.path(p.x, p.z, x, z); p.wx = x; p.wz = z; p.wayT = 3; } const w = p.way[0]; if (!w) return true; if (p.go(w.x, w.z, v) < (p.way.length > 1 ? .5 : .4)) p.way.shift(); return !p.way.length; }
  scare(x, z, r, level = 1) { if (!this.room) return; for (const p of this.locals) if (!p.gunner && !p.down && !p.dead && !p.local.brave && !p.hostage) { const was = p.scared; p.scared = Math.max(p.scared || 0, level > 1 ? rand(14, 24) : rand(5, 9)); if (!was) { p.runs = !p.local.staff && !this.place.hold && level > 1 && chance(.5); if (chance(.3)) bus.emit('scream', p); } } }
  crime(kind, x, z, victim) { if (kind === 'gunshot' || kind === 'blast') this.scare(x, z, 60, 2); this.place?.crime?.(this, kind, victim); }

  // ------------------------------------------------------------ sitting down
  /** The nearest empty seat you could drop into, if you are facing it or right beside it. */
  _free() { const P = G.player; let b = null, B = 1.15 * 1.15; for (const s of this.room.seats || []) { const d = dist2(s.ox, s.oz, P.x, P.z), e = dist2(s.x, s.z, P.x, P.z), q = Math.min(d * 1.6, e); if (q >= B || P.y > this.room.y + .2) continue; if (G.people.list.some((p) => p !== P.p && dist2(p.x, p.z, s.x, s.z) < .3)) continue; B = q; b = s; } return b; }
  sit(s) { const P = G.player, p = P.p; if (this.seat || P.entering || p.down || P.hop > 0) return; if (P.arm !== 'fists') P.draw('fists'); this.seat = s; P.frozen = true; p.stop?.(); p.mx = p.mz = p.vx = p.vz = 0; p.x = s.x; p.z = s.z; p.y = this.room.y; p.h = p.fh = s.h; sitDown(p, s.y); P.yaw = s.h; G.audio.noise(300, .6, .18, .16, p.x, p.z, { type: 'lowpass' }); }
  stand(now) { const s = this.seat, P = G.player, p = P.p; if (!s) return; this.seat = null; standUp(p); P.frozen = false; if (!now && this.room) { const q = { x: s.ox, z: s.oz }; this.room.push(q, .28, this.room.y + .8); p.x = q.x; p.z = q.z; p.y = this.room.y; p.h = p.fh = s.h; } }

  // ------------------------------------------------------------ doing things
  /** What E does: at a door outside, or at something in the room. */
  action() {
    const P = G.player; if (this.busy || G.multi) return null; if (!this.room) return this._entrance(); let b = null, bs = 1e9; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    const on = G.story.active && !G.story.active.m.free; if (this.seat) return null; for (const a of this.room.acts) { if (a.when && !a.when() || on && BUSY.has(a.k)) continue; const dx = a.x - P.x, dz = a.z - P.z, d = Math.hypot(dx, dz); if (d > a.r) continue; const s = d - (dx * fx + dz * fz) / (d || 1) * .5; if (s < bs) { bs = s; b = a; } } if (!b) { const s = this._free(); return s ? { t: 'Sit down', f: () => this.sit(s) } : null; } const t = typeof b.text === 'function' ? b.text() : b.text; return t ? { t, f: () => { Promise.resolve(b.f?.(this)).catch((e) => { if (!e?.cut) console.error(e); }); } } : null;
  }
  _entrance() {
    const P = G.player; if (P.car || G.story.active && !G.story.active.m.free) return null; for (const D of PLACES) { if (D.shut) continue; const w = D.x === undefined ? null : Math.abs(D.x - P.x) + Math.abs(D.z - P.z) < 160 ? doorOf(D) : null; if (!w || dist2(w.x, w.z, P.x, P.z) > 3.2 * 3.2) continue; if (D.visible && !D.visible()) continue; if (G.police.heat) return { at: w, t: 'Lose the police before you go in', f: () => {} }; const no = D.open?.(); if (no) return { at: w, t: no, f: () => {} }; return { at: w, t: D.prompt || `Go into ${D.name}`, f: () => { this.enter(D.id).catch((e) => console.error(e)); } }; } return null;
  }
  exit() { if (this.locked) { G.ui.toast(this.locked); return; } const bring = this.bring || [], heat = this.heat || 0; this.bring = null; this.heat = 0; return this.leave({ bring, heat }); }
  /** An actor whose part is over stays in the room as somebody who happens to be there. */
  settle(p) { p.kind = 'local'; p.mute = true; p.local = { staff: true }; p.home = { x: p.x, z: p.z, h: p.h }; p.brain = (q, dt) => this._local(q, dt); if (!this.locals.includes(p)) this.locals.push(p); }
  marks() { return PLACES.filter((D) => D.x !== undefined && D.mark && (!D.visible || D.visible())).map((D) => ({ x: D.x, z: D.z, k: D.mark, name: D.name, small: D.small })); }
  /** Names over the doors nearby, with what to do there, or why it will not open just now. */
  signs() {
    const P = G.player, T = this.tags ||= [0, 1, 2].map(() => { const e = document.createElement('div'); e.className = 'tag door'; e.append(document.createElement('b'), document.createElement('i')); G.ui.root.append(e); return e; }), L = [];
    if (!this.room && !this.busy && !G.multi && !G.cine && !G.photoOn && !G.black && G.mode === 'play') for (const D of PLACES) { if (D.x === undefined || D.shut || Math.abs(D.x - P.x) + Math.abs(D.z - P.z) > 90 || D.visible && !D.visible()) continue; const w = doorOf(D), d = Math.hypot(w.x - P.x, w.z - P.z); if (d < 48) L.push([d, D, w]); }
    L.sort((a, b) => a[0] - b[0]); const job = G.story.active && !G.story.active.m.free; T.forEach((e, i) => {
      const q = L[i]; if (!q || job && q[0] > 12) { e.style.opacity = 0; return; } const [d, D, w] = q, t = d > 14 ? `${Math.round(d)} m` : G.police.heat ? 'Lose the police first' : job ? 'Finish the job first' : D.open?.() || (P.car ? 'Get out (F) to go in' : d > 3.2 || G.story.talks ? 'Walk up to the door' : 'E to go in');
      if (e.firstChild.textContent !== D.name) e.firstChild.textContent = D.name; if (e.lastChild.textContent !== t) e.lastChild.textContent = t; G.ui._pin(e, w.x, G.city.ground(w.x, w.z) + 2.35, w.z, 70);
    });
  }
  beacons() { const P = G.player; if (this.room) return []; if (G.story.active || G.police.heat) return []; const L = []; for (const D of PLACES) if (D.x !== undefined && !D.shut && Math.abs(D.x - P.x) + Math.abs(D.z - P.z) < 90 && (!D.visible || D.visible())) { const w = doorOf(D); L.push({ x: w.x, z: w.z, r: 1, h: 3.2, c: D.c || 0x9fe3ff, soft: true }); } return L.sort((a, b) => dist2(a.x, a.z, P.x, P.z) - dist2(b.x, b.z, P.x, P.z)).slice(0, 3); }
  /** A mission pointing at something outside points at the way out instead. */
  point(L) { const R = this.room; if (!R) return L; const X = R.X, seen = [], far = []; for (const b of L) { const a = b.x - R.x, c = b.z - R.z; (a > X[0] - 1 && a < X[2] + 1 && c > X[1] - 1 && c < X[3] + 1 ? seen : far).push(b); } if (!seen.length && far.length) seen.push({ x: R.x + R.way[0], z: R.z + .7, r: .7, c: 0xffb02e, name: 'Way out' }); return seen; }
  update(dt) {
    const R = this.room; if (!R) return; const P = G.player; glass(R); if (this.seat) { const p = P.p; if (p.down || P.car || Math.abs(p.x - this.seat.x) > .5) { this.seat = null; standUp(p); P.frozen = false; } else { p.fh = p.h = this.seat.h; if (!this.set?.on && !G.talk.busy && ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space'].some((k) => hit.has(k))) { hit.delete('Space'); this.stand(); } } } for (const f of R.tick || []) f(dt); this.place?.update?.(this, dt); const c = P.car; if (c && c.slot) { c.vx = c.vz = c.yr = 0; c.x = c.slot.x; c.z = c.slot.z; c.h = c.slot.h; c.in.hb = true; if (G.mode === 'play' && !this.busy && !G.black && (key.has('KeyW') || key.has('ArrowUp'))) this.driveOut(c); }
  }
  /** Out of the garage in the car you are sitting in. */
  driveOut(c) { if (this.locked) { G.ui.toast(this.locked); return; } const s = c.slot; if (!s || !this.place.takeOut) return; c.out = true; this.place.takeOut(c); c.slot = null; s.c = null; return this.leave({ car: c }); }
}
