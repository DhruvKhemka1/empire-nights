// What people in the street are busy with besides walking: coffee, shopping, umbrellas, photographs, talking in threes, waiting for the bus, and driving off in the car they left at the kerb.
import { bus, clamp, damp, rand, pick, chance, hash, smooth, lerp } from './core.js';
import { LANDMARKS, hotAt } from './places.js';
import { board, unboard } from './boarding.js';
import { fist, grasp } from './grip.js';

const BROLLY = [[.022, .022, .026], [.022, .022, .026], [.022, .022, .026], [.028, .042, .085], [.17, .018, .026], [.045, .09, .065], [.42, .40, .35], [.40, .27, .04]], BAG = [[.42, .29, .17], [.42, .29, .17], [.72, .70, .66], [.035, .035, .04], [.36, .045, .05], [.08, .26, .28]];
const TALK = ['gestic_talk_neutral_01', 'gestic_talk_neutral_02', 'gestic_talk_relaxed_01', 'gestic_talk_excited_01'], NOD = ['gestic_listen_accept_01', 'gestic_laugh_low', 'gestic_listen_neutral_01', 'gestic_shrug_01'];
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), S1 = [[-.17, 1.10, .26], [-.035, 1.475, .165]], S2 = [[.22, .10, .97], [.35, .45, .82]], S3 = [[0, 1, 0], [.05, .80, -.60]];

export class Life {
  constructor(G) {
    this.G = G; this.stops = new Map(); this.out = null; this.next = rand(6, 14); this.slow = 0;
    bus.on('square+', (e) => { const q = e.props.p_shelter; if (q) for (let i = 0; i < q.a.length; i += q.n) this.stops.set(Math.round(q.a[i] * 8) + ',' + Math.round(q.a[i + 2] * 8), { x: q.a[i], y: q.a[i + 1], z: q.a[i + 2], h: q.a[i + 3], k: e.k, who: [], t: 0 }); });
    bus.on('square-', (e) => { for (const [k, s] of this.stops) if (s.k === e.k) this.stops.delete(k); });
  }
  // ------------------------------------------------------------ things in hands
  _give(p) { const r = hash(p.seed, 11), biz = p.av.name.startsWith('Business'); p.brolly = hash(p.seed, 12) < .56 ? BROLLY[Math.floor(hash(p.seed, 13) * BROLLY.length)] : null; p.item = r < (biz ? .16 : .11) ? 'cup' : r < (biz ? .44 : p.g === 'f' ? .33 : .22) ? biz ? 'case' : 'bag' : null; p.itemC = BAG[Math.floor(hash(p.seed, 14) * BAG.length)]; p.rk = 0; }
  _carry(p, dt, wet) {
    if (p.bd || p.seat || p.state === 'rise') { p.rk = 0; p.has = null; return; } if (p.state === 'flee') p.item = null;
    const ov = p.over && p.ow > .1 ? p.over.name : '', busy = ov.startsWith('cell_phone') || ov === 'take_picture' || p.state === 'flee' || p.state === 'dodge' || p.state === 'cower', want = busy ? null : wet && p.brolly && p.state !== 'wait' ? 'brolly' : p.item === 'cup' ? 'cup' : null;
    if (want && want !== p.has && p.rk < .3) p.has = want; p.rk = damp(p.rk, want && want === p.has ? 1 : 0, 6, dt); if (!want && p.rk < .02) { if (p.has) { p.has = null; p.reachR = p.holdR = null; p.grip = 0; } }
    if (p.has) {
      const R = p.reachR || (p.reachR = [0, 0, 0, 0]), H = p.holdR || (p.holdR = new Array(7).fill(0)); if (p.has === 'cup') { p.sip = (p.sip ?? rand(2, 10)) - dt; if (p.sip < -1.8) p.sip = rand(8, 20); const s = smooth(0, .5, -p.sip) * (1 - smooth(1.25, 1.8, -p.sip)), q = mix(S1[0], S1[1], s); R[0] = q[0]; R[1] = q[1]; R[2] = q[2]; grasp(H, -1, mix(S2[0], S2[1], s), mix(S3[0], S3[1], s), p.rk); }
      else { const l = Math.min(.14, p.speed * .06); R[0] = -.12; R[1] = 1.13; R[2] = .19; grasp(H, -1, [.30, .10, .95], [.04, 1, .05 + l], p.rk); } R[3] = p.rk; p.grip = 7;
    }
    if (p.item === 'bag' || p.item === 'case') { const L = p.reachL || (p.reachL = [0, 0, 0, 0]); L[0] = .215; L[1] = .885; L[2] = .03; L[3] = ov.startsWith('gestic') ? .25 : .7; } else if (p.reachL && p.item === null && !p.has) p.reachL = null;
  }
  draw(F) {
    for (const p of this.G.people.list) { if (p.kind !== 'crowd' || !p.vis || p.down || p.seat || p.cd > 80) continue; if (p.has && p.rk > .45) { if (p.has === 'brolly') p.cd > 1.5 && fist(p, F, 'brolly', .078, .028, 0, 'cup', p.brolly); else if (p.cd < 40) fist(p, F, 'cup', .076, .020, 0, 'cup'); } if (p.cd < 45 && p.reachL && (p.item === 'bag' || p.item === 'case')) { const J = this.G.people.joint(p, 1); F.hold(p.item, J.x, J.y - .07, J.z, p.h, 0, 0, p.itemC); } }
  }
  // ------------------------------------------------------------ who stops for what
  /** Something worth a photograph nearby? */
  sight(x, z) { let b = null, m = 150 * 150; for (const l of LANDMARKS) { const d = (l.x - x) ** 2 + (l.z - z) ** 2; if (d < m && d > 18 * 18) { m = d; b = l; } } return b; }
  /** Two people take turns with the camera, or one looks up and films. */
  photo(p, E, at, sd, S) {
    const P = this.G.people; p.lane = .82; const o = P._pt(p.e, at, sd, .82, {}); p.x = o.x; p.z = o.z; p.state = 'photo'; p.t = rand(25, 60); p.idle = null; if (chance(.45)) { p.snap = { at: { x: S.x, y: p.y + 45, z: S.z } }; p.turnTo(S.x, S.z); p.h = p.fh; return true; }
    const b = P._pick(p.x, p.z), q = b && P.add(b.name, { x: p.x, z: p.z, kind: 'crowd' }); if (!q) { p.state = 'walk'; return false; } P._place(q, p.e, at, sd); const o2 = P._pt(p.e, at + (chance(.5) ? 2.5 : -2.5), sd, .82, {}); q.x = o2.x; q.z = o2.z; q.lane = .82; q.state = 'photo'; q.t = p.t; p.snap = q.snap = { a: p, b: q, o: rand(11) }; p.turnTo(q.x, q.z); q.turnTo(p.x, p.z); p.h = p.fh; q.h = q.fh; return true;
  }
  /** A third joins two who are talking. */
  third(p, q) { const P = this.G.people, b = P._pick(p.x, p.z), r = b && P.add(b.name, { x: p.x, z: p.z, kind: 'crowd' }); if (!r) return; P._place(r, p.e, p.s, p.sd); const a = Math.atan2(q.x - p.x, q.z - p.z) + (chance(.5) ? 1.05 : -1.05); r.x = p.x + Math.sin(a) * 1.15; r.z = p.z + Math.cos(a) * 1.15; r.lane = p.lane; const g = { m: [p, q, r], o: rand(9) }, cx = (p.x + q.x + r.x) / 3, cz = (p.z + q.z + r.z) / 3; for (const m of g.m) { m.pal = null; m.grp = g; m.state = 'group'; m.t = p.t; m.idle = null; m.gesture(null); m.turnTo(cx, cz); m.h = m.fh; } }
  _go(p) { this.quit(p); p.plaza = false; p.rg = null; p.look = null; p.gesture(null); p.idle = null; p.state = 'walk'; p.lane = rand(0, .8); p.q = []; }
  /** Whatever they were part of goes on without them. */
  quit(p) {
    if (p.grp) { const g = p.grp; p.grp = null; g.m = g.m.filter((q) => q !== p); if (g.m.length < 2) for (const q of g.m) q.t = Math.min(q.t, 1.5); } if (p.snap) { const s = p.snap, q = s.a === p ? s.b : s.a; p.snap = null; if (q && q.snap === s) q.t = Math.min(q.t, 1.2); }
    if (p.stopAt) { const s = p.stopAt; s.who = s.who.filter((q) => q !== p); p.stopAt = null; if (p.bench) { p.bench = false; p.hips = p.toeL = p.toeR = null; p.idle = null; } } if (this.out?.p === p && !p.seat) this._drop();
  }
  act(p, dt) {
    const P = this.G.people; if (p.state === 'leave') { if (this.out?.p !== p) this._go(p); return; } if (p.state === 'roam' && p.t > 0) { this._roam(p, dt); return; } p.stop(); if (p.t < 0) { this._go(p); return; }
    if (p.state === 'group') {
      const g = p.grp; if (!g || g.m.length < 2) { this._go(p); return; } const n = g.m.length, b = Math.floor(P.time / 3.7 + g.o), s = g.m[(b * 7 + (b >> 2)) % n]; if (s === p) { p.look = g.m[(g.m.indexOf(p) + 1 + Math.floor(P.time / 1.7) % (n - 1)) % n]; if (!p.over) { p.gesture(pick(TALK), 3.6, 2); if (p.d < 13 && chance(.3)) bus.emit('chatter', p, p.look); } } else { p.look = s; if (!p.over && chance(dt * .35)) p.gesture(pick(NOD), 2.6, 3); }
    } else if (p.state === 'photo') {
      const S = p.snap; if (!S) { this._go(p); return; } if (S.at) { p.look = S.at; if (!p.over) p.gesture('take_picture', 8.3, 3); return; } const q = S.a === p ? S.b : S.a; if (q.gone || q.state !== 'photo') { this._go(p); return; } p.look = q; p.turnTo(q.x, q.z); const cam = (Math.floor((P.time + S.o) / 11) % 2 === 0) === (S.a === p);
      if (cam) { if (!p.over) p.gesture('take_picture', 8.3, 3); } else if (p.over?.name === 'take_picture') p.gesture(null); else if (!p.over && chance(dt * .22)) p.gesture('wave_01', 2.2, 3);
    } else if (p.state === 'wait') { p.fh = p.wh; if (p.lookT <= 0 || !p.look) { if (chance(dt * .25)) { const s = chance(.7) ? 1 : -1; p.look = { x: p.x + Math.cos(p.wh) * 30 * s + Math.sin(p.wh) * 8, y: p.y + 1.4, z: p.z - Math.sin(p.wh) * 30 * s + Math.cos(p.wh) * 8 }; p.lookT = rand(1.2, 3); } } if (!p.over && chance(dt * .08)) p.gesture('cell_phone_textmessage', rand(8, 25), 3); }
  }
  // ------------------------------------------------------------ waiting for the bus
  _stops(C, look) {
    const P = this.G.people; if (P.hourK < .3) return; for (const s of this.stops.values()) { s.who = s.who.filter((p) => !p.gone);
      const d = Math.hypot(s.x - C.x, s.z - C.z); if (d > 100 || s.who.length || this.G.time < s.t || !P._hidden(s.x, s.z, C, look, 70)) continue; s.t = this.G.time + rand(40, 110); const c = Math.cos(s.h), k = Math.sin(s.h), at = (lx, lz) => [s.x + c * lx + k * lz, s.z - k * lx + c * lz], n = 1 + Math.floor(rand(0, 2.9)), spots = [[-1.25, -.22, 1], [-.35, -.22, 1], [1.25, .15, 0], [-2.7, .2, 0], [2.75, .1, 0]].sort(() => Math.random() - .5);
      const r = P.net.nearest(s.x, s.z, (E) => P._ok(E, 1) || P._ok(E, -1)); if (!r || r.d > 14) continue; const E = P.net.edges[r.e], sd = P._ok(E, r.side) ? r.side : -r.side;
      for (let i = 0; i < n; i++) { const [lx, lz, sit] = spots[i], [x, z] = at(lx, lz), a = P._pick(x, z), p = a && P.add(a.name, { x, z, h: s.h, kind: 'crowd' }); if (!p) break; p.e = r.e; p.s = r.s; p.sd = sd; p.dir = chance(.5) ? 1 : -1; p.lane = .5; p.q = []; p.x = x; p.z = z; p.y = P.city.ground(x, z); p.state = 'wait'; p.wh = p.fh = s.h + (sit ? 0 : rand(-.5, .5)); p.h = p.wh; p.t = rand(50, 170); p.stopAt = s; s.who.push(p); this._give(p); if (sit) { const S = p.scale; p.bench = true; p.idle = 'sit_chair_idle_neutral_01'; p.hips = [0, .605 / S, -.13, 1]; const w = rand(.08, .15); p.toeL = [w, .085, rand(.24, .36), 1, 0]; p.toeR = [-w, .085, rand(.24, .36), 1, 0]; p.a = p.rig.clips.sit_chair_idle_neutral_01; } else if (chance(.35)) p.gesture('cell_phone_textmessage', rand(15, 50), 3); }
    }
  }
  // ------------------------------------------------------------ squares: the wide open places fill up with people who are in no hurry
  _wide(x, z) { const c = this.G.city, ok = (a, b) => { const s = c.surface(a, b); return s === 2 || s === 5; }; if (!ok(x, z)) return false; for (let i = 0; i < 8; i++) if (!ok(x + Math.sin(i * .785) * 3.2, z + Math.cos(i * .785) * 3.2)) return false; return true; }
  _path(ax, az, bx, bz) { const c = this.G.city, d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.2); for (let i = 1; i <= n; i++) { const s = c.surface(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (s !== 2 && s !== 5) return false; } return true; }
  _at(x, z, h, r) { const P = this.G.people, a = P._pick(x, z), p = a && P.add(a.name, { x, z, h, kind: 'crowd' }); if (!p) return null; p.e = r.e; p.s = r.s; p.sd = r.sd; p.dir = chance(.5) ? 1 : -1; p.lane = rand(0, .8); p.q = []; p.y = P.city.ground(x, z); p.fh = p.h = h; p.plaza = true; p.t = rand(40, 150); this._give(p); return p; }
  _crew(n, x, z, r) { const a0 = rand(6.283), R = n > 3 ? .84 : n > 2 ? .66 : .57, m = [], t = rand(40, 150); for (let i = 0; i < n; i++) { const a = a0 + i * 6.283 / n, p = this._at(x + Math.sin(a) * R, z + Math.cos(a) * R, a + Math.PI, r); if (p) m.push(p); } const g = { m, o: rand(9) }; for (const p of m) { p.grp = g; p.state = 'group'; p.t = t; } }
  _square(C, look, tries = 16) { // as many looks near as far, so the ground close by gets the thickest crowd; k is still the share of all ground that is open
    const P = this.G.people, T = this.sq || (this.sq = { k: 0, n: 0, hit: 0, L: [] }); for (let i = 0; i < tries; i++) { const a = rand(6.283), r = 6 + Math.random() * 120, x = C.x + Math.sin(a) * r, z = C.z + Math.cos(a) * r; T.n += r; if (this._wide(x, z)) { T.hit += r; T.L.push([x, z]); if (T.L.length > 160) T.L.shift(); } } if (T.n >= 12000) { T.k = T.first ? lerp(T.k, T.hit / T.n, .5) : T.hit / T.n; T.first = true; T.n = T.hit = 0; }
    let live = 0; for (const p of P.list) if (p.plaza && p.kind === 'crowd') live++; const want = Math.round(clamp(T.k * 2500, 0, 58 + 60 * hotAt(C.x, C.z)) * P.hourK * P.view.q.crowd * P.density * clamp((P.local ?? .5) * 1.1, .1, 1)); this.wanted = want; if (live > want * 1.15 + 5) P.thin(C, look, true); if (live >= want || !T.L.length) return;
    for (let k = 0, done = 0; k < 14 && done < 3 && live < want; k++) {
      const [x, z] = pick(T.L); if (Math.hypot(x - C.x, z - C.z) > 134 || !P._hidden(x, z, C, look, 84)) continue; let near = false; for (const p of P.list) if (Math.abs(p.x - x) < 2.3 && Math.abs(p.z - z) < 2.3) { near = true; break; } if (near) continue; const q = P.net.nearest(x, z, (E) => P._ok(E, 1) || P._ok(E, -1)); if (!q || q.d > 45) continue; const E = P.net.edges[q.e], r = { e: q.e, s: q.s, sd: P._ok(E, q.side) ? q.side : -q.side }, u = Math.random(), S = this.sight(x, z); done++;
      if (u < .24) { this._crew(chance(.3) ? 4 : 3, x, z, r); live += 3; } else if (u < .36) { this._crew(2, x, z, r); live += 2; }
      else if (u < .56) { const a = rand(6.283), p = this._at(x, z, a, r), o = p && this._path(x, z, x + Math.sin(a) * 2.7, z + Math.cos(a) * 2.7) && this._at(x + Math.sin(a) * 2.6, z + Math.cos(a) * 2.6, a + Math.PI, r); if (p) p.state = 'roam'; if (o) { p.state = o.state = 'photo'; o.t = p.t; p.snap = o.snap = { a: p, b: o, o: rand(11) }; } live += 2; }
      else if (u < .74) { const a = S ? Math.atan2(S.x - x, S.z - z) + rand(-.5, .5) : rand(6.283), p = this._at(x, z, a, r); if (p) { p.state = 'photo'; p.snap = { at: { x: x + Math.sin(a) * 60, y: p.y + rand(16, 48), z: z + Math.cos(a) * 60 } }; } live++; } else { const p = this._at(x, z, rand(6.283), r); if (p) { p.state = 'roam'; p.rt = 0; } live++; }
    }
  }
  /** Strolling about a square: over there, a pause, somewhere else. */
  _roam(p, dt) { if (p.rg) { p.rt -= dt; if (p.go(p.rg[0], p.rg[1], p.pace * .82) < .5 || p.rt < 0) { p.rg = null; p.rt = rand(1.5, 9); p.stop(); if (chance(.3)) p.gesture(pick(['take_picture', 'cell_phone_textmessage']), rand(5, 9), 3); } return; } p.stop(); if ((p.rt = (p.rt || 0) - dt) > 0) return; p.rt = .7; const L = this.sq?.L; if (!L?.length) return; const g = pick(L), d = Math.hypot(g[0] - p.x, g[1] - p.z); if (d > 4 && d < 30 && this._path(p.x, p.z, g[0], g[1])) { p.rg = g; p.rt = d / p.pace * 1.6 + 2; p.look = null; } }
  fill(C) { this.sq = null; for (let i = 0; i < 80; i++) this._square(C, null, i < 12 ? 100 : 0); }
  // ------------------------------------------------------------ driving off
  _drop() { const o = this.out; this.out = null; this.next = rand(12, 26); if (!o) return; const { p, c } = o; if (!p.gone) { unboard(p); if (p.state === 'leave') p.state = 'done'; } if (c && !c.gone && c !== this.G.player.car) { c.keep = c.stay = false; if (!c.driver) c.in = { t: 0, b: 0, s: 0, hb: true }; } }
  _find(C) {
    const G = this.G, P = G.people, F = G.fleet; for (const p of P.list) {
      if (p.kind !== 'crowd' || p.ghost || p.state !== 'walk' || p.road || p.over || p.d < 9 || p.d > 55 || p.q?.length || p.title) continue; let b = null, bd = 12, side = 1;
      F.nearParked(p.x, p.z, 12, (q) => { const V = F.view.types[q.type]; if (!V.seats || q.type === 'truck' || q.type === 'police' || q.hl > 3.7) return; const s = Math.sin(q.h), k = Math.cos(q.h), dx = p.x - q.x, dz = p.z - q.z, l = dx * k - dz * s, a = dx * s + dz * k, d = Math.hypot(dx, dz), g = l > 0 ? 1 : -1; if (Math.abs(l) < q.hw || d > bd || Math.abs(a) > 11 || P.city.surface(q.x + g * k * (q.hw + 1.1), q.z - g * s * (q.hw + 1.1)) !== 2) return; let shut = false; F.nearParked(q.x + s * 6.4, q.z + k * 6.4, 3.6, (o) => { if (o !== q) shut = true; }); if (shut) return; const r = P.net.nearest(q.x, q.z); if (!r || r.d > 9) return; bd = d; b = q; side = g; });
      if (b) return { p, q: b, side }; } return null;
  }
  _leaving(dt) {
    const G = this.G, o = this.out; if (!o) { if ((this.next -= dt) > 0) return; this.next = 4; if (G.people.hourK < .25 || G.police.heat > 1) return; const f = this._find(G.player); if (!f) return; const c = G.fleet.wake(f.q); c.keep = c.stay = true; c.in = { t: 0, b: 0, s: 0, hb: true }; this.out = { p: f.p, c, side: f.side, st: 'walk', t: 0 }; f.p.state = 'leave'; f.p.gesture(null); f.p.look = null; bus.emit('unlock', c); return; }
    const { p, c } = o; o.t += dt; if (c.gone || c.dead || c === G.player.car) { if (p.seat && !p.gone) G.people.remove(p); this._drop(); return; } if (G.player.entering?.c === c) { if (p.seat && !p.gone) { G.people.remove(p); c.setDriver(true); c.keep = c.stay = false; this.out = null; this.next = 20; } else this._drop(); return; }
    if (o.st === 'walk') { if (p.gone || p.state !== 'leave' && !p.seat || o.t > 32) { this._drop(); return; } p.t = 9; if (board(p, c, 0, dt, p.pace, {})) { o.st = 'sit'; o.t = 0; o.wait = rand(1.0, 2.6); } }
    else if (o.st === 'sit') { if (p.gone || p.seat?.c !== c) { this._drop(); return; } if (o.t > o.wait) { c.light[2] = o.side < 0 ? .5 : 1; c.light[0] = 1; if (o.t > o.wait + 1.1 && (o.n = (o.n || 0) - dt) < 0) { o.n = .3; if (G.fleet.rejoin(c, o.t < 14)) { c.keep = c.stay = false; o.st = 'go'; o.t = 0; c.driver = c.driver || null; } else if (o.t > 24) { G.people.remove(p); this._drop(); c.in = { t: 0, b: 0, s: 0, hb: true }; } } } }
    else if (p.gone || p.seat?.c !== c || c.mode !== 'rail' && o.t > 1 || o.t > 7 || p.d > 60) { if (!p.gone && p.seat?.c === c) { if (!c.dead) c.setDriver(true); if (c.dead || p.d > 50 || !G.crew?.adopt(p, c)) G.people.remove(p); } this.out = null; this.next = rand(14, 34); }
  }
  update(dt, look) { const G = this.G, wet = G.rain > .12; for (const p of G.people.list) { if (p.kind !== 'crowd') continue; if (p.item === undefined) this._give(p); if (p.d < 85 && !p.down) this._carry(p, dt, wet); } if ((this.slow -= dt) < 0) { this.slow = .6; this._stops(G.player, look); this._square(G.player, look); } this._leaving(dt); }
}
