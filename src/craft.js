// Everything with a throttle that isn't a car: helicopters, aeroplanes, boats and two-wheelers. How they move, how they
// are drawn, where they wait for somebody to take them, the parachute, and the police helicopter.
import * as THREE from 'three';
import { G, key, hit, mouse } from './g.js';
import { bus, clamp, damp, lerp, wrap, rand, pick, chance, hash, TAU, smooth } from './core.js';
import { Car, SPEC } from './vehicles.js';
import { PAINT } from './carview.js';
import { Kit, Pool, kitMaterial } from './build.js';
import { crafts, rider } from './craftmodels.js';
import { WORLD } from './city.js';
import { MOORINGS } from './moorings.js';
import { sitIn, rise } from './boarding.js';
import { Pack, bail, falling, plunge } from './skydive.js';

Object.assign(SPEC, { // as for cars; for aircraft v is top airspeed and s the slowest one that still flies
  heli: { a: 11, v: 62, g: 1, b: 9, k: .5, hp: 620, name: 'helicopter' }, copter: { a: 12, v: 68, g: 1, b: 9, k: .5, hp: 620, name: 'police helicopter' },
  prop: { a: 5.2, v: 74, s: 24, g: 1, b: 6, k: .5, hp: 460, name: 'light aircraft', turn: .95 }, seaplane: { a: 5.0, v: 66, s: 23, g: 1, b: 6, k: .5, hp: 460, name: 'seaplane', turn: .9 }, jet: { a: 8.5, v: 128, s: 38, g: 1, b: 7, k: .4, hp: 640, name: 'private jet', turn: .85 }, liner: { a: 4.2, v: 125, s: 48, g: 1, b: 6, k: .5, hp: 1600, name: 'airliner', turn: .42 },
  speedboat: { a: 7.5, v: 29, g: 1, b: 5, k: .9, hp: 620, name: 'speedboat' }, jetski: { a: 9.5, v: 26, g: 1, b: 5, k: 1.35, hp: 340, name: 'jet ski' },
  moto: { a: 8.6, v: 68, g: 1.18, b: 10.5, k: .55, hp: 300, name: 'motorbike' }, scooter: { a: 3.9, v: 26, g: 1.05, b: 9, k: .62, hp: 220, name: 'scooter' }, bicycle: { a: 2.5, v: 11.5, g: 1.0, b: 6, k: .70, hp: 160, name: 'bicycle' },
});
Object.assign(PAINT, { heli: [[.42, .03, .03], [.02, .05, .16], [.60, .60, .58], [.03, .03, .035]], copter: [[.02, .035, .09]], prop: [[.55, .04, .03], [.03, .10, .32], [.62, .42, .03], [.05, .22, .12]], seaplane: [[.66, .40, .02], [.05, .20, .34]], jet: [[.03, .06, .16], [.30, .04, .05], [.10, .11, .12]], liner: [[.03, .12, .34], [.45, .05, .06], [.05, .26, .24], [.55, .30, .03]], speedboat: [[.55, .04, .03], [.03, .11, .30], [.02, .02, .025], [.60, .38, .02]], jetski: [[.60, .10, .02], [.05, .32, .12], [.03, .12, .42]], moto: [[.45, .02, .02], [.02, .02, .025], [.03, .10, .36], [.10, .32, .08]], scooter: [[.05, .26, .22], [.60, .58, .50], [.42, .04, .05], [.02, .02, .03], [.50, .32, .04]], bicycle: [[.03, .03, .035], [.45, .05, .03], [.05, .18, .40], [.32, .34, .35]] });
export const BIKES = ['moto', 'scooter', 'bicycle'], CAPS = { heli: 6, copter: 4, prop: 12, seaplane: 5, jet: 14, liner: 48, speedboat: 10, jetski: 8, moto: 34, scooter: 40, bicycle: 40 };
const free = () => G.mode !== 'title' && !G.player.frozen && !G.talk?.busy && !G.ui?.choosing && !G.black;

export class Craft extends Car {
  constructor(fleet, type, x, z, h, tint) {
    super(fleet, type, x, z, h, tint); const V = this.V; this.kind = V.kind; this.lean = 0; this.fork = 0; this.pedal = 0;
    if (this.kind === 'heli' || this.kind === 'plane') { this.wing = { air: false, v: 0, up: 0, high: 0 }; this.rot = 0; this.gas = 0; } if (this.kind === 'boat' || V.floats && this._sea(x, z)) this.y = 0;
  }
  _sea(x, z) { return this.F.city.surface(x, z, .5) === 0; }
  get flying() { return !!this.wing?.air; }
  step(dt) {
    if (this.kind === 'bike') return this._bike(dt); if (this.kind === 'boat') return this._boat(dt); const mine = this.F.player?.car === this; if (mine) this.wing.up = free() ? (key.has('ShiftLeft') || key.has('ShiftRight') || key.has('ArrowUp') ? 1 : 0) - (key.has('KeyC') || key.has('ArrowDown') ? 1 : 0) : 0; else if (!this.brain) this.wing.up = 0;
    this.on = (mine || !!this.brain) && !this.dead && !(this.burn > 0 && this.hp <= 0 && this.wing.high > 60 && false); if (this.kind === 'heli') this._heli(dt); else this._plane(dt);
  }
  /** Things this fragile don't limp home: a hard knock is the end of them. */
  damage(d, by, knock = false) { const k = this.kind === 'plane' ? 3.2 : this.kind === 'heli' ? 2.4 : 1; super.damage(d * (knock ? k : 1), by, false); if (this.burn > 0 && !this.dead && knock && (this.wing) && !(this.F.tank && this.drove)) this.burn = Math.min(this.burn, .5); }
  _bounds() { const W = WORLD, x = clamp(this.x, W[0] + 20, W[1] - 20), z = clamp(this.z, W[2] + 20, W[3] - 20); if (x !== this.x) { this.x = x; this.vx = 0; } if (z !== this.z) { this.z = z; this.vz = 0; } }
  /** Touching down, or hitting the ground: returns true while it rests on something. */
  _ground(y0, floats) {
    const W = this.wing, C = this.F.city; let d = this._under(Math.max(y0, this.y) + 1); const sea = this._sea(this.x, this.z) && d < .6; if (sea) d = floats ? Math.sin(this.F.time * 1.1 + this.id) * .05 : -.9; W.high = this.y - (sea ? 0 : C.ground(this.x, this.z, this.y)); this.sea = sea; if (this.y > d + .02) return false;
    const hit = -W.v; this.y = d; if (W.v < 0) W.v = 0; if (W.air) { W.air = false; const s = this.fx, c = this.fz; if (sea && !floats) { this.splash(14); if (hit > 9 || this.speed > 26) this.damage(400, false, true); } else if (hit > 5.5 || Math.abs(this.roll) > .62) { this.damage((hit - 3) * 30, false, true); this.F._crash(this, null, Math.max(hit, 5), { px: this.x + s * 2, pz: this.z + c * 2 }); } else if (sea) this.splash(8); else if (hit > .5 || this.speed > 12) bus.emit('touchdown', this, Math.max(1, hit)); }
    if (sea && !floats) { this.soak = (this.soak || 0) + 1 / 60; this.vx *= .96; this.vz *= .96; this.y = -.9 - Math.min(2.5, this.soak * .5); if (this.soak > 2.5 && this.F.player?.car === this) { this.F.player.leave(true); bus.emit('swim'); } } else this.soak = 0; return true;
  }
  splash(n) { G.fx?.burst('splash', n * 2, this.x, .3, this.z, 6, 5, 4); G.audio?.thud(this.x, this.z); }

  _heli(dt) {
    const S = this.S, I = this.in, W = this.wing, on = this.on; this.rot = clamp(this.rot + (on ? dt / 2.2 : -dt / 5), 0, 1); const fly = on && this.rot > .82; let up = fly ? W.up : 0; this.spin += this.rot * dt * 30;
    const s0 = this.fx, c0 = this.fz; let vf = this.vx * s0 + this.vz * c0, vl = this.vx * c0 - this.vz * s0; const y0 = this.y;
    if (!W.air) { if (up > 0) { W.air = true; W.v = 1.2; } else { vf = damp(vf, 0, 6, dt); vl = damp(vl, 0, 6, dt); this.yr = damp(this.yr, 0, 6, dt); W.v = 0; const g = this._under(this.y + 1); if (this.y - g > 1.2) W.air = true; } }
    if (W.air) {
      const T = fly ? I.t - I.b * .62 : 0; vf += (T * S.a * Math.max(0, 1 - Math.abs(vf) / S.v) - vf * (T ? .10 : .42)) * dt; if (I.hb) vf = damp(vf, 0, 1.6, dt); vl = damp(vl, 0, 1.1, dt); this.yr = damp(this.yr, fly ? I.s * (1.25 - Math.min(.6, Math.abs(vf) / 80)) : Math.sin(this.F.time) * 1.5, 3, dt);
      const roof = 620, want = fly ? (up > 0 ? (this.y > roof ? 0 : 13) : up < 0 ? -clamp((this.y - this._under(this.y + 1)) * .9, 1.4, 12) : 0) : -13; W.v = damp(W.v, want, fly ? 1.9 : .9, dt);
    }
    this.h += this.yr * dt; const s = this.fx, c = this.fz; this.vx = vf * s + vl * c; this.vz = vf * c - vl * s; this.x += this.vx * dt; this.z += this.vz * dt; this.y += W.v * dt; this._bounds(); const rest = this._ground(y0, false);
    const t = this.F.time, k = rest ? 0 : 1; this.pitch = damp(this.pitch, k * (-(fly ? I.t - I.b * .7 : 0) * .24 - vf * .0016 + Math.sin(t * 1.1 + this.id) * .008), rest ? 6 : 2.4, dt); this.roll = damp(this.roll, k * (clamp(-this.yr * .30 * Math.min(1, .25 + Math.abs(vf) / 30), -.42, .42) + Math.sin(t * .9) * .010), rest ? 6 : 2.6, dt); this.slip = this.acc = 0; this.py = 0; this._wash(dt);
  }
  /** Dust or spray driven out from under the rotor. */
  _wash(dt) { const h = this.y - (this.sea ? 0 : this.F.city.ground(this.x, this.z, this.y)); if (this.rot < .7 || h > 11 || this.d > 90 || !G.fx || Math.random() > dt * 34) return; const a = rand(TAU), r = rand(2, 5), v = (12 - h) * .8; G.fx.put(this.sea ? 'splash' : 'dust', this.x + Math.sin(a) * r, this.y - h + .15, this.z + Math.cos(a) * r, Math.sin(a) * v, .7, Math.cos(a) * v, this.sea ? 2.4 : 1.5); }

  _plane(dt) {
    const S = this.S, I = this.in, W = this.wing, V = this.V, on = this.on, jet = this.type === 'jet' || this.type === 'liner'; this.gas = damp(this.gas, !on ? 0 : I.t > .05 ? 1 : I.b > .05 ? 0 : W.air ? .52 : 0, jet ? 1.2 : 2.4, dt); this.rot = damp(this.rot, on ? 1 : 0, .9, dt); this.spin += this.rot * dt * 34; const y0 = this.y; let v = this.vx * this.fx + this.vz * this.fz, vl = this.vx * this.fz - this.vz * this.fx, up = on ? W.up : 0;
    const p = this.pit ?? 0, air = Math.hypot(v, W.v); if (!W.air) {
      const floor = this._under(this.y + 1), wet = this.sea && V.floats, sf = this.F.city.surface(this.x, this.z, this.y), drag = wet ? .06 : sf === 3 ? .10 : .025; v += (this.gas * S.a * Math.max(0, 1 - Math.abs(v) / S.v) - Math.sign(v) * Math.min(Math.abs(v) / dt, (on ? .15 : 1.6) + I.b * (v > 0 ? S.b : 0) + (I.hb ? S.b : 0)) - v * drag) * dt; if (I.b > .3 && v < .6 && on) v = Math.max(-2.2, v - 1.4 * dt); vl = damp(vl, 0, 9, dt);
      this.yr = damp(this.yr, I.s * clamp(v * .11, -.62, .62) * (1 - .6 * smooth(12, 40, v)), 5, dt); this.roll = damp(this.roll, 0, 6, dt); const rot_ = up > 0 && v > S.s * .8; this.pit = damp(p, rot_ ? .16 : 0, 3, dt); W.v = 0; this.y = damp(this.y, wet ? 0 : floor, 20, dt); if (rot_ && v > S.s) { W.air = true; W.v = 1.6; } else if (this.y - floor > 1.4) W.air = true;
    } else {
      const lift = smooth(S.s * .55, S.s * 1.05, v), stall = 1 - lift, wantP = on ? clamp(up * .46 - stall * .34, -.62, .5) : -.35, wantR = on ? -I.s * S.turn * (.4 + .6 * lift) : this.roll * 1.01; this.pit = damp(p, wantP, up ? 1.5 : 1.1, dt); this.roll = damp(this.roll, clamp(wantR, -1.1, 1.1), 1.9, dt); const top = this.y > 880 && this.pit > 0 ? 0 : 1; if (!top) this.pit = damp(this.pit, 0, 4, dt);
      v += (this.gas * S.a * 1.15 * Math.max(0, 1 - (v / S.v) ** 2) - Math.sin(this.pit) * 6.5 - v * v * .00016 * (I.b > .2 ? 4 : 1) - (I.b > .2 ? 2.4 : .25) * (v > S.s * .7 ? 1 : 0)) * dt; v = Math.max(5, v); this.yr = damp(this.yr, clamp(-Math.tan(this.roll) * 9.81 / Math.max(v, 16) * 1.5, -1.1, 1.1) * lift, 4, dt); vl = damp(vl, 0, 3, dt);
      const vy = v * Math.sin(this.pit) - stall * 15 - (up === 0 && !I.t && I.b > .2 ? 1.5 : 0) - Math.abs(Math.sin(this.roll)) * .6; W.v = damp(W.v, vy, 3, dt); { const g = this.y - this._under(this.y + 1); if (on && g < 90 && W.v < 0 && stall < .6) { W.v = Math.max(W.v, -(1.4 + g * .3)); if (g < 14) this.pit = damp(this.pit, .035, 3.5, dt); } } if (stall > .5 && this.F.player?.car === this && (this.warn = (this.warn || 0) - dt) < 0) { this.warn = 6; G.ui.toast('Too slow, the nose is dropping. Hold W'); }
    }
    this.h += this.yr * dt; const s = this.fx, c = this.fz; this.vx = v * s + vl * c; this.vz = v * c - vl * s; this.x += this.vx * dt; this.z += this.vz * dt; this.y += W.v * dt; this._bounds(); const rest = this._ground(y0, V.floats); if (rest && this.pit < -.05) this.pit = damp(this.pit, 0, 12, dt);
    this.pitch = this.pit + (rest ? 0 : Math.sin(this.F.time * 1.4) * .006); this.slip = this.acc = 0; this.py = 0;
    if (V.span) for (const q of [-1, 1]) { const [x, z] = this.point(q * V.span * Math.cos(this.roll), 0), o = { x, z }, y = this.y + V.H * .34 + Math.sin(this.roll) * q * V.span; if (this.F.city.push(o, .3, y) && this.speed > 5) { const n = Math.hypot(o.x - x, o.z - z) || 1; this.yr += q * 1.2; this.x += (o.x - x) / n * .3; this.z += (o.z - z) / n * .3; if ((this.clip = (this.clip || 0) - dt) < 0) { this.clip = .5; this.F._crash(this, null, Math.min(30, this.speed * .5), { px: x, pz: z }); } } }
    if (this.sea && rest && this.speed > 4 && Math.random() < dt * 40 && this.d < 120) G.fx.put('splash', this.x - s * 2 + rand(-1.2, 1.2), .2, this.z - c * 2, this.vx * .3 + rand(-2, 2), 2.4, this.vz * .3 + rand(-2, 2), 2.5);
  }

  _boat(dt) {
    const S = this.S, I = this.in, C = this.F.city, t = this.F.time, ski = this.type === 'jetski', s0 = this.fx, c0 = this.fz; let v = this.vx * s0 + this.vz * c0, vl = this.vx * c0 - this.vz * s0; if (this.dead) I.t = I.b = I.s = 0; const eng = this.burn > 0 ? .2 : 1;
    v += (I.t * S.a * eng * Math.max(0, 1 - Math.pow(Math.max(0, v) / S.v, 1.7)) - I.b * (v > .5 ? S.b : 2.4 * Math.max(0, 1 + v / 5)) - v * (.12 + (I.hb ? .5 : 0)) - Math.sign(v) * Math.min(Math.abs(v), .1)) * dt; vl = damp(vl, 0, I.hb ? .5 : ski ? 1.8 : 1.3, dt); const k = clamp(v / 7, -1, 1); this.yr = damp(this.yr, I.s * S.k * k * (1 - .35 * smooth(12, S.v, v)), 3, dt);
    this.h += this.yr * dt; const s = this.fx, c = this.fz; this.vx = v * s + vl * c; this.vz = v * c - vl * s; const ox = this.x, oz = this.z; this.x += this.vx * dt; this.z += this.vz * dt; this._bounds();
    let nx = 0, nz = 0, n = 0; for (const [l, a] of [[0, this.hl], [0, -this.hl], [this.hw, .5 * this.hl], [-this.hw, .5 * this.hl], [this.hw, -.6 * this.hl], [-this.hw, -.6 * this.hl]]) { const [x, z] = this.point(l, a); if (!this._sea(x, z)) { nx += this.x - x; nz += this.z - z; n++; } }
    if (n) { const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const vn = this.vx * nx + this.vz * nz; this.x = ox + nx * .06; this.z = oz + nz * .06; if (n > 4) { this.x += nx * .3; this.z += nz * .3; } if (vn < 0) { this.vx -= nx * vn * 1.35; this.vz -= nz * vn * 1.35; if (vn < -2.5) this.F._crash(this, null, -vn * .8, { px: this.x - nx * this.hl, pz: this.z - nz * this.hl, nx, nz }); } this.yr *= .6; }
    const w = (a, b) => Math.sin(a * .21 + t * 1.15) * .07 + Math.sin(b * .27 - t * .9) * .06, pl = smooth(4, 15, v); this.y = damp(this.y, w(this.x, this.z) + pl * .16 - (this.dead ? Math.min(3, (this.soak = (this.soak || 0) + dt * .4)) : 0), 7, dt); this.pitch = damp(this.pitch, (ski ? .10 : .075) * smooth(1, 7, v) * (1 - .45 * pl) + (w(this.x + s * 4, this.z + c * 4) - w(this.x - s * 4, this.z - c * 4)) * .14 * (1 + pl * 1.4) + I.t * .02, 5, dt); this.roll = damp(this.roll, clamp(-this.yr * .24 * (.3 + pl), -.42, .42) + w(this.z, this.x) * .16, 5, dt);
    this.slip = 0; this.acc = 0; this.sink = 0; this.py = 0; this.steer = damp(this.steer, I.s * .5, 6, dt); this.spin += v * dt; if (Math.abs(v) > 3 && this.d < 140) { this.foam = (this.foam || 0) + dt * Math.min(70, 14 + v * 2.2); while (this.foam > 1) { this.foam--; const q = chance(.5) ? 1 : -1, [x, z] = this.point(q * this.hw * rand(.4, 1), -this.hl + rand(0, this.hl)); G.fx.put('splash', x, .18, z, this.vz / (Math.abs(v) + .1) * q * v * .14 + this.vx * .25, rand(.8, 1.4) + v * .06, -this.vx / (Math.abs(v) + .1) * q * v * .14 + this.vz * .25, 1.1 + v * .07); } }
  }

  /** Two wheels. A bike turns by leaning: the bars ask for a turn, and the lean it needs (never more than the tyres hold) builds up and comes off smoothly. */
  _bike(dt) {
    const S = this.S, I = this.in, V = this.V, C = this.F.city, mine = this.F.player?.car === this; if ((this.wing || this.F.wings && mine) && this._fly(dt)) { this.lean = damp(this.lean, 0, 5, dt); this.fork = damp(this.fork, 0, 5, dt); this.pv = 0; return; }
    if (this.dead || this.fell) { I.t = I.b = I.s = 0; I.hb = true; } const sf = C.surface(this.x, this.z, this.y), wet = this.F.wet || 0, mu = S.g * (sf === 3 ? .74 : sf === 0 ? .15 : 1) * (1 - wet * .14) * (this.flat ? .9 : 1), wear = this.hp / S.hp, eng = this.burn > 0 ? .25 : wear < .3 ? .45 + wear * 1.6 : 1, dash = mine && V.pedal && I.t > 0 && free() && (key.has('ShiftLeft') || key.has('ShiftRight')), top = S.v * (dash ? 1.4 : 1), pull = S.a * (dash ? 1.7 : 1), n = 2, h = dt / n, vf0 = this.fwd;
    for (let q = 0; q < n; q++) {
      const sn = Math.sin(this.h), cs = Math.cos(this.h); let vf = this.vx * sn + this.vz * cs, vl = this.vx * cs - this.vz * sn; const sp = Math.abs(vf), skid = I.hb && sp > 3.5 && !this.fell; let a = 0;
      if (I.t > 0) a += vf < -.3 ? S.b * I.t : pull * eng * I.t * (1.25 - .25 * Math.min(1, sp / 12)) * Math.max(0, 1 - Math.pow(Math.max(0, vf) / top, 2.2)); if (I.b > 0) a += vf > .3 ? -S.b * Math.min(1, mu) * I.b : -2.4 * I.b * Math.max(0, 1 + vf / 2.4);
      a -= Math.sign(vf) * Math.min(sp / h, .18 + (I.t ? 0 : V.pedal ? .25 : .9) + (I.hb ? (this.fell ? 7 : 4.6) * mu : 0) + (sf === 3 ? .8 : 0)) + vf * .005;
      const geo = sp * Math.tan(S.k) / V.wb, hold = (V.pedal ? .62 : 1.06) * mu * 9.81 * (1 - .24 * smooth(20, 48, sp)) / Math.max(sp, 1), most = geo * hold / Math.pow(geo ** 4 + hold ** 4 + 1e-9, .25), want = (I.s + (this.dn ? (this.dn[1] - this.dn[0]) * .05 : 0)) * most * (Math.sign(vf) || 1) * (skid ? 1.5 : 1);
      this.yr = clamp(this.yr, -4.5, 4.5); this.yr += (want - this.yr) * (1 - Math.exp(-(Math.abs(want) < Math.abs(this.yr) || want * this.yr < 0 ? 11 : V.pedal ? 7 : lerp(10, 6.5, smooth(4, 28, sp))) * h));
      const u = vl; vl -= vf * this.yr * h; vf += (a + u * this.yr) * h; vl *= Math.exp(-(skid ? 2.3 : 17) * h); if (I.b > 0 && !I.t && vf0 > 0 && vf < 0 && vf > -.6) vf = 0;
      this.h += this.yr * h; const s2 = Math.sin(this.h), c2 = Math.cos(this.h); this.vx = vf * s2 + vl * c2; this.vz = vf * c2 - vl * s2; this.x += this.vx * h; this.z += this.vz * h; this.slip = skid ? Math.abs(vl) + 1.5 : Math.abs(vl) * .5; this.spin += (skid ? 0 : vf) * h / V.r;
    }
    const v = this.fwd, sp = Math.abs(v); this.acc = (v - vf0) / dt; if (sf === 0 && C.terrain(this.x, this.z, this.y) < 90 && !C.tiles.has(-1)) this.sink = (this.sink || 0) + dt; else this.sink = 0; if (this.sink > .1) { this.vx *= 1 - 1.4 * dt; this.vz *= 1 - 1.4 * dt; }
    this.steer = damp(this.steer, sp < 3.5 ? I.s * S.k * .85 : clamp(Math.atan(V.wb * this.yr / sp) * 1.5, -.5, .5), 11, dt); this.fork = this.steer; this.settle(dt);
    const idle = sp < .7, L = this.dead || this.fell ? 1.32 : idle ? (this.driver ? -.06 : -.16) : this._tilt(v * this.yr); this.lean = damp(this.lean, L, this.fell ? 7 : idle ? 6 : 13, dt);
    this.pv = damp(this.pv || 0, V.pedal ? 0 : clamp(this.acc * (this.type === 'moto' ? .020 : .006), -.07, sp > 1 ? .17 : 0) * (sp > 1 ? 1 : 0), 7, dt);
  }
  /** How far over for this much sideways pull: true to life at first, easing off at what looks right for the machine. */
  _tilt(a) { const m = this.V.pedal ? .46 : this.type === 'scooter' ? .58 : .80; return -m * Math.tanh(Math.atan(a / 9.81) / m); }
  /** Ride height and slope for two wheels in line: a kerb under one side does not tip it over. */
  settle(dt) {
    if (this.kind !== 'bike') return super.settle(dt); const C = this.F.city, b = this.V.wb / 2, s = Math.sin(this.h), c = Math.cos(this.h), W = this.wing, at = (l) => { const x = this.x + s * l, z = this.z + c * l; return W ? Math.max(C.deck(x, z, this.y + 1), W.high > 2 ? this.y - 1 : -9) : C.ground(x, z, this.y + .4); }, f = at(b), r = at(-b), y = this.sink > .1 ? this.y - dt * .9 : W?.high > 2 ? Math.max(f, r) : (f + r) / 2, pi = Math.atan2(f - r, b * 2);
    if (Math.abs(this.y - y) > 2.5) { this.y = y; this.py = 0; this.pitch = pi; } else { this.py += ((y - this.y) * 120 - this.py * 19) * dt; this.y += this.py * dt; this.pitch = damp(this.pitch, pi, 12, dt); } this.roll = damp(this.roll, 0, 12, dt); this.susp.fill(0);
  }
  /** Once a frame: the lean of a bike on its rails, and the pedals. */
  _tick() {
    const t = this.F.time; if (this.tt === t) return; const dt = clamp(t - (this.tt ?? t), 0, .1), v = this.mode === 'rail' ? this.v || 0 : this.fwd; this.tt = t; if (this.mode === 'rail') { const w = dt > 0 ? clamp(wrap(this.h - (this.h0 ?? this.h)) / dt, -2, 2) : 0; this.h0 = this.h; if (dt > 0) this.lean = damp(this.lean, v < .5 ? -.05 : this._tilt(v * w), 5, dt); this.fork = this.steer; }
    if (this.V.pedal && (this.mode === 'rail' || this.ghost ? v > .8 : this.in.t > .1)) this.pedal += dt * clamp(v * 1.15, 2.5, 10.5);
  }
  matrix() { if (this.kind !== 'bike') return super.matrix(); this._tick(); const r = this.roll, p = this.pitch, y = this.y, q = this.pv || 0; this.roll = r + this.lean; this.pitch = p + q; this.y = y + Math.abs(Math.sin(q)) * this.V.wb / 2; const m = super.matrix(); this.roll = r; this.pitch = p; this.y = y; return m; }
}

// ---------------------------------------------------------------- drawing
function moving() { const m = kitMaterial(), f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.vertexShader = 'attribute float aId; flat varying float vId;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vId = aId;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n flat varying float vId;').replace('#include <color_fragment>', '#include <color_fragment>\n oid_ = vId;').replace('diffuseColor.rgb = vM.w', 'oid_ = vId; diffuseColor.rgb = vM.w'); }; const k = m.customProgramCacheKey; m.customProgramCacheKey = () => k() + 'mv'; return m; }
class Bodies extends Pool {
  constructor(root, geo, mat, cap, shadow = true) { const id = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); id.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aId', id); super(root, geo, mat, cap, { shadow }); this.id = id; }
  put(m, c, id) { if (this.n >= this.cap) return; this.a.set(m, this.n * 16); const q = this.n * 4; this.ta[q] = c[0]; this.ta[q + 1] = c[1]; this.ta[q + 2] = c[2]; this.ta[q + 3] = 1; this.id.array[this.n++] = id; }
  end() { super.end(); if (this.n) { this.id.clearUpdateRanges(); this.id.addUpdateRange(0, this.n); this.id.needsUpdate = true; } this.n = 0; }
}
const A_ = new THREE.Matrix4(), B_ = new THREE.Matrix4(), C_ = new THREE.Matrix4(), E_ = new THREE.Euler(), DARK = [.012, .012, .014];
export class CraftView {
  constructor(root) { this.types = crafts(); this.p = {}; this.parts = {}; const m = moving(); for (const k in this.types) { const t = this.types[k]; t.craft = t.kind; t.r = t.r || .32; t.off = 0; this.p[k] = new Bodies(root, t.K.geometry(), m, CAPS[k]); this.parts[k] = t.parts.map((q) => new Bodies(root, q.K.geometry(), m, CAPS[k], q.kind !== 'rotor' && q.kind !== 'prop')); t.K = null; for (const q of t.parts) q.K = null; } this.rider = new Bodies(root, rider().geometry(), m, 40); }
  draw(c, m, id = 0) {
    const t = this.types[c.type], col = c.dead ? DARK : c.tint; this.p[c.type].put(m, col, id); A_.fromArray(m); const spin = c.spin || 0;
    t.parts.forEach((q, i) => { let a = q.ax === 0 ? [spin, 0, 0] : q.ax === 1 ? [0, spin, 0] : [0, 0, spin]; if (q.kind === 'fork') a = [-.42, 0, 0]; if (q.kind === 'crank') a = [c.pedal || 0, 0, 0]; E_.set(a[0], a[1], a[2]); if (q.kind === 'fork') { B_.makeRotationX(-.0).multiply(C_.makeRotationY(c.fork || 0)); } else B_.makeRotationFromEuler(E_); if (q.kind === 'front') B_.premultiply(C_.makeRotationY(c.fork || 0)); B_.setPosition(q.at[0], q.at[1], q.at[2]); C_.multiplyMatrices(A_, B_); this.parts[c.type][i].put(C_.elements, col, id); });
    const S = t.saddle; if (!c.real && (S && c.driver && !c.dead || c.driver && t.hip)) { const H = S ? S.hip : t.hip; B_.makeRotationX(S ? S.lean * .6 : 0); B_.setPosition(H[0], H[1] + (S ? Math.sin((c.pedal || 0) * 2) * (t.pedal ? .012 : 0) : 0), H[2]); C_.multiplyMatrices(A_, B_); this.rider.put(C_.elements, c.driver, id); }
  }
  end() { for (const k in this.p) { this.p[k].end(); for (const q of this.parts[k]) q.end(); } this.rider.end(); }
}

// ---------------------------------------------------------------- where they wait
// (src/moorings.js)

export class Sky {
  constructor() {
    this.sites = []; this.t = 0; this.cop = null; this.copT = 0; this.jump_ = null; const root = G.fleet.root; const k = new Kit(); // the canopy: nine puffed cells, risers and lines
    for (let i = 0; i < 9; i++) { const a = (i - 4) * .155, x = Math.sin(a) * 6.2, y = 5.9 + (Math.cos(a) - 1) * 6.2; k.paint(i % 2 ? 0xf1efe8 : 0xffffff, .8, 0, 0, i % 2 ? 0 : 1).push(x, y, 0, 0, 0, -a); for (let j = 0; j < 5; j++) { const z = 1.15 - j * .56; k.box(.98, [.34, .40, .34, .24, .12][j], .57, 0, .1, z); } k.pop(); }
    k.paint(0xd8d6d0, .8); for (let i = 0; i < 9; i += 2) for (const z of [.9, -.7]) { const a = (i - 4) * .155; k.bar(Math.sin(a) * 6.1, 5.9 + (Math.cos(a) - 1) * 6.2, z, i < 4 ? -.2 : i > 4 ? .2 : 0, 1.7, 0, .008, 4); } this.canopy = new Pool(root, k.geometry(), kitMaterial({ two: true }), 10, { shadow: true }); this.pack = new Pack(root);
    const g = new THREE.ConeGeometry(1, 1, 28, 1, true); g.translate(0, -.5, 0); this.beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: .011, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); this.beam.visible = false; this.beam.frustumCulled = false; root.add(this.beam); this.spot = new THREE.SpotLight(0xdfe9ff, 0, 160, .13, .6, 1); root.add(this.spot, this.spot.target);
    for (const [name, kind, x, z, h, wx, wz, L] of MOORINGS) this.sites.push({ name, kind, x, z, h, wx, wz, L: kind === 'heli' ? [['heli', 0, 0]] : L.map((t, i) => (kind === 'plane' ? [t, 0, i * 14] : [t, i % 2 * .8, i * 3.3])) });
    bus.on('crash', (e) => { for (const c of [e.a, e.b]) if (c?.V.craft === 'bike' && e.v > 8.5) this.toss(c, e.v); });
    bus.on('sat', (c) => { const K = c.V.craft; if (!K || this.told === c.type) return; this.told = c.type; G.ui.toast({ heli: 'Hold Shift to climb, C to come down. W and S tilt, A and D turn, Space to hover', plane: 'Hold W to roll, then Shift to pull up. C noses down, A and D bank, S slows', boat: 'W and S for the throttle, A and D to steer. F by the shore to get off', bike: c.V.pedal ? 'W to pedal, hold Shift to pedal hard. Space skids the back wheel' : 'A and D lean into the turn. Space skids the back wheel round. A hard crash throws you off' }[K]); });
  }
  add(type, x, z, h, o = {}) { const c = G.fleet.add(new Craft(G.fleet, type, x, z, h, o.tint)); c.keep = o.keep ?? true; c.stay = true; c.in.hb = true; return c; }
  /** Close by, whoever rides past is a real person; further off the simple figure in CraftView will do. */
  _riders() {
    const L = []; for (const c of G.fleet.cars) { if (c.V.craft !== 'bike') continue; const q = c.real; if (q?.rider) { if (!c.driver || c.d > 62) G.people.remove(q); else L.push(c); } else if (!q && c.driver && !c.dead && !c.gone && !c.pilot && c.d < 48 && c !== G.player.car) L.push(c); }
    L.sort((a, b) => a.d - b.d).slice(0, 8).forEach((c) => { if (c.real) return; const w = G.people._pick(c.x, c.z), q = w && G.people.add(w.name, { x: c.x, z: c.z, h: c.h, kind: 'cast' }); if (!q) return; q.rider = true; q.brain = (o) => o.stop(); sitIn(q, c, 0); });
  }
  /** The person riding c, if there is a real one, becomes a passer-by again. */
  off(c) { const q = c.real; if (!q?.rider) return null; rise(q); q.rider = false; q.brain = null; q.kind = 'crowd'; q.state = 'walk'; q.q = []; return q; }
  /** Somebody comes off a bike. */
  toss(c, v) { const P = G.player; if (c.dead || P.car === c && (P.p.god || G.fleet.tank)) return; c.fell = true; const vx = c.vx, vz = c.vz; if (P.car === c) { P.leave(true); P.p.y = c.y + .5; G.people.knock(P.p, vx * .7 || rand(-1, 1), vz * .7, 3 + v * .55, .5); P.p.hp -= Math.max(0, v - 6) * 2.4; if (P.p.hp <= 0) G.people.hurt(P.p, 1, null, vx, vz, 3); return; } if (!c.driver || c.d > 90) { c.setDriver(false); return; } const R = this.off(c), w = R || G.people._pick(c.x, c.z), q = R || w && G.people.add(w.name, { x: c.x, z: c.z, h: c.h }); c.setDriver(false); if (q) { q.y = c.y + .5; G.people.knock(q, vx * .7, vz * .7, 3 + v * .5, .5); } }

  // ------------------------------------------------------------ the parachute
  get falling() { return !!this.jump_; }
  /** Out of c in mid-air, or off the roof it stands on (src/skydive.js). */
  jump(c, off = 0) { bail(this, c, off); }
  leap(x, y, z, h, v) { plunge(this, x, y, z, h, v); }
  /** Off somewhere high with whatever is on your own back. */
  hop(x, y, z, h, v) { plunge(this, x, y, z, h, v, false); }

  // ------------------------------------------------------------ the police helicopter
  /** Can the helicopter see you? Not under a bridge or a roof, and at night only in its light. */
  spots() { const c = this.cop; if (!c || c.dead) return false; const P = G.player, d = Math.hypot(c.x - P.x, c.z - P.z); return d < 130 && !G.city.cover?.(P.x, P.z, P.y + 1.5) && G.city.clear(c.x, c.y - .5, c.z, P.x, P.y + 1.4, P.z); }
  _copter(dt) {
    const O = G.police, P = G.player; let c = this.cop; if (c && (c.gone || c.dead)) { if (c.dead) this.copT = 70; c = this.cop = null; }
    if (!c) { this.beam.visible = false; this.spot.intensity = 0; if (O.heat >= 3 && !O.noPolice && (this.copT -= dt) < 0 && !G.black && Math.abs(P.x) < 5200) { const a = rand(TAU), x = P.x + Math.sin(a) * 260, z = P.z + Math.cos(a) * 260; c = this.cop = this.add('copter', x, z, a + Math.PI); c.y = Math.max(90, G.city.deck(x, z, 600) + 30); c.wing.air = true; c.rot = 1; c.brain = true; c.orb = rand(TAU); c.driver = null; G.ui.notice('Police helicopter overhead', 'police'); } else if (O.heat < 3) this.copT = 9; return; }
    c.brain = true; const away = O.heat < 3, K = O.known || P; c.orb += dt * .16; let tx = K.x + Math.sin(c.orb) * 42, tz = K.z + Math.cos(c.orb) * 42; if (away) { tx = c.x + c.fx * 300; tz = c.z + c.fz * 300; if (c.d > 330) { G.fleet.remove(c); this.cop = null; return; } }
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz), e = wrap(Math.atan2(dx, dz) - c.h), I = c.in; I.hb = false; I.s = clamp(e * 1.6, -1, 1); I.t = Math.abs(e) < 1.1 ? clamp((d - 6) / 45, 0, 1) : 0; I.b = d < 14 && c.fwd > 5 ? .5 : 0; let top = G.city.ground(K.x, K.z, 0) + 48; for (const q of [0, 14, 30, 55]) top = Math.max(top, G.city.deck(c.x + c.fx * q, c.z + c.fz * q, 900) + 16); c.wing.up = c.y < top - 2 ? 1 : c.y > top + 14 && !away ? -1 : 0; if (c.y < top - 12) I.t *= .25;
    const see = this.spots(), n = G.view.night; this.aim = this.aim || { x: K.x, z: K.z }; const gx = see ? P.x : K.x + Math.sin(G.time * .5) * 14, gz = see ? P.z : K.z + Math.cos(G.time * .37) * 14; this.aim.x = damp(this.aim.x, gx, 2.6, dt); this.aim.z = damp(this.aim.z, gz, 2.6, dt); const gy = G.city.ground(this.aim.x, this.aim.z, P.y), [sx, sz] = c.point(0, 1.6), lit = n > .22 && !away; this.beam.visible = lit; this.spot.intensity = lit ? 2600 * n : 0; if (lit) { this.spot.position.set(sx, c.y + .1, sz); this.spot.target.position.set(this.aim.x, gy, this.aim.z); this.spot.target.updateMatrixWorld(); const l = Math.hypot(this.aim.x - sx, gy - c.y, this.aim.z - sz); this.beam.position.set(sx, c.y + .1, sz); this.beam.quaternion.setFromUnitVectors(V_.set(0, -1, 0), W_.set(this.aim.x - sx, gy - c.y, this.aim.z - sz).normalize()); this.beam.scale.set(l * .115, l, l * .115); this.beam.updateMatrixWorld(); }
    if (O.heat >= 4 && see && (c.gun = (c.gun ?? 3) - dt) < 0 && !P.p.down && G.mode !== 'title') { if (!(c.shots > 0)) c.shots = 5; const m = { x: sx, y: c.y + .4, z: sz }, r = Math.hypot(P.x - sx, P.z - sz), sp = .05 + Math.min(.06, P.speed * .003); G.arms._ray({ kind: 'cop', x: c.x, z: c.z, gunner: { side: 'foe' } }, m, P.x + rand(-sp, sp) * r, P.y + .9 + rand(-sp, sp) * r * .5, P.z + rand(-sp, sp) * r, 7); G.audio.gun(sx, sz, .9); c.gun = --c.shots > 0 ? .13 : rand(2.4, 4.5); }
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    if (this.jump_) falling(this, dt); this._copter(dt); if ((this.t -= dt) > 0) return; this.t = .5; this._riders(); const P = G.player;
    for (const S of this.sites) { const d = Math.hypot(S.x - P.x, S.z - P.z); if (d < 240 && !S.on && G.city.ready(S.x, S.z)) { S.on = []; S.L.forEach(([t, a, b], i) => { const s = Math.sin(S.h), c = Math.cos(S.h), x = S.x + s * a + c * b, z = S.z + c * a - s * b; if (!G.city.ready(x, z)) return; if (S.taken?.has(i) || G.fleet.cars.some((o) => Math.hypot(o.x - x, o.z - z) < 4)) return; const q = this.add(t, x, z, S.h); q.site = i; if (S.kind === 'boat') q.lockedFor = null; S.on.push(q); }); } else if (d > 330 && S.on) { for (const q of S.on) if (!q.drove && !q.gone) G.fleet.remove(q); else if (q.drove) q.keep = false; S.on = null; } }
  }
  draw() { const F = this.canopy, J = this.jump_; F.begin(); if (J?.open) { const p = G.player.p, o = J.open; F.add(p.x, p.y + .05, p.z, p.h, .25 + .75 * o, .5 + .5 * o, .25 + .75 * o, .55, .04, .05); } G.multi?.canopies(F); F.end(); this.pack.draw(); }
  /** Where to step off a boat: the nearest dry land within reach. */
  shore(c) { let b = null, B = 1e9; for (let r = c.hw + .6; r < 9; r += .8) { for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, s = G.city.surface(x, z, .8); if (s === 0 || s === 7) continue; const q = { x, z }; if (G.city.push(q, .3, 1.6)) continue; if (r < B) { B = r; b = q; } } if (b) return b; } return null; }
  marks() { return this.sites.map((s) => ({ x: s.wx ?? s.x, z: s.wz ?? s.z, name: s.name, k: s.kind })); }
}
const V_ = new THREE.Vector3(), W_ = new THREE.Vector3();
/** Which two-wheeler, if any, is chained up in a kerb space that no car took. */
export const chained = (x, z) => { const r = hash(x, z, 9); return r < .30 ? 'scooter' : r < .48 ? 'moto' : r < .62 ? 'bicycle' : null; };
