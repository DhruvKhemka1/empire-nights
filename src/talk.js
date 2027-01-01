// Conversations: with anyone on the street, with vendors, with the police, and for every scene in the story.
import { box, lower } from './grip.js';
import * as THREE from 'three';
import { G, hit, mouse } from './g.js';
import { bus, clamp, damp, rand, pick, chance, hash, dist2, lerp, wrap, smooth, money } from './core.js';
import { TEMPER, FIRST, BANKS, HOOD, STORYTALK, JOKES, NICE, ROB, CHAT, VENDOR, COP, PLEA, DANNY, DISPATCH } from './lines.js';
import { ARMS } from './arms.js';
import { script } from './kit.js';
import { hoodAt, LANDMARKS, HOSPITALS, bearing, inches, nearestOf } from './places.js';

export const CUT = { cut: true };
const LOOKS = { warm: 'Friendly stranger', rushed: 'Someone in a hurry', wry: 'Dry-looking stranger', wary: 'Wary stranger', dreamy: 'Somebody daydreaming', gruff: 'Gruff stranger' };
const TALKS = { warm: 'gestic_talk_relaxed_01', rushed: 'gestic_talk_nervous_01', wry: 'gestic_talk_neutral_02', wary: 'gestic_talk_neutral_01', dreamy: 'gestic_talk_relaxed_01', gruff: 'gestic_talk_neutral_01', angry: 'gestic_talk_angry_01', excited: 'gestic_talk_excited_01' };
const LIP = { a: ['aa', .8], e: ['E', .8], i: ['I', .8], y: ['I', .6], o: ['O', .9], u: ['U', .9], w: ['U', .8], m: ['PP', 1], b: ['PP', 1], p: ['PP', 1], f: ['FF', 1], v: ['FF', 1], r: ['O', .35], l: ['aa', .35], t: ['E', .3], d: ['E', .3], s: ['I', .4], n: ['E', .25], k: ['aa', .3], g: ['aa', .3], h: ['aa', .45], c: ['I', .35], j: ['U', .5] };

export class Talk {
  constructor() {
    this.busy = null; this.now = null; this.barkT = 0; const B = (p, k) => { this.persona(p); this.bark(p, this.choose(p, BANKS[k]), true); };
    bus.on('bump', (p) => chance(.8) && B(p, 'BUMP')); bus.on('dodge', (p) => chance(.6) && B(p, 'DODGE')); bus.on('scream', (p) => { G.audio.shout(p); if (chance(.35)) B(p, 'FLEE'); }); bus.on('rose', (p) => p.kind === 'crowd' && B(p, 'ROSE')); bus.on('jacked', (p) => { B(p, 'JACKED'); G.after(3, () => this.mutter('steal', .5)); }); bus.on('chatter', (p, q) => this._chatter(p, q)); bus.on('hurt', (p, d, by) => { if (this.busy && !this.busy.story && (p === this.busy.p || p.kind === 'player')) this.cut(); if (p.me) p.me.mood = -1; if (p.kind === 'player' && d > 6) this.mutter('hurt', .3); }); bus.on('died', (p, by) => { if (p.gunner && by === G.player.p) this.mutter('kill', .3); }); bus.on('crash', (e) => { if (e.by && e.v > 9) this.mutter('crash', .4); }); bus.on('reload', () => this.mutter('reload', .12));
  }
  /** Danny, to nobody in particular. Never over somebody else, and not often. */
  mutter(k, odds = 1) { if (!chance(odds) || this.now || this.busy || this.call || G.time < (this.mutT || 0) || G.mode !== 'play' && G.mode !== 'sim' || G.player.p.down) return; this.mutT = G.time + 14; const q = script(this.fresh(DANNY[k])); G.audio.say(q.text, { who: 'danny', hot: q.hot, side: true }); if (G.player.p.vis) G.ui.bubble(G.player.p, q.text, 2.2); }
  /** Police radio chatter, when they are after him. */
  radio(L = DISPATCH) { if (this.now || this.call || G.time < (this.radT || 0)) return; this.radT = G.time + rand(16, 30); const q = script(this.fresh(L)); G.audio.say(q.text, { who: q.who, side: true, phone: true, vol: .7 }); }
  /** Not the same line twice in a row. */
  fresh(L) { this.seen = this.seen || new Map(); let b = null, bs = 1e18; for (const t of L) { const s = (this.seen.get(t) ?? -1e9) + rand(0, 1); if (s < bs) { bs = s; b = t; } } this.seen.set(b, G.time + 1e5); return b; }
  /** A line this person has a recording of, and has not said lately. */
  choose(p, L) { const w = this.who(p), H = L.filter((t) => script(t) || G.audio.has(w, t)); return this.fresh(H.length ? H : L); }
  who(p) { if (p === G.player.p) return 'danny'; return p.voice?.who || p.me?.voice.who || (p.kind === 'cop' ? 'cop1' : null); }
  /** Say something from a bank: of(p, 'BYE') uses the temper's own list where there is one. */
  of(p, k, o) { const B = typeof k === 'string' ? BANKS[k] : k, L = Array.isArray(B) ? B : B[this.persona(p).temper], t = this.choose(p, L), q = script(t); return this.line(q?.who === 'danny' ? G.player.p : p, q ? q.text : t, { ...o, hot: q?.hot || o?.hot }); }
  // ------------------------------------------------------------ who they are
  persona(p) {
    if (p.me) return p.me; const s = p.seed, r = (k) => hash(s, k, 3), n = p.av.name, N = FIRST[p.g], temper = TEMPER[Math.floor(r(2) * 6)];
    return (p.me = { job: [n.startsWith('Business') ? 'office' : n.startsWith('Chef') ? 'cook' : n.startsWith('Construction') ? 'ironworker' : 'local'], temper, name: N[Math.floor(r(3) * N.length)], mood: .15 + r(4) * .5, need: r(5) < .30 ? pick(['parcel', 'ride', 'parcel']) : null, asked: 0, cash: Math.round(6 + r(7) * r(8) * 90), voice: { female: p.g === 'f', seed: r(6), who: `${p.g === 'f' ? 'f' : 'm'}_${temper}` } });
  }
  title(p) { if (p === G.player.p) return 'Danny'; if (p.title) return p.title; if (!p.me) return p.kind === 'vendor' ? 'Vendor' : p.kind === 'cop' ? 'Officer' : 'Stranger'; return p.me.known ? p.me.name : LOOKS[p.me.temper]; }
  voice(p) { return p === G.player.p ? { female: false, seed: .31, pick: .42, who: 'danny' } : p.voice || p.me?.voice || { female: p.g === 'f', seed: hash(p.seed ?? .5, 6, 3) }; }

  // ------------------------------------------------------------ one line of speech
  /** Someone speaks: voice, subtitles, lips and hands. Resolves when they finish or you skip. */
  line(p, text, o = {}) {
    if (this.now) this._done(); return new Promise((res, rej) => { const inWorld = p.av && !p.hide, out = inWorld && !(p.seat && p.seat.c === G.player.car), secs = G.audio.say(text, { ...this.voice(p), hot: o.hot, phone: !inWorld, x: out ? p.x : undefined, z: out ? p.z : undefined, ...(o.voice || {}) }); this.now = { p, text, t: 0, secs, res, rej, u: G.audio.last }; G.audio.last = null; G.ui.sub(o.name || this.title(p), text, p === G.player.p); if (inWorld) { p.speaking = true; const m = p.me?.mood ?? .3; if (!p.over || p.over.name.startsWith('gestic')) p.gesture(o.g ? TALKS[o.g] || o.g : o.hot ? (chance(.6) ? TALKS.angry : TALKS.excited) : m < -.2 ? TALKS.angry : TALKS[p.me?.temper] || pick(['gestic_talk_neutral_01', 'gestic_talk_neutral_02', 'gestic_talk_relaxed_01']), 60, 3); p.express = o.face || (o.hot ? { browDown: .9, frown: .5 } : m > .55 ? { smile: .5 } : m < -.2 ? { browDown: .8, frown: .5 } : { smile: .12 }); } });
  }
  _done() { const n = this.now; if (!n) return; this.now = null; const p = n.p; if (p.av) { p.speaking = false; p.mouth = {}; if (p.over && p.over.name.startsWith('gestic_talk')) p.gesture(null); } G.ui.sub(null); n.res(); }
  _lips(n, dt) { n.t += dt; const p = n.p, u = n.u, live = u && u.began && !u.over; const lev = u?.level ? u.level() : 1, len = u?.level ? n.secs : live || u?.over ? Math.max(n.secs * .92, .5) : n.secs, k = n.t / len; if (p.av && !p.hide) { const i = Math.floor(k * n.text.length), c = (n.text[i] || ' ').toLowerCase(), q = LIP[c], m = p.mouth || (p.mouth = {}); for (const a in m) m[a] = 0; if (q && k < 1) m[q[0]] = q[1] * lev; if (lev !== 1 && k < 1) m.aa = Math.max(m.aa || 0, lev * .5); } const skip = !n.p.noskip && n.t > .22 && (hit.has('Space') || hit.has('Enter') || (this.busy && mouse.lh)); if (skip) { hit.delete('Space'); hit.delete('Enter'); G.audio.hush(); this._done(); return; } if (u && u.began ? u.over && n.t > .5 || n.t > n.secs * 2.2 + 2 : n.t > n.secs + .35) this._done(); }
  /** Offer choices; resolves to the index picked. */
  async ask(list, o) { const i = await G.ui.choose(list.map((l) => (typeof l === 'string' ? l : l[0])), o); if (i < 0) throw CUT; return i; }
  cut() { if (!this.busy) return; this.busy.cut = true; G.audio.hush(); G.ui.choose(null); const n = this.now; if (n) { this.now = null; if (n.p.av) { n.p.speaking = false; n.p.mouth = {}; n.p.gesture(null); } G.ui.sub(null); n.rej(CUT); } }
  /** Danny says it, then the next person. Strings starting with a name go to that person. */
  async say(p, ...L) { for (const t of L) await this.line(p, t); }

  // ------------------------------------------------------------ scenes and cameras
  begin(p, o = {}) { const P = G.player; this.busy = { p, cut: false, story: o.story }; G.people.safe = o.story ? p : null; P.frozen = true; P.p.stop(); p.stop?.(); P.p.mx = P.p.mz = 0; if (p.kind === 'crowd') { G.people._break(p); p.prior = p.state; p.state = 'talk'; } p.idle = null; p.gesture(null); p.close = P.p.close = true; p.look = P.p; P.p.look = p; p.turnTo(P.x, P.z); if (!P.car) { P.p.turnTo(p.x, p.z); let ux = P.x - p.x, uz = P.z - p.z, d = Math.hypot(ux, uz); if (d < .25) { ux = Math.cos(p.h); uz = -Math.sin(p.h); d = 1; P.p.x = p.x + ux * .3; P.p.z = p.z + uz * .3; } const D = o.dist || 1.35, face = Math.atan2(-ux, -uz), near = Math.hypot(P.x - p.x, P.z - p.z); if (near > D + .4 || near < D - .25) { const q = { x: p.x + ux / d * D, z: p.z + uz / d * D }; G.city.push(q, .3, p.y + .8); P.auto = { x: q.x, z: q.z, r: .16, v: near < D ? 1.0 : 1.6, h: face, face: near < D ? face : undefined }; } } if (o.cam !== false && !P.car) this.shot(P.p, p, o); }
  end(p) { const P = G.player; if (this.now) this._done(); this.busy = null; G.people.safe = null; P.frozen = false; P.auto = null; P.p.look = null; P.p.close = false; P.p.express = null; if (p) { p.close = false; p.speaking = false; p.express = null; p.gesture(null); p.look = null; if (p.kind === 'crowd' && p.state === 'talk') { p.state = 'done'; p.look = P.p; p.lookT = 1.6; } } G.ui.choose(null); this.release(); }
  /** Frame b's face over a's shoulder. */
  shot(a, b, o = {}) { const C = G.cine || { p: G.view.camera.position.clone(), l: null, f: G.view.camera.fov, k: 0 }; if (!C.l) { C.l = new THREE.Vector3(0, 0, -1).applyQuaternion(G.view.camera.quaternion).multiplyScalar(2.5).add(C.p); } C.a = a; C.b = b; C.o = o; C.side = o.side || (this._open(a, b, -1) >= this._open(a, b, 1) ? -1 : 1); C.speed = o.cut ? 99 : 5; G.cine = C; }
  /** How good would the picture be from over this shoulder? Open street behind them beats a wall filling half the frame. */
  _open(a, b, s) {
    const C = G.city, h = Math.atan2(b.x - a.x, b.z - a.z), y = a.y + 1.65, x = a.x - Math.sin(h) * .72 + Math.cos(h) * .46 * s, z = a.z - Math.cos(h) * .72 - Math.sin(h) * .46 * s; if (!C.clear(a.x, y, a.z, x, y, z)) return -5;
    let k = 0; for (const [t, w, m] of [[.22, 1, 9], [.40, 1.2, 7], [.62, .9, 5]]) { const q = h + t * s; k += w * C.ray(x, y, z, Math.sin(q), 0, Math.cos(q), m) / m; } for (const c of G.fleet.cars) if (dist2(c.x, c.z, x, z) < 5) k -= 1.5; return k;
  }
  release() { if (!G.cine) return; const P = G.player, b = G.cine.b; if (!P.car && b) { P.yaw = Math.atan2(b.x - P.x, b.z - P.z); P.pitch = .05; } G.cine = null; P.cam.snap = false; this.back = .45; }
  camera(dt) {
    const C = G.cine, cam = G.view.camera; if (!C) return false; if (C.free) { C.free(dt, cam); cam.updateMatrixWorld(); return true; } const { a, b } = C, h = Math.atan2(b.x - a.x, b.z - a.z), d = Math.hypot(b.x - a.x, b.z - a.z), ya = a.y + 1.62 * (a.scale || 1), yb = b.y + 1.58 * (b.scale || 1) - (b.dip || 0), s = C.side, ox = Math.cos(h) * s, oz = -Math.sin(h) * s, back = C.o.back ?? .72, sd = C.o.sd ?? .46; const T = C.T || (C.T = new THREE.Vector3()), L = C.L || (C.L = new THREE.Vector3()); T.set(a.x - Math.sin(h) * back + ox * sd, ya + .10, a.z - Math.cos(h) * back + oz * sd); const m = G.city.ray(a.x, ya, a.z, T.x - a.x, 0, T.z - a.z, 1); if (m < .98) T.set(a.x + (T.x - a.x) * m * .7, T.y, a.z + (T.z - a.z) * m * .7); L.set(b.x + ox * .16, yb - .02, b.z + oz * .16);
    const k = 1 - Math.exp(-C.speed * dt); C.p.lerp(T, k); C.l.lerp(L, k); C.f = lerp(C.f, C.o.fov ?? clamp(46 - d * 3, 30, 40), k); cam.position.copy(C.p); const g = G.city.ground(C.p.x, C.p.z, C.p.y) + .3; if (cam.position.y < g) cam.position.y = g; cam.up.set(0, 1, 0); cam.lookAt(C.l); if (Math.abs(cam.fov - C.f) > .02) { cam.fov = C.f; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); G.player.cam.fov = C.f; return true;
  }

  // ------------------------------------------------------------ who could you talk to?
  target() { const P = G.player, p = P.p; if (P.car || p.down || this.busy || this.call) return null; let b = null, bs = 1e9; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), next = G.story.active ? null : G.story.friends.get(G.story.next?.who)?.p; for (const q of G.people.list) { if (q === p || q.off || q.down || q.dead || q.state === 'rise' || q.foe || q.mute || q.mate) continue; if (!q.onTalk && !(q.calling && q.calling.on) && q.kind !== 'vendor' && q.kind !== 'cop' && q.kind !== 'crowd') continue; const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > (q.kind === 'crowd' ? 2.7 : 3.2)) continue; if (q.kind === 'cop' && G.police.heat) continue; if ((q.state === 'flee' || q.state === 'dodge') && !q.calling) continue; const s = d - (dx * fx + dz * fz) / (d || 1) * 1.1 - (q.onTalk ? 2 : 0) - (next && q === next ? 2 : 0); if (s < bs) { bs = s; b = q; } } return b; }
  verb(q) { return q.calling && q.calling.on ? 'Talk them out of the call' : q.kind === 'vendor' ? 'Order something' : q.verb || (q.me?.known ? `Talk to ${q.me.name}` : q.title ? `Talk to ${q.title}` : 'Talk'); }
  start(q) { if (q.ghost && q.kind === 'crowd') { G.multi.claim(q, (e) => { if (!this.busy && !e.down && dist2(e.x, e.z, G.player.x, G.player.z) < 25) this.start(e); }); return; } const go = q.onTalk ? () => q.onTalk(q) : q.calling && q.calling.on ? () => this._caller(q) : q.kind === 'vendor' ? () => this._vendor(q) : q.kind === 'cop' ? () => this._cop(q) : q.kind === 'crowd' ? () => this._stranger(q) : null; if (!go) return; G.stats.talks++; this.run(q, go); }
  async run(q, f, o) { this.begin(q, o); try { await f(); } catch (e) { if (e !== CUT) { console.error(e); } } finally { if (this.busy && this.busy.p === q) this.end(q); } }

  // ------------------------------------------------------------ a stranger
  async _stranger(p) {
    const M = this.persona(p), O = (k, o) => this.of(p, k, o), F = { warm: { smile: .6 }, wry: { smile: .3, browUp: .4 }, wary: { browDown: .4 }, gruff: { browDown: .5 }, dreamy: { browUp: .5 }, rushed: { browUp: .3 } }[M.temper]; if (M.mood < -.25 || p.wronged && G.time - p.wronged < 200) { await O('NOWAY', { hot: true }); return; } await O(M.met ? 'AGAIN' : 'GREET', { face: F }); M.met = true; let n = 0;
    for (;;) {
      if (M.need && (M.asked > 1 || n > 0) && !M.offered && !G.job && !G.story?.busy) { M.offered = true; if (await G.jobs.offer(p, M.need)) return; }
      const c = await this.ask([M.asked === 0 ? 'How’s it going?' : 'What else?', 'Heard anything?', M.temper === 'gruff' ? 'You seem fun.' : 'Hey, listen…', 'See you.']);
      if (c === 0) { const a = M.asked++; M.known = true; if (a === 0) { await O('HOW', { face: F }); if (chance(.5)) await O(BANKS.WEATHER[G.rain > .2 ? 'rain' : G.view.night > .5 ? 'night' : G.hour < 11 ? 'morning' : 'heat']); } else if (a < 3) await O('MORE', { face: F }); else { await O('BYEBYE'); return; } M.mood += .1; }
      else if (c === 1) { const q = await this.ask(['What’s the word on the street?', `What’s the deal with ${hoodAt(p.x, p.z).replace(/^(Financial|Garment|Theater|Flatiron|Meatpacking|Civic|Lower East|Upper)/, 'the $1')}?`, 'Which way to…', 'Never mind.']); if (q === 0) { const i = G.story?.chapter || 0, L = STORYTALK[i > 21 ? 5 : i > 16 ? 4 : i > 12 ? 3 : i > 7 ? 2 : i > 2 ? 1 : 0], hot = G.police.lastHot && G.time - G.police.lastHot.t < 400; await O(hot && chance(.6) ? 'HOT' : i && chance(.55) ? L : 'RUMOUR'); } else if (q === 1) { const h = HOOD[hoodAt(p.x, p.z)]; await O(h && G.audio.has(this.who(p), h) ? [h] : 'HOODX'); } else if (q === 2) await this._way(p); }
      else if (c === 2) { const q = await this.ask(['[Say something nice]', 'Want to hear a joke?', '[Rob them] Give me your wallet.', 'Never mind.']); if (q === 0) { await O(NICE); await O('NICED', { face: { smile: .9 } }); M.mood += .2; G.rep(1); } else if (q === 1) { await O(JOKES, { g: 'relaxed' }); await O('JOKED', { g: M.temper === 'gruff' ? null : 'gestic_laugh_low', face: { smile: 1 } }); M.mood += .15; } else if (q === 2) { await this._rob(p, M); return; } }
      else { await O('BYE', { face: F }); if (M.mood > .7 && !M.gift && chance(.4)) { M.gift = true; const me = G.player.p; await O('GIFT'); me.hp = Math.min(me.max, me.hp + 25); G.ui.toast('A stolen pretzel. You feel better.'); } return; }
      n++; if (M.temper === 'rushed' && n > 3) { await O('BYEBYE'); return; }
    }
  }
  async _way(p) {
    const me = G.player.p, st = G.city.meta.stations.map((s) => ({ name: s.name, lines: s.lines, ...nearestOf(s.p.map(([x, z]) => ({ x, z })), p.x, p.z) })), sub = nearestOf(st, p.x, p.z), far = LANDMARKS.filter((l) => { const d = Math.hypot(l.x - p.x, l.z - p.z); return d > 220 && d < 1600 && !G.beenTo?.has(l.name); }).sort((a, b) => dist2(a.x, a.z, p.x, p.z) - dist2(b.x, b.z, p.x, p.z)), see = far.length ? far[Math.min(far.length - 1, Math.floor(rand(0, 3)))] : pick(LANDMARKS), doc = nearestOf(HOSPITALS, p.x, p.z);
    const c = await this.ask(['The subway?', 'Somewhere worth seeing?', 'A hospital?', 'Never mind.']); if (c === 3) return; const T = c === 0 ? sub : c === 1 ? see : doc, d = Math.hypot(T.x - p.x, T.z - p.z); p.turnTo(T.x, T.z); p.gesture('gestic_talk_neutral_02', 6, 3); await this.of(p, d < 70 ? 'LOOKSEE.near' : d < 900 ? 'LOOKSEE.walk' : 'LOOKSEE.far'); G.ui.way(T.x, T.z, T.name); G.ui.toast(`Marked on your map: ${T.name}`); p.turnTo(me.x, me.z);
  }
  async _rob(p, M) {
    await this.of(p, ROB.ask); G.rep(-6); if (M.mood > .5) await this.of(p, 'ROB.shame', { hot: true }); const armed = G.player.arm !== 'fists', brave = (M.temper === 'gruff' ? .6 : M.temper === 'wry' ? .3 : .12) - (armed ? .25 : 0); M.mood = -1; p.wronged = G.time; if (chance(brave)) { await this.of(p, 'ROB.no', { hot: true }); this.end(p); this.brawl(p); } else { await this.of(p, 'ROB.give', { hot: true, g: 'nervous', face: { browUp: 1, frown: .5 } }); G.cash(M.cash * 2 + 10, 'Taken'); M.cash = 0; this.end(p); G.people.flee(p, G.player.x, G.player.z, 14); bus.emit('mugged', p); }
  }
  /** Somebody decides to fight back. */
  brawl(p, o = {}) { p.kind = 'cast'; p.foe = true; p.brain = this.fighter; p.power = o.power || 7; p.cool = rand(.4, 1); p.mute = true; p.state = 'idle'; p.gesture(null); p.idle = 'idle_angry_01'; }
  fighter = (p, dt) => {
    const P = G.player, q = P.p, d = Math.hypot(P.x - p.x, P.z - p.z); p.cool -= dt; p.look = q; if (q.down || d > 55 || P.car && d > 12) { p.stop(); p.calm = (p.calm || 0) + dt; lower(p); p.upK = 0; if (p.calm > 5 && !p.keepFoe) { p.foe = false; p.kind = 'crowd'; p.brain = null; p.mute = false; p.idle = null; p.state = 'walk'; p.q = []; G.people.flee(p, P.x, P.z, 6); } return; } p.calm = 0; const S = p.sw; p.upK = damp(p.upK || 0, d < 5 || S ? 1 : 0, 7, dt); if (!S && p.upK > .02) box(p, -1, 1, p.upK); if (S) { S.t += dt; const u = S.t / .55; box(p, u, S.s, p.upK); if (!S.hit && u > .33) { S.hit = true; if (d < 1.5 && !P.car) { G.audio.punch(q.x, q.z); G.people.hurt(q, p.power * rand(.8, 1.3), p, Math.sin(p.h), Math.cos(p.h), 1.3); G.shake = .8; } else G.audio.swish(p.x, p.z); } if (u >= 1) p.sw = null; p.stop(); p.turnTo(P.x, P.z); return; }
    if (d < 1.25) { p.stop(); p.turnTo(P.x, P.z); if (p.cool < 0) { p.cool = rand(.75, 1.7); p.sw = { t: 0, s: (p.ls = -(p.ls || 1)), hit: false }; } } else { const slot = (p.seed * 6.28), r = d < 5 ? .8 : 0; p.go(P.x + Math.cos(slot) * r, P.z + Math.sin(slot) * r, d > 4 ? 4.4 : 2.2); }
  };

  // ------------------------------------------------------------ vendors, callers, officers
  async _vendor(p) {
    const me = G.player.p, i = p.seed < .5 ? 0 : 1, W = ['gruff', 'wry'].map((t) => `${p.g === 'f' ? 'f' : 'm'}_${t}`)[i], O = (k) => this.of(p, k); p.me = p.me || { temper: ['gruff', 'wry'][i], mood: .5, voice: { female: p.g === 'f', seed: p.seed, who: W }, job: ['vendor'] }; p.title = 'Street vendor'; await (p.met ? O('VEND.usual') : this.line(p, VENDOR[i][0])); p.met = true;
    for (;;) { const c = await this.ask(['Hot dog, everything on it.  $5', 'Coffee.  $3', 'How’s business?', 'Nothing today.']); if (c === 3) { await O('VEND.none'); return; } if (c === 2) { await O(VENDOR[i].slice(1)); continue; } const cost = c ? 3 : 5; if (G.money < cost) { await O('VEND.poor'); me.hp = Math.min(me.max, me.hp + 12); return; } G.cash(-cost); me.hp = Math.min(me.max, me.hp + (c ? 18 : 45)); if (c) G.player.stam = 1; G.audio.ui(5); G.ui.toast(c ? 'Coffee. The street comes back into focus.' : 'That fixed something.'); await O('VEND.there'); return; }
  }
  async _caller(p) {
    const c = p.calling, me = G.player.p, M = this.persona(p); await this.of(p, 'CALLING', { g: 'nervous' }); const pay = Math.round(25 * c.w), k = await this.ask(['It’s not what it looked like. Please.', `Hang up and take ${money(pay)}.`, '[Threaten] Hang up. Now.', 'Tell them I said hi.']); if (k === 3) { await this.of(p, 'CALL_HI'); return; }
    let ok = k === 0 ? chance(.55 - c.w * .13 + Math.min(.2, (G.goodwill || 0) * .01)) : k === 1 ? G.money >= pay && chance(.92) : chance(ARMS[G.player.arm].gun ? .95 : .66); if (k === 1 && G.money >= pay) G.cash(-pay); if (k === 2) G.rep(-3); await this.of(p, ok ? 'CALL_OFF' : 'CALL_ON', { hot: !ok });
    if (ok) { G.police.hangUp(p); if (k === 2) { this.end(p); G.people.flee(p, me.x, me.z, 10); } } else { c.t = Math.min(c.t, .5); if (k === 2) c.w += .6; }
  }
  async _cop(p) { p.me = p.me || { temper: 'gruff', mood: .3, voice: { female: false, seed: p.seed, who: 'cop1' }, job: ['officer'] }; await this.of(p, COP.hi); const c = await this.ask(['Quiet night?', 'Just saying hello.', 'Nothing, officer.']); await this.of(p, [COP.quiet, COP.hello, COP.nothing][c]); }
  /** A stop for something small: pay, plead or run. */
  officer(p, why) { if (this.busy || G.time < (this.stopT || 0)) return; this.stopT = G.time + 6; p.title = 'Officer'; p.me = p.me || { temper: 'gruff', mood: .2, voice: { female: false, seed: p.seed, who: 'cop1' }, job: ['officer'] }; this.run(p, async () => { const fast = /speed|driv/.test(why), fine = fast ? 115 : 60; await this.of(p, fast ? COP.speeding : COP.default); const c = await this.ask([`Take the ticket.  ${money(fine)}`, '[Lie]', '[Run]']); if (c === 0) { G.cash(-Math.min(fine, G.money)); await this.of(p, COP.fine); G.police.clear(true); } else if (c === 1) { await this.of(p, PLEA); if (chance(.45 + clamp((G.goodwill || 0) * .012, -.25, .3))) await this.of(p, COP.sweet, { face: { smile: .5 } }); else { await this.of(p, COP.no); G.cash(-Math.min(fine, G.money)); } G.police.clear(true); } else { this.end(p); this.bark(p, COP.run[0]); G.police.raise(2, 'someone running from officers', true); } }); }

  // ------------------------------------------------------------ passing voices
  bark(p, text, hot = false) { const q0 = script(text); if (q0) { text = q0.text; hot = q0.hot; } if (!p || p.gone || (p.d ?? 0) > 30) return; G.ui.bubble(p, text, 1.6 + text.length * .045); if (G.time > this.barkT && !this.now && p.d < 14) { this.barkT = G.time + 2.4; G.audio.say(text, { ...this.voice(p), hot, x: p.x, z: p.z, side: true }); p.speaking = p.d < 9; const m = p; G.after(1.1, () => { if (this.now?.p !== m) { m.speaking = false; m.mouth = {}; } }); } }
  _chatter(p, q) { if (this.now || G.time < (this.chatT || 0) || p.d > 11) return; const L = pick(CHAT); this.chatT = G.time + 14; this.persona(p); this.persona(q); let at = 0; L.forEach((t, i) => { const s = i % 2 ? q : p, w = [this.who(s), ...['warm', 'rushed', 'wry', 'wary', 'dreamy', 'gruff'].map((m) => `${s.g === 'f' ? 'f' : 'm'}_${m}`)].find((v) => G.audio.has(v, t)); G.after(at, () => { if (!s.gone && s.state === 'stand' && !this.now) { G.ui.bubble(s, t, 2.4); if (w) G.audio.say(t, { who: w, x: s.x, z: s.z, side: true }); } }); at += w ? G.audio.long(w, t) + .3 : 2.5; }); }

  update(dt) {
    if (this.now) this._lips(this.now, dt); const b = this.busy; G.people.zone = b && !G.player.car ? { x: (b.p.x + G.player.x) / 2, z: (b.p.z + G.player.z) / 2 } : null; if (b && !b.story) { const p = b.p, P = G.player; if (p.gone || p.down || P.p.down || G.police.heat > 1 && p.kind !== 'cop' || dist2(p.x, p.z, P.x, P.z) > 49 && !P.car) { this.cut(); } else if (hit.has('Escape')) { hit.delete('Escape'); this.cut(); } }
    if (G.police.heat > 1 && chance(dt * .06)) this.radio(); if (G.police.heat > 1) G.police.lastHot = { t: G.time, s: G.net.street(G.player.x, G.player.z) };
  }
}
