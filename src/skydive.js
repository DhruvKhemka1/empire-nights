// Out of the door in mid-air: a skydive with a parachute on your back, a tumbling fall without one, and what the ground does about it.
import * as THREE from 'three';
import { G, key, hit, mouse } from './g.js';
import { bus, clamp, damp, wrap, chance, smooth } from './core.js';
import { strike } from './motion.js';
import { Kit, kitMaterial } from './build.js';

export const MOST = 5;   // parachutes you can carry
const free = () => G.mode === 'play' && !G.player.frozen && !G.talk.busy && !G.ui.choosing;
const packed = (J) => J.lent || G.player.chutes > 0;

/** Leave c in mid-air, or step off a roof beside it (off: how far out from its nose). */
export function bail(A, c, off = 0) {
  const P = G.player, p = P.p, s = c.fx, k = c.fz, high = c.wing?.high || 0, vy = c.wing?.air ? c.wing.v || 0 : 0, vx = c.vx * .88, vz = c.vz * .88, [x, z] = c.point(off ? 0 : c.hw + .9, off ? c.hl + off : c.V.seats ? c.V.seats.front : 0), y = c.y + (off ? .3 : .15); c.brain = null; if (!off && c.V.seats) c.swing(0, 1);
  P.leave(true, true); p.x = x; p.y = y; p.z = z; p.hide = false; begin(A, { vx: vx + (off ? s * 5 : k * 1.8), vz: vz + (off ? k * 5 : -s * 1.8), vy: vy + (off ? 2.5 : .8), y0: y });
  P.cam.snap = false; if (high > 14) G.ui.toast(P.chutes > 0 ? 'Space opens the parachute' : 'You have no parachute'); if (high > 30 && !(P.chutes > 0)) G.after(.7, () => A.jump_ && G.audio.shout(p));
}
/** Off a roof on foot, with a parachute from whoever runs the lift. */
export function plunge(A, x, y, z, h, v, lent = true) { const P = G.player, p = P.p; p.x = x; p.z = z; p.y = y; p.h = p.fh = h; p.hide = false; begin(A, { vx: Math.sin(h) * v, vz: Math.cos(h) * v, vy: 2, y0: y, lent }); P.cam.snap = true; G.ui.toast(lent || P.chutes > 0 ? 'Space opens the parachute' : 'You have no parachute'); }
function begin(A, J) { const P = G.player, p = P.p; A.jump_ = { t: 0, open: 0, spin: 0, turn: (chance(.5) ? 1 : -1) * (2.3 + Math.random() * .7), seed: Math.random() * 6, bank: 0, ...J }; p.leap = true; p.pitch = 0; p.reachL = p.reachR = p.holdL = p.holdR = null; p.toeL = p.toeR = null; p.twist = p.bend = p.hipY = p.lunge = p.dip = p.svy = 0; P.hop = P.hv = 0; P.swing = null; P.arm !== 'fists' && P.draw('fists'); p.gesture?.(null); }

export function falling(A, dt) {
  const J = A.jump_, P = G.player, p = P.p, C = G.city; if (p.down || p.doll) { A.jump_ = null; p.air = null; p.leap = p.pack = false; p.lnR = 0; G.audio.gust = 0; if (p.doll) p.doll.push(J.vx, J.vz, Math.hypot(J.vx, J.vz) * .6, Math.max(-14, J.vy), 1); return; }   // shot on the way down
  const ok = free(), f = ok ? (key.has('KeyW') ? 1 : 0) - (key.has('KeyS') ? 1 : 0) : 0, s = ok ? (key.has('KeyA') ? 1 : 0) - (key.has('KeyD') ? 1 : 0) : 0; J.t += dt; if (ok) { const q = (G.sens ?? 1) * .0021; P.look(-mouse.dx * q, mouse.dy * q * (G.invert ? -1 : 1)); }
  const g0 = C.deck(p.x, p.z, p.y + .5), sea = C.surface(p.x, p.z, p.y) === 0 && g0 < .6, high = p.y - (sea ? 0 : g0), has = J.open || packed(J), yw = P.yaw, sn = Math.sin(yw), cs = Math.cos(yw);
  if (!J.open && J.t > .35 && ok && hit.has('Space') && !has && !J.told) { J.told = true; G.ui.toast('You have no parachute'); }
  if (!J.open && has && J.t > .35 && (ok && hit.has('Space') || J.t > 1 && high < 55 && high > 14 && J.vy < -22)) { J.open = .01; if (!J.lent) P.chutes--; G.audio.swish(p.x, p.z); G.audio.thud(p.x, p.z); }
  const w = .5 + .5 * Math.sin(J.t * (J.open ? 1.5 : 2.3)); let tip = 0, want;
  if (J.open) { // hanging under it
    J.open = Math.min(1, J.open + dt * 1.3); const o = J.open; p.h = wrap(p.h + s * 1.35 * dt); const v = 8.5 + f * 4.5, flare = ok && key.has('Space') && high < 12 ? .45 : 1; J.vx = damp(J.vx, Math.sin(p.h) * v, 1.6 * o + .2, dt); J.vz = damp(J.vz, Math.cos(p.h) * v, 1.6 * o + .2, dt); J.vy = damp(J.vy, (-5.2 - Math.max(0, f) * 2.4 - Math.abs(s) * .9) * flare, 2.6 * o, dt); want = { hangA: w, hangB: 1 - w }; J.bank = s * -.22;
    p.pitch = damp(p.pitch, 0, 3.4, dt);
  } else if (has) { // a skydive: flat on the air, head down to go faster, sitting up to slow down
    const T = f > 0 ? 76 : f < 0 ? 43 : 54, on = smooth(.35, 1.5, J.t); J.vy += (J.vy < 0 ? (J.vy / T) ** 2 - 1 : -1) * 9.81 * dt; const v = f > 0 ? 27 : f < 0 ? 3 : 10; J.vx = damp(J.vx, sn * v + cs * s * 15, .75 * on, dt); J.vz = damp(J.vz, cs * v - sn * s * 15, .75 * on, dt); p.h = p.h + wrap(yw - p.h) * (1 - Math.exp(-3 * dt)); tip = on * (f > 0 ? 2.0 : f < 0 ? 1.12 : 1.42); p.pitch = damp(p.pitch, tip, 2.6, dt);
    J.f = damp(J.f || 0, Math.max(0, f), 4, dt); want = { diveA: w * on * (1 - J.f), diveB: (1 - w) * on * (1 - J.f), dart: on * J.f, top: 1 - on }; J.bank = s * -.42;
  } else { // nothing on your back: arms and legs all over the place, going head over heels
    J.vy += (J.vy < 0 ? (J.vy / 58) ** 2 - 1 : -1) * 9.81 * dt; J.vx += (sn * f + cs * s) * 3 * dt; J.vz += (cs * f - sn * s) * 3 * dt; const on = smooth(.7, 2.0, J.t); J.spin = J.turn * on * (1 + .4 * Math.sin(p.pitch + J.seed)); p.pitch = wrap(p.pitch + J.spin * dt); p.h += Math.sin(J.t * .8 + J.seed) * .9 * on * dt;
    const a = J.t * 6.6 + J.seed, q = Math.sin(a), e = Math.min(1, J.t / .3); want = { flailL: Math.max(0, q) ** 1.3 * e, flailR: Math.max(0, -q) ** 1.3 * e, flailX: (1 - Math.abs(q)) * e, top: 1 - e }; J.bank = Math.sin(a * .43) * .25;
  }
  strike(p, want, J.open ? 6 : has ? 7 : 13, dt); J.b = damp(J.b || 0, J.bank, 4, dt); p.lnR = J.b; p.pack = has;
  const y0 = p.y; p.x += J.vx * dt; p.z += J.vz * dt; p.y += J.vy * dt; const q = { x: p.x, z: p.z }; if (C.push(q, .5, Math.max(y0, p.y) + 1)) { p.x = q.x; p.z = q.z; J.vx *= .3; J.vz *= .3; } p.vx = p.vz = p.speed = 0; p.stop();
  G.audio.gust = J.open ? .05 : Math.min(.34, (J.vy * J.vy + J.vx * J.vx + J.vz * J.vz) * .00016); if (!J.open) G.shake = Math.max(G.shake || 0, clamp((-J.vy - 20) / 90, 0, .35));
  const d = C.deck(p.x, p.z, Math.max(y0, p.y) + .8), wet = C.surface(p.x, p.z, p.y) === 0 && d < .6, low = wet ? -.3 : d; if (p.y <= low + .05) down(A, J, low, d, wet); else if (!J.open && has) J.free = (J.free || 0) + dt; else if (!J.open) J.long = (J.long || 0) + dt;
}

function down(A, J, low, d, wet) {
  const P = G.player, p = P.p, C = G.city, v = -J.vy, h = Math.hypot(J.vx, J.vz), hard = v > 14 || J.open && v > 12; A.jump_ = null; p.leap = p.pack = false; p.tip = J.open ? 0 : p.pitch; p.pitch = 0; p.lnR = 0; p.y = low; P.jp.land = 0; P.jp.hard = clamp(v / 7, .4, 1); G.audio.gust = 0; P.cam.snap = false;
  if (wet) { G.fx.burst('splash', 30 + v, p.x, .3, p.z, 5, 5 + v * .12, 3); G.audio.thud(p.x, p.z); if (v > 32 && !p.god) { p.y = .1; G.people.hurt(p, 400, null, J.vx, J.vz, 3); if (p.doll) p.doll.sea = true; } else { p.tip = 0; bus.emit('swim'); } return; }
  const fell = J.y0 - p.y, roof = d > C.ground(p.x, p.z, p.y) + 2;
  if (hard && !p.god) { G.audio.thud(p.x, p.z); G.fx.burst('dust', 14, p.x, p.y + .1, p.z, 3, 1); G.shake = 1.6; if (roof) p.perch = true; G.people.hurt(p, 400, null, J.vx, J.vz, clamp(h * .5, 2.5, 12)); if (p.doll) { p.doll.roof = roof; p.doll.push(J.vx, J.vz, .5, -9, 1); } p.perch = p.tip = 0; return; }
  const pain = J.open ? Math.max(0, v - 7.6) * 4 : Math.max(0, v - 6.5) * 9 + Math.max(0, h - 8) * 1.8;
  if (roof) { if (!p.god && pain > 0) { p.hp = Math.max(5, p.hp - pain); p.hitT = .3; } p.tip = 0; const w = G.net.walkSpot(p.x, p.z, 1.8); P.place(w.x, w.z, w.h); G.ui.toast('You take the stairs down to the street'); }
  else {
    p.y = C.ground(p.x, p.z, p.y); G.audio.step(p.x, p.z, true, G.rain); G.fx.burst('dust', 8, p.x, p.y + .1, p.z, 2, .5);
    if (!p.god && !J.open && (pain > 0 || h > 9)) { G.audio.thud(p.x, p.z); G.people.hurt(p, pain, null, J.vx, J.vz, clamp(Math.max(h * .55, v * .4), 3, 13)); } else { p.tip = 0; p.svy = 1; if (!p.god && pain > 0) { p.hp = Math.max(5, p.hp - pain); p.hitT = .3; } }
  }
  p.tip = 0; if (fell > 60 && (J.open || p.god)) { G.stats.jumps = (G.stats.jumps || 0) + 1; bus.emit('landed', { x: p.x, z: p.z, fell, free: J.free || 0, roof }); }
}

/** A parked helicopter or plane has one parachute behind the seat: what E does, or null. */
export function spare(c) { if (!c?.V?.craft || c.V.craft !== 'heli' && c.V.craft !== 'plane' || c.packed || c.dead || c.wing?.air || c.speed > 3 || G.player.chutes >= MOST) return null; return () => { c.packed = true; give(1); }; }
export function give(n) { const P = G.player; P.chutes = Math.min(MOST, P.chutes + n); G.audio.ui(5); G.ui.toast(P.chutes === 1 ? 'You have a parachute' : `You have ${P.chutes} parachutes`); return P.chutes; }

/** The pack you wear on the way down. */
export class Pack {
  constructor(root) {
    const k = new Kit(); k.paint(0x23262b, .85).box(.29, .40, .11, 0, -.24, 0); k.paint(0xb3202a, .7).box(.22, .15, .125, 0, -.14, 0); k.paint(0x15171a, .8); for (const s of [-1, 1]) { k.box(.045, .05, .27, s * .12, .13, .12).box(.045, .38, .03, s * .13, -.22, .25).box(.045, .05, .27, s * .16, -.24, .12); } k.paint(0xc9ccd0, .3, .8).box(.05, .05, .03, .13, .0, .27);
    const m = this.mesh = new THREE.Mesh(k.geometry(), kitMaterial({ two: true })); m.castShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; root.add(m); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.w = new THREE.Matrix4();
  }
  draw() { const p = G.player.p, on = !!p.pack && !!p.spine && !!p.mat && p.vis && !p.hide; this.mesh.visible = on; if (!on) return; const b = p.spine; this.q.set(b[3], b[4], b[5], b[6]); this.v.set(0, -.05, -.165).applyQuaternion(this.q); this.v.x += b[0]; this.v.y += b[1]; this.v.z += b[2]; this.mesh.matrix.fromArray(p.mat).multiply(this.w.compose(this.v, this.q, this.one)); this.mesh.matrixWorldNeedsUpdate = true; }
}
