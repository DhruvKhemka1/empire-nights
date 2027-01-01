// The mission engine: stages with checkpoints, scenes, drivers, lookouts, and the people Danny knows.
import { lower, fist } from './grip.js';
import { G } from './g.js';
import { bus, clamp, damp, rand, pick, chance, dist2, wrap, money } from './core.js';
import { Car } from './vehicles.js';
import { SPOT, LL } from './places.js';
import { MISSIONS, FRIENDS, ENDING, AT } from './missions.js';
import { install, speak } from './kit.js';
import { PLACES } from './rooms.js';

const STOP = { stop: true };
/** What a mission script can do. Every await gives up quietly if the mission has been failed or abandoned. */
export class Scene {
  constructor(st, m) { this.st = st; this.m = m; this.things = []; this.dead = false; this.kill = new Promise((_, n) => { this.end = n; }); this.kill.catch(() => {}); this.flags = st.data.flags; }
  w(p) { if (this.dead) return Promise.reject(STOP); return Promise.race([p, this.kill]); }
  wait(s) { return this.w(G.wait(s)); } until(f) { return this.w(G.until(() => this.dead || f())); }
  /** Money that changes hands inside a stage, once: a restart from the checkpoint must not pay or charge again. */
  pay(n, why) { const D = G.story.data, k = `${D.i}:${D.stage}:${why}`; if (D.paid === k) return; D.paid = k; G.cash(n, why); }
  obj(t) { G.ui.objective(t); } note(t) { G.ui.toast(t); } fail(why) { if (!this.dead) this.st.failed(why); return this.w(new Promise(() => {})); }
  mark(x, z, o = {}) { this.st.point = { x, z, r: 1.6, c: 0xffb02e, ...o }; if (o.route !== false) { G.ui.way(x, z, o.name || ''); G.ui.way_.keep = true; } } unmark() { this.st.point = null; G.ui.way(null); }
  /** Send the player somewhere and wait until they are there. */
  async goto(x, z, text, o = {}) { if (text) this.obj(text); const r = o.r || (o.car ? 7 : 2.6); this.mark(x, z, { r: Math.min(r, 3.4), ...o }); let told = -9; await this.until(() => { const P = G.player, near = dist2(P.x, P.z, x, z) < r * r; if (near && (o.car && !P.car || o.foot && P.car && P.speed < 1) && G.time - told > 9) { told = G.time; G.ui.toast(o.car ? 'Come back with a car. Any car.' : 'Get out of the car'); } return near && (!o.car || P.car) && (!o.foot || !P.car) && (!o.stop || P.speed < 1); }); this.unmark(); }
  spot(k, back) { const s = typeof k === 'string' ? SPOT[k] : k; return G.net.walkSpot(s.x, s.z, back ?? 1.8); } kerb(k) { const s = typeof k === 'string' ? SPOT[k] : k; return G.net.kerbSpot(s.x, s.z); } ll(a, b) { return LL(a, b); }

  // people
  async actor(name, x, z, h, o = {}) { const p = await this.w(G.people.cast(name, { x, z, h, ...o })); p.title = o.title; p.voice = o.voice; p.mute = o.mute ?? true; p.fh = h; p.y = G.city.ground(x, z); this.things.push(() => { if (!p.gone) this.st.retire(p); }); return p; }
  extra(o) { const a = G.people._pick(o.x, o.z), p = a && G.people.add(o.name && G.people.av.get(o.name)?.live ? o.name : a.name, { kind: 'cast', ...o }); if (!p) return null; p.title = o.title; p.mute = o.mute ?? true; p.fh = p.h; p.y = G.city.ground(p.x, p.z, p.y); this.things.push(() => { if (!p.gone) this.st.retire(p); }); return p; }
  /** A story line never talks over a chat you are having with somebody else. */
  async say(p, text, o) { if (G.talk.busy && !G.talk.busy.story) await this.until(() => !G.talk.busy || G.talk.busy.story); return this.w(G.talk.line(p === 'danny' ? G.player.p : p, text, o)); } async lines(p, ...L) { for (const t of L) await this.say(p, t); }
  async ask(list, o) { const i = await this.w(G.ui.choose(list, o)); return i; }
  /** A proper conversation, with the camera on it. */
  async scene(p, f, o = {}) { for (const c of this.chasers || []) if (!c.gone && !c.dead) this.release(c); this.chasers = []; G.talk.begin(p, { story: true, ...o }); p.noskip = false; try { await this.wait(.35); await f(); } finally { if (G.talk.busy?.p === p) G.talk.end(p); } }
  /** Hold the picture on what a can see: b, and whatever is happening behind them. */
  async watchFrom(a, b, secs, o = {}) { const P = G.player; P.frozen = true; P.p.stop(); P.p.turnTo(a.x, a.z); G.talk.shot(a, b, { cut: true, ...o }); try { await this.wait(secs); } finally { G.cine = null; P.cam.snap = true; P.frozen = false; } }
  /** Two people talk: strings alternate, starting with p; a leading ">" hands the line to Danny. */
  async talk(p, L) { for (const t of L) await (t[0] === '>' ? this.say('danny', t.slice(1).trim()) : this.say(p, t)); }
  /** A phone call. */
  async phone(name, voice, L, o = {}) { const q = { title: name, voice }, D = G.player.p; await this.until(() => !G.talk.busy); G.talk.call = true; if (!o.now) { G.audio.ui(4); await this.wait(.7); G.audio.ui(4); await this.wait(.6); } if (!G.player.car) D.gesture('cell_phone_talk_01', 99, 3); try { for (const t of L) await (t[0] === '>' ? this.say('danny', t.slice(1).trim(), { g: G.player.car ? null : 'cell_phone_talk_01' }) : this.say(q, t)); } finally { G.talk.call = false; D.gesture(null); } }
  walk(p, pts, v = 1.4, done) { p.brain = (q, dt) => { const g = pts[0]; if (!g) { q.stop(); if (done) { const f = done; done = null; f(); } return; } if (q.go(g.x, g.z, v) < (v > 3 ? 1.1 : .5)) pts.shift(); }; }
  /** Pavement route between two points for somebody on foot. */
  road_(ax, az, bx, bz, side = 1) { const R = G.net.route(ax, az, bx, bz, true), P = []; if (!R) return [{ x: bx, z: bz }]; R.forEach(({ e, d }, i) => { const E = G.net.edges[e], a = i ? (d > 0 ? E.ta : E.len - E.tb) : G.net.project(e, ax, az).s, b = i < R.length - 1 ? (d > 0 ? E.len - E.tb : E.ta) : G.net.project(e, bx, bz).s, n = Math.max(1, Math.ceil(Math.abs(b - a) / 9)), sd = side * d, w = sd > 0 ? E.sr : E.sl; if (E.inner) return; for (let k = 0; k <= n; k++) { const o = G.net.on(E, a + (b - a) * k / n, {}), off = (sd > 0 ? 1 : -1) * ((sd > 0 ? E.hr : E.hl) + (w > 1.3 ? Math.min(1.7, w * .5) : -.6)); P.push({ x: o.x - o.dz * off, z: o.z + o.dx * off }); } }); P.push({ x: bx, z: bz }); return P; }
  foe(p, power = 7) { G.talk.brawl(p, { power }); p.kind = 'cast'; p.keepFoe = true; p.mute = true; } calm(p) { p.foe = false; p.brain = null; lower(p); p.twist = p.bend = 0; p.idle = null; p.stop(); }
  async beat(L) { this.st.tension = .55; await this.until(() => L.every((p) => p.gone || p.dead || p.out || p.down && p.hp < 40)); this.st.tension = 0; for (const p of L) if (!p.gone) { p.foe = false; p.brain = null; } }

  // cars
  car(type, x, z, h, o = {}) { G.fleet.clearSpot(x, z, 8); const c = G.fleet.add(new Car(G.fleet, type, x, z, h, o.tint)); c.keep = true; c.stay = true; c.y = G.city.ground(x, z); if (o.driver !== false) c.setDriver(true, [.03, .03, .04]); c.brain = true; c.in.hb = true; if (o.hp) c.hp = o.hp; this.things.push(() => { if (c.gone || c === G.player.car) { c.keep = c === G.player.car; c.brain = null; return; } c.keep = false; c.brain = null; c.stay = false; if (c.driver && !c.dead) { c.in = { t: 0, b: .5, s: 0, hb: false }; c.crashed = 3; } else if (c.d > 90) G.fleet.remove(c); }); return c; }
  black(x, z, h, o) { return this.car('suv', x, z, h, { tint: [.012, .012, .014], ...o }); }
  /** Someone drives: to a point, or after the player. */
  drive(c, o) { const d = { c, top: 12, ...o }; this.st.drivers = this.st.drivers.filter((q) => q.c !== c); this.st.drivers.push(d); c.in.hb = false; return d; } park(c) { this.st.drivers = this.st.drivers.filter((q) => q.c !== c); c.in = { t: 0, b: 1, s: 0, hb: true }; }
  /** This one has given up: it drives off with the rest of the traffic instead of standing in the road. */
  release(c) { this.park(c); if (c.gone || c.dead) return; c.brain = null; c.keep = c.stay = false; c.in.hb = false; c.crashed = Math.max(c.crashed || 0, 1.5); }
  cab(near = 220) { const P = G.player, c = G.cab; if (P.car?.type === 'taxi' || c && !c.gone && !c.dead && dist2(c.x, c.z, P.x, P.z) < near * near) return P.car?.type === 'taxi' ? P.car : c; const k = G.net.kerbSpot(P.x + rand(-8, 8), P.z + rand(-8, 8)); return G.putCab(k.x, k.z, k.h); }
  /** Seconds on the clock; fails when it runs out. */
  clock(s, why) { this.st.clock = { t: s, why }; } noclock() { this.st.clock = null; G.clock_ = 0; }
  hour(h) { G.hour = h; } sky(k) { this.st.sky = k; G.weather(k); G.view.cloud = { clear: .2, cloudy: .6, rain: .95 }[k]; if (k === 'rain') { G.rain = .7; G.view.wet = .8; } }
  async later(text, f) { G.black = true; await this.w(G.ui.fade(true, .7)); G.ui.card(text, '', 2.4, 'quiet'); await this.w(f?.() || Promise.resolve()); await this.wait(1.5); await this.w(G.ui.fade(false, .9)); G.black = false; }
  async move(k, h) { const s = k.x !== undefined ? k : this.spot(k); await this.w(G.move(s.x, s.z, h ?? s.h)); }
  /** Every solid hit from the player tells on this car, and so does leaning on it, however slow the street. */
  rammed(v, k = 1) { let t = 0; const f = (e) => { if (!e.by || e.a !== v && e.b !== v || e.v < 1.2 || G.time < t) return; t = G.time + .6; v.hp -= (9 + Math.min(e.v, 9) * 3.2) * k; G.fx.burst('glass', 5, v.x, v.y + 1, v.z, 2, 1); }; bus.on('crash', f); this.things.push(() => bus.off('crash', f)); let was = G.time; this.until(() => { const dt = Math.min(.1, G.time - was), c = G.player.car; was = G.time; if (c && c !== v && !v.gone && c.speed > 3) { const dx = v.x - c.x, dz = v.z - c.z, a = Math.abs(dx * c.fx + dz * c.fz), l = Math.abs(dx * c.fz - dz * c.fx); if (a < c.hl + v.hl + .45 && l < c.hw + v.hw + .3) v.hp -= 13 * k * dt; } return v.gone || v.hp < 0; }).catch(() => {}); }
  gauge(label, k) { G.ui.gauge(label, k); }
  /** Lookouts who notice you if you stand in front of them. Calls back with 0..1. */
  watch(L, o = {}) { const W = { L, k: 0, r: o.r || 17, o }; this.st.watchers = W; this.things.push(() => { this.st.watchers = null; G.ui.gauge(null); }); return W; }
  cleanup() { G.police.cap = 5; for (const f of this.things.splice(0)) { try { f(); } catch (e) { console.error(e); } } this.st.drivers = []; this.st.act = null; this.st.point = null; this.st.watchers = null; this.st.clock = null; G.clock_ = 0; this.st.tension = 0; this.st.sky = null; this.st.quiet = false; this.st.traffic = undefined; G.ui.gauge(null); G.ui.way(null); G.player.frozen = false; }
}

install(Scene);

/** The order of the story before the extra chapters went in, to find the right place for an older save. */
const OLD = ['dead', 'disposal', 'interest', 'rocky', 'hands', 'stones', 'shopping', 'tea', 'balance', 'rich', 'refund', 'evidence', 'bus', 'ana', 'fare', 'thirty', 'block', 'wake', 'armoured', 'palm', 'fathers', 'closing'];
export function bringForward(d) { if (d.v !== 3) return d; const k = OLD[d.i]; d.i = k ? AT[k] : AT.meter; if (d.i === AT.dead && !d.stage) d.i = 0; d.stage = 0; d.v = 4; const n = d.i; if (n > AT.locked) Object.assign(d.flags, { den: true, safe: true }); return d; }

export class Story {
  constructor() { bus.on('rose', (p) => { if (p.out && p.kind === 'cast' && !p.gone) { p.out = false; this.retire(p); } }); this.active = null; this.drivers = []; this.point = null; this.friends = new Map(); this.data = this.fresh(); this.tension = 0; this.quiet = false; }
  fresh() { return { v: 4, i: 0, stage: 0, flags: {}, ending: null }; }
  get chapter() { return this.data.i; } get next() { return MISSIONS[this.data.i]; } get busy() { return !!this.active; }
  begin() { const m = this.next; if (m && m.auto && !this.active) this.start(m, this.data.stage || 0); }
  summary() { const m = this.next; if (this.active) return `${this.active.m.name}: ${this.active.m.about}`; if (!m) return ENDING[this.data.ending]?.after || 'The city is yours.'; return `Next: ${m.name}. ${m.lead || ''}`; }
  hint() { const m = this.next; return this.active ? '' : m ? m.lead : 'No missions left. Drive, talk, wander.'; }

  // ------------------------------------------------------------ running a mission
  async start(m, stage = 0) {
    if (this.active || G.multi) return; G.jobs.off(); G.job?.cancel(); G.player.carry = null; const S = this.active = new Scene(this, m), side = m.side; this.data.paid = null; if (!side) this.data.stage = stage; S.on = {}; this.quiet = !side; if (!side) this._arm(this.data.i); if (!stage) { G.ui.card(m.name, m.about, 4.5, 'title'); G.audio.ui(3); } G.police.clear(true);
    try { for (let i = stage; i < m.stages.length; i++) { if (!side) { this.data.stage = i; if (i > stage) G.save(); } await m.stages[i].run(S); if (S.dead) return; } } catch (e) { if (e !== STOP && !e?.cut) { console.error(e); G.err = String(e?.stack || e); this.failed('Something went wrong'); } else if (e?.cut && !S.dead) this.failed('That got interrupted'); return; }
    S.dead = true; S.cleanup(); this.active = null; if (side) { this.data.crime = this.data.crime || { own: {}, robbed: {}, sold: 0, jobs: 0 }; if (!m.fun) this.data.crime.jobs++; } else { this.data.i++; this.data.stage = 0; } G.ui.objective(null); if (m.pay) G.cash(m.pay); G.audio.ui(3); G.ui.card(m.done || 'Done', m.pay ? money(m.pay) : '', 4.5, 'title'); G.save(); this.settle = 6; m.after?.(this);
  }
  /** Put the player back at the last checkpoint. */
  async failed(why) {
    const S = this.active; if (!S || S.dead || G.outing) return; const m = S.m, i = this.data.stage; S.dead = true; S.end(STOP); G.talk.cut(); if (G.talk.busy) G.talk.end(G.talk.busy.p); G.ui.choose(null); S.cleanup(); this.active = null; G.ui.objective(null); G.ui.card(why, m.side ? '' : 'Back to the last checkpoint', 3.4, 'end'); G.police.clear(true); if (m.side) return; G.black = true; if (!G.ui.black.classList.contains('on')) { await G.wait(1.3); await G.ui.fade(true, .7); } G.police.clear(true); if (G.photoOn) G.photo(false); await G.until(() => !G.inside.busy); G.inside.fresh_ = true; await this.place(m, i); await G.ui.fade(false, .8); G.black = false; this.start(m, i);
  }
  spot(k) { const w = G.net.walkSpot(SPOT[k].x, SPOT[k].z, 1.8); return { x: w.x - Math.cos(w.h) * 3, z: w.z + Math.sin(w.h) * 3, h: w.h + Math.PI / 2 }; }
  async place(m, i) { const g = m.stages[i], a = typeof g.at === 'function' ? g.at() : g.at ? this.spot(g.at) : null, p = G.player.p; G.heal(); if (a) { await G.move(a.x, a.z, a.h); G.heal(); if (g.car !== false) { const k = G.net.kerbSpot(a.x + 10, a.z + 4), c = G.putCab(k.x, k.z, k.h); if (g.car) G.player.sit(c); } } if (g.hour !== undefined) G.hour = g.hour; }
  retry() { if (this.active) this.failed('Starting again'); }
  async abandon() { const S = this.active; if (!S) return; if (G.inside.busy) await G.until(() => !G.inside.busy); if (this.active !== S) return; S.dead = true; S.end(STOP); G.talk.cut(); if (G.talk.busy) G.talk.end(G.talk.busy.p); G.ui.choose(null); S.cleanup(); this.active = null; if (!S.m.side) this.data.stage = 0; G.ui.objective(null); G.black = false; G.ui.fade(false, .3); G.ui.toast('Mission left. It will be waiting for you.'); if (this.next?.auto) this.settle = 40; }
  /** A character steps back into the crowd. */
  retire(p) { p.foe = false; p.keepFoe = false; p.brain = null; lower(p); p.twist = p.bend = 0; p.noskip = false; if (p.dead) return; if (G.city.room) { G.inside.settle(p); return; } if (p.off || p.d > 45 || p.av.keep) { if (p.d > 26 || p.off) G.people.remove(p); else { const go = () => { if (p.gone) return; if (p.d > 40 || !G.people._seen(p, G.player, G.player.yaw)) G.people.remove(p); else G.after(1.5, go); }; const t = G.people._pt(G.net.nearest(p.x, p.z).e, G.net.nearest(p.x, p.z).s, 1, .5, {}); p.brain = (q) => { q.go(t.x + Math.sin(q.seed * 6) * 60, t.z + Math.cos(q.seed * 6) * 60, 1.4); }; p.mute = true; G.after(5, go); } } else { p.kind = 'crowd'; p.state = 'walk'; p.q = []; G.people.flee(p, p.x + .1, p.z, .1); } }

  // ------------------------------------------------------------ friends around town
  /** Where a friend waits: on the pavement nearest their place, which can be a whole park away from the middle of it. */
  _post(k) { const L = this.posts || (this.posts = {}), F = FRIENDS[k], s = SPOT[F.at]; const close = dist2(s.x, s.z, G.player.x, G.player.z) < 120 * 120; if (L[k] && (L[k].sure || !close)) return L[k]; const w = G.net.walkSpot(s.x, s.z, F.back ?? 2.6); w.sure = close; const y = G.city.terrain(w.x, w.z), c = Math.cos(w.h), n = Math.sin(w.h);
    // beside a door, never in front of it: whoever stands in a doorway is in the way of it, and it of them
    const door = PLACES.some((D) => { if (D.shut || D.x === undefined || Math.abs(D.x - w.x) + Math.abs(D.z - w.z) > 160) return false; const d = G.inside.doorOf(D); return d && Math.hypot(d.x - w.x, d.z - w.z) < 3; }), want = (F.side || 0) + (door ? F.side < 0 ? -2.4 : 4.2 : 0); if (!want) return L[k] = w;
    for (const d of [want, -want, want * 1.35, -want * 1.35]) { const q = { ...w, x: w.x + c * d, z: w.z - n * d }, a = q.x, b = q.z; G.city.push(q, .35, y + .8); if (Math.hypot(q.x - a, q.z - b) < .5) return L[k] = q; } return L[k] = w; }
  /** Does E mean the person in front of you rather than the door behind them? Whoever has your next mission comes first, unless you are right on the doorstep. */
  _talkFirst(q) { if (!q || !q.onTalk || G.city.room) return false; const P = G.player, d = G.inside._entrance()?.at; if (!d) return true; const a = Math.hypot(q.x - P.x, q.z - P.z), b = Math.hypot(d.x - P.x, d.z - P.z); return a < b || b > 1.3 && !!this.next?.who && this.friends.get(this.next.who)?.p === q; }
  _friends() { if (G.city.room) return; const P = G.player; for (const [k, F] of Object.entries(FRIENDS)) { const s = this._post(k), d = Math.hypot(s.x - P.x, s.z - P.z), q = this.friends.get(k), want = d < 85 && !this.active && !(F.gone && F.gone(this.data)); if (want && !q) { if (G.talk.busy) continue; for (const old of G.people.list.filter((o) => o.kind === 'cast' && o.who === F.w && !o.onTalk && !o.gone && o !== P.p)) G.people.remove(old); /* whoever the last mission left standing */ const w = { ...s }, r = { p: null }; this.friends.set(k, r); G.people.cast(F.who, { x: w.x, z: w.z, h: w.h, title: F.name }).then((p) => { if (!p) { this.friends.delete(k); return; } if (this.friends.get(k) !== r) { G.people.remove(p); return; } r.p = p; p.who = F.w; p.god = true; p.title = F.name; p.voice = F.voice; p.fh = w.h; p.home = w; p.idle = F.idle; p.y = G.city.ground(w.x, w.z, w.y); p.brain = (a, dt) => { const n = Math.hypot(a.home.x - a.x, a.home.z - a.z); if (n > .6 && !G.talk.busy) a.go(a.home.x, a.home.z, 1.3); else { a.stop(); if (!G.talk.busy) a.fh = a.d < 5 ? Math.atan2(P.x - a.x, P.z - a.z) : a.home.h; } a.look = a.d < 9 ? P.p : null; }; p.onTalk = () => this._friend(k, F, p); }).catch((e) => { console.error(e); if (this.friends.get(k) === r) this.friends.delete(k); }); } else if (q && q.p && (d > 115 || (this.active && !this.active.keepFriend) || q.p.gone)) { if (!q.p.gone && (q.p.d > 24 || q.p.gone)) G.people.remove(q.p); else if (!q.p.gone) { if (this.active) G.people.remove(q.p); else continue; } this.friends.delete(k); } } }
  /** Never send anyone to a gunfight with empty pockets: Danny scrapes together a few rounds first. */
  _arm(i) { const P = G.player, min = [[AT.rocky, 'pistol', 36], [AT.stones, 'smg', 64], [AT.rich, 'shotgun', 12]]; let n = 0; for (const [k, w, q] of min) { if (i < k) continue; const g = P.guns[w]; if (!P.own[w]) { P.own[w] = true; g.mag = 0; } const d = q - g.mag - g.ammo; if (d > 0) { g.ammo += d; n++; } } if (n) G.ui.arm(); }
  async _friend(k, F, p) { const m = this.next; if (m && m.who === k && !G.police.heat) { const yes = m.gate ? await m.gate(p) : true; if (!yes) return; G.talk.end(p); this.friends.delete(k); this.giver = p; p.onTalk = null; this.start(m, this.data.stage || 0); return; } const n = this.data.i, L = F.chat(n, this.data), on = { [F.w]: p }; const seen = this.data.flags['c_' + k + n] || 0; this.data.flags['c_' + k + n] = seen + 1; await speak(L[seen % L.length], on); if (F.shop) await F.shop(p); else { const c = await G.talk.ask(['Tell me more.', 'Look after yourself.']); if (c === 0) await speak(L[(seen + 1) % L.length], on); await speak(F.bye, on); } }
  contacts() {
    const n = this.data.i, L = [], oskar = n <= AT.block, free = () => { if (this.active && !this.active.m.free) { G.ui.toast('Nobody picks up'); return false; } return true; };
    L.push({ name: oskar ? 'Oskar' : 'Roz', role: 'Bring my cab round. $15', call: async () => { if (!free()) return; await speak(pick(oskar ? ['oskar: Again? Fine. It will be round the corner. Do not bleed on it.', 'oskar: I am eating. Two minutes.'] : ['roz: What did you do to the last one? Never mind. Two minutes.'])); await G.wait(3); const P = G.player, k = G.net.kerbSpot(P.x + rand(-18, 18), P.z + rand(-18, 18)); if (P.car) return; G.putCab(k.x, k.z, k.h); G.ui.way(k.x, k.z, 'Your cab'); G.cash(-15, 'Garage'); } });
    L.push(...G.crime.contacts()); if (n > AT.interest) L.push({ name: 'Mrs. Liang', role: 'Buy a business: see her on Mott Street', call: async () => { const s = SPOT.liang; G.ui.way(s.x, s.z, s.name); await speak('liang: You do not telephone money. You come and visit it.'); } }); return L;
  }

  // ------------------------------------------------------------ every frame
  update(dt) {
    if ((this.ft = (this.ft || 0) - dt) < 0) { this.ft = .5; this._friends(); } if (G.multi) return; if (this.settle > 0) { this.settle -= dt; if (this.settle <= 0 && !this.active && this.next?.auto && !G.black && G.mode !== 'title') { if (G.police.heat || G.talk.busy || G.job) this.settle = 4; else this.start(this.next, 0); } }
    for (const d of this.drivers) { const c = d.c; if (c.gone || c.dead || c === G.player.car) continue; const P = G.player; let x = d.x, z = d.z; if (d.chase) { x = P.x; z = P.z; if (d.ram && P.car) c.target = P.car; } let top = d.top; if (d.speed) top = d.speed(c); const D = Math.hypot(x - c.x, z - c.z); if (D < (d.r || 6) && !d.chase) { c.in = { t: 0, b: 1, s: 0, hb: c.speed < 2 }; if (!d.there) { d.there = true; d.done?.(); } continue; } if (d.law && this._law(c, dt)) continue; if (d.chase && !d.ram && D < (d.gap || 14)) top = Math.min(top, P.speed); G.fleet.pilot(c, x, z, top, dt, !d.law); if (d.shoot && !d.c.dead) G.arms.carFire(c, d, dt); if (d.law && c.in.t > 0 && c.fwd > top + 1) c.in.t = 0; }
    const W = this.watchers; if (W) { let see = 0; const P = G.player; for (const p of W.L) { if (p.down || p.gone || p.dead) continue; const d = Math.hypot(P.x - p.x, P.z - p.z); if (d > W.r) continue; const a = Math.abs(wrap(Math.atan2(P.x - p.x, P.z - p.z) - p.h)); if (a > 1.0 && d > 3.2) continue; if (!G.city.clear(p.x, p.y + 1.6, p.z, P.x, P.y + 1.2, P.z)) continue; see = Math.max(see, (1.25 - d / W.r) * (P.speed > 4 ? 1.5 : 1)); } W.k = clamp(W.k + (see ? dt * see * .75 : -dt * .16), 0, 1); G.ui.gauge(W.k > .02 ? W.o.label || 'Noticed' : null, W.k); if (W.k >= 1) { this.watchers = null; W.o.caught?.(); } }
    if (this.clock) { G.clock_ = this.clock.t -= dt; if (this.clock.t <= 0) { const w = this.clock.why; this.clock = null; G.clock_ = 0; this.failed(w); } }
  }
  /** Obey lights and queues, the way someone with nothing to hide would. */
  _law(c, dt) { const N = G.net, r = N.nearest(c.x, c.z); if (!r) return false; const E = N.edges[r.e], o = N.on(E, r.s, {}), d = o.dx * c.fx + o.dz * c.fz > 0 ? 1 : -1, rest = d > 0 ? E.len - r.s - E.tb : r.s - E.ta; let halt = rest > 3 && rest < 5 + c.fwd * 1.3 + c.hl && Math.abs(o.dx * c.fx + o.dz * c.fz) > .85 && N.state(r.e, d, G.fleet.time) === 2; for (const q of G.fleet.cars) { if (q === c) continue; const dx = q.x - c.x, dz = q.z - c.z, a = dx * c.fx + dz * c.fz, l = Math.abs(dx * c.fz - dz * c.fx); if (a > 0 && a < c.hl + q.hl + 2.2 + c.fwd * .9 && l < 1.5 && q.fx * c.fx + q.fz * c.fz > .6 && q.speed < c.speed + .5) { halt = true; break; } } if (!halt) { c.lawT = 0; return false; } c.lawT = (c.lawT || 0) + dt; if (c.lawT > (c.patience || 9)) return false; c.in = { t: 0, b: clamp(c.fwd * .16, .25, 1), s: 0, hb: c.fwd < .5 }; return true; }
  action(car, q) { this.talks = false; const a = this.act && !G.talk.busy ? this.act() : null; if (G.city.room) return a || (G.talk.busy ? null : G.inside.action()); if (this.act && !G.talk.busy) return a; if (this._talkFirst(q)) { this.talks = true; return null; } return G.crime.action() || G.inside.action() || G.fun.action(); }
  beacons() { const L = []; if (G.multi) return L; if (this.point) L.push(this.point); else if (!this.active && this.next && this.next.who) { const w = this.friends.get(this.next.who)?.p || this._post(this.next.who); L.push({ x: w.x, z: w.z, r: 1.1, c: 0xffb02e, i: 'talk', name: this.next.name }); } return L; }
  draw(F) { for (const p of G.people.list) if (p.carry && p.vis && !p.down) { if (p.carry === 'pistol') { p.grip = 4; fist(p, F, 'pistol'); continue; } const J = G.people.joint(p, 1); F.hold(p.carry, J.x, J.y, J.z, p.h); } }
}
