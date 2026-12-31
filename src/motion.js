// What the recorded clips cannot know: where the ground is under each foot, which way the body leans when it speeds up or turns,
// and how a body goes down when something hits it.
import { clamp, damp } from './core.js';

const mul = (o, i, ax, ay, az, aw, bx, by, bz, bw) => { o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz; };
const V = [0, 0, 0], Q = new Float32Array(4), Q1 = new Float32Array(4), Q2 = new Float32Array(4);
/** v turned by quaternion q[i..]; the result is left in V. */
function turn(q, i, x, y, z) { const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); V[0] = x + w * tx + b * tz - c * ty; V[1] = y + w * ty + c * tx - a * tz; V[2] = z + w * tz + a * ty - b * tx; return V; }
/** Turn a world rotation so that direction a points along b. */
export function aim(q, i, ax, ay, az, bx, by, bz) {
  const la = Math.hypot(ax, ay, az) || 1, lb = Math.hypot(bx, by, bz) || 1; ax /= la; ay /= la; az /= la; bx /= lb; by /= lb; bz /= lb; let w = 1 + ax * bx + ay * by + az * bz, x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; if (w < 1e-4) { x = 0; y = 1; z = 0; w = 0; } const l = Math.hypot(x, y, z, w); mul(q, i, x / l, y / l, z / l, w / l, q[i], q[i + 1], q[i + 2], q[i + 3]);
}
/** A rotation from a sideways and an upward direction. */
function basis(o, sx, sy, sz, ux, uy, uz) {
  let l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; const d = sx * ux + sy * uy + sz * uz; sx -= d * ux; sy -= d * uy; sz -= d * uz; l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l; const fx = sy * uz - sz * uy, fy = sz * ux - sx * uz, fz = sx * uy - sy * ux, t = sx + uy + fz; let s;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; o[3] = s / 4; o[0] = (uz - fy) / s; o[1] = (fx - sz) / s; o[2] = (sy - ux) / s; } else if (sx > uy && sx > fz) { s = Math.sqrt(1 + sx - uy - fz) * 2; o[3] = (uz - fy) / s; o[0] = s / 4; o[1] = (ux + sy) / s; o[2] = (fx + sz) / s; }
  else if (uy > fz) { s = Math.sqrt(1 + uy - sx - fz) * 2; o[3] = (fx - sz) / s; o[0] = (ux + sy) / s; o[1] = s / 4; o[2] = (fy + uz) / s; } else { s = Math.sqrt(1 + fz - sx - uy) * 2; o[3] = (sy - ux) / s; o[0] = (fx + sz) / s; o[1] = (fy + uz) / s; o[2] = s / 4; } return o;
}

// ---------------------------------------------------------------- feet
const LEG = [[24, 25, 26, 27], [28, 29, 30, 31]];
/** Keep the standing foot where it was put down, step when the body has turned away from it, and bend the knees to kerbs and slopes.
 *  Works on the finished pose in model space (metres, +z forward). */
export function plant(rig, p, WP, WQ, city, dt) {
  const s = p.scale, c = Math.cos(p.h), sn = Math.sin(p.h), rest = rig.bp[26 * 3 + 1], F = p.feet || (p.feet = [0, 1].map(() => ({ on: false, x: 0, z: 0, h: 0, ox: 0, oz: 0, oh: 0, up: 0, st: 1, g: 0 }))), moving = p.speed > .16, fresh = !(p.footT >= p.P.fr - 2); p.footT = p.P.fr;
  let low = 0; for (let i = 0; i < 2; i++) {
    const f = F[i], v = LEG[i][2] * 3, mx = WP[v], my = WP[v + 1], mz = WP[v + 2], ax = p.x + s * (c * mx + sn * mz), az = p.z + s * (c * mz - sn * mx); if (fresh) { f.on = false; f.ox = f.oz = f.oh = f.up = 0; f.st = 1; f.g = clamp(city.ground(ax, az, p.y) - p.y, -.3, .3); }
    const down = my < rest + (moving ? .028 : .06);
    if (f.st < 1) { f.st = Math.min(1, f.st + dt / .27); const k = f.st * f.st * (3 - 2 * f.st); f.ox = f.sx * (1 - k); f.oz = f.sz * (1 - k); f.oh = f.sh * (1 - k); f.up = Math.sin(Math.PI * f.st) * .055; if (f.st >= 1) { f.on = true; f.x = ax; f.z = az; f.h = p.h; f.up = 0; } }
    else if (down && !p.leap) {
      if (!f.on) { f.on = true; f.x = ax + f.ox; f.z = az + f.oz; f.h = p.h + f.oh; } let dx = f.x - ax, dz = f.z - az, dh = f.h - p.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); const d = Math.hypot(dx, dz), far = moving ? .20 : .11;
      if (!moving && (d > far || Math.abs(dh) > .5) && F[1 - i].st >= 1) { f.st = 0; f.on = false; f.sx = dx; f.sz = dz; f.sh = clamp(dh, -.9, .9); f.ox = dx; f.oz = dz; f.oh = f.sh; } else { if (d > far + .06) { const k = (far + .06) / d; dx *= k; dz *= k; f.x = ax + dx; f.z = az + dz; } dh = clamp(dh, -.8, .8); f.ox = dx; f.oz = dz; f.oh = dh; }
    } else { f.on = false; const k = Math.exp(-dt * 11); f.ox *= k; f.oz *= k; f.oh *= k; }
    const wx = ax + f.ox, wz = az + f.oz, g = p.leap ? 0 : clamp(city.ground(wx, wz, p.y) - p.y, -.32, .32); f.g = damp(f.g, g, 16, dt); low = Math.min(low, f.g); f.tx = mx + (c * f.ox - sn * f.oz) / s; f.tz = mz + (sn * f.ox + c * f.oz) / s; f.ty = Math.max(my + (f.g + f.up) / s, rest * .9 + f.g / s);
  }
  p.sink = fresh ? low : damp(p.sink || 0, low, 9, dt); if (p.sink < -.002) for (let v = 1; v < 96; v += 3) WP[v] += p.sink / s;
  for (let i = 0; i < 2; i++) {
    const f = F[i], [T, K, A, O] = LEG[i], h = T * 3, k = K * 3, v = A * 3, o = O * 3, hx = WP[h], hy = WP[h + 1], hz = WP[h + 2], a = Math.hypot(rig.off[k], rig.off[k + 1], rig.off[k + 2]), b = Math.hypot(rig.off[v], rig.off[v + 1], rig.off[v + 2]), kx = WP[k], ky = WP[k + 1], kz = WP[k + 2], fx = WP[v], fy = WP[v + 1], fz = WP[v + 2];
    let dx = f.tx - hx, dy = f.ty - hy, dz = f.tz - hz, d = Math.hypot(dx, dy, dz) || 1e-3; if (Math.hypot(f.tx - fx, f.ty - fy, f.tz - fz) < .0015 && Math.abs(f.oh) < .01) continue; const D = clamp(d, Math.abs(a - b) + .03, (a + b) * .998); dx /= d; dy /= d; dz /= d;
    let px = kx - hx, py = ky - hy, pz = kz - hz; { const l = Math.hypot(fx - hx, fy - hy, fz - hz) || 1, ux = (fx - hx) / l, uy = (fy - hy) / l, uz = (fz - hz) / l, q = px * ux + py * uy + pz * uz; px -= q * ux; py -= q * uy; pz -= q * uz + -.012; } { const q = px * dx + py * dy + pz * dz; px -= q * dx; py -= q * dy; pz -= q * dz; } const pl = Math.hypot(px, py, pz) || 1;
    const ca = (a * a + D * D - b * b) / (2 * a * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), nx = hx + (dx * ca + px / pl * sa) * a, ny = hy + (dy * ca + py / pl * sa) * a, nz = hz + (dz * ca + pz / pl * sa) * a, ex = hx + dx * D, ey = hy + dy * D, ez = hz + dz * D;
    aim(WQ, T * 4, kx - hx, ky - hy, kz - hz, nx - hx, ny - hy, nz - hz); aim(WQ, K * 4, fx - kx, fy - ky, fz - kz, ex - nx, ey - ny, ez - nz); WP[k] = nx; WP[k + 1] = ny; WP[k + 2] = nz; WP[v] = ex; WP[v + 1] = ey; WP[v + 2] = ez;
    if (Math.abs(f.oh) > .004) { const S = Math.sin(f.oh / 2), C = Math.cos(f.oh / 2); for (const B of [A, O]) { const q = B * 4; mul(WQ, q, 0, S, 0, C, WQ[q], WQ[q + 1], WQ[q + 2], WQ[q + 3]); } } turn(WQ, A * 4, rig.off[o], rig.off[o + 1], rig.off[o + 2]); WP[o] = ex + V[0]; WP[o + 1] = ey + V[1]; WP[o + 2] = ez + V[2];
  }
}

/** Lean into speeding up, braking and bends; look where the turn is going; rock when bumped or hit. */
export function sway(p, dt) {
  const vx = p.vx, vz = p.vz, k = 1 / Math.max(dt, .004), fx = clamp((vx - (p.pvx ?? vx)) * k, -14, 14), fz = clamp((vz - (p.pvz ?? vz)) * k, -14, 14); p.pvx = vx; p.pvz = vz; p.ax = damp(p.ax || 0, fx, 7, dt); p.az = damp(p.az || 0, fz, 7, dt);
  const c = Math.cos(p.h), s = Math.sin(p.h), f = p.ax * s + p.az * c, l = p.ax * c - p.az * s; let w = p.h - (p.ph ?? p.h); w = Math.atan2(Math.sin(w), Math.cos(w)) * k; p.ph = p.h; p.lead = damp(p.lead || 0, clamp(w * .15, -.5, .5), 8, dt);
  p.lnP = damp(p.lnP || 0, clamp(f * .017, -.13, .12) + (p.speed > 3 ? .03 : 0), 9, dt); p.lnR = damp(p.lnR || 0, clamp(-l * .020, -.17, .17), 9, dt);
  p.svx = (p.svx || 0) + (-120 * (p.leanX || 0) - 13 * (p.svx || 0)) * Math.min(dt, .03); p.svz = (p.svz || 0) + (-120 * (p.leanZ || 0) - 13 * (p.svz || 0)) * Math.min(dt, .03); p.leanX = clamp((p.leanX || 0) + p.svx * Math.min(dt, .03), -.6, .6); p.leanZ = clamp((p.leanZ || 0) + p.svz * Math.min(dt, .03), -.5, .5);
}
/** A shove in world direction (dx, dz). */
export function shove(p, dx, dz, a) { const l = Math.hypot(dx, dz) || 1, c = Math.cos(p.h), s = Math.sin(p.h); dx /= l; dz /= l; p.svx = (p.svx || 0) + (dx * s + dz * c) * a; p.svz = (p.svz || 0) - (dx * c - dz * s) * a; }

// ---------------------------------------------------------------- jumping and falling
// Whole-body poses, blended by weight. Hands and feet are only steered to these points once, when the poses are made (Rig.still); at run time
// nothing but joint angles is mixed, so no elbow or knee can flip over. Per pose: left ankle and right ankle [x out, y up, z ahead, toes up],
// left hand and right hand [x out, y up, z ahead], or a number: as in a run, from -1 swung all the way back to 1 all the way forward; how far the hips drop, how far the chest and the lower back bend forward.
export const POSES = {
  wind: [[.10, .085, 0, 0], [.10, .085, 0, 0], -.6, -.6, .21, .16, .22],
  land: [[.12, .085, .02, 0], [.12, .085, .02, 0], [.40, .92, .26], [.40, .92, .26], .24, .14, .20],
  up: [[.10, .13, -.10, -.75], [.10, .15, -.15, -.80], [.31, 1.26, .38], [.31, 1.22, .36], 0, 0, .02],
  top: [[.11, .40, -.14, -.40], [.12, .33, -.04, -.30], [.42, 1.20, .28], [.43, 1.16, .26], 0, .06, .08],
  down: [[.13, .12, .10, .12], [.14, .13, .03, .10], [.45, 1.10, .22], [.44, 1.07, .24], 0, .05, .06],
  upL: [[.09, .44, .28, .05], [.10, .17, -.46, -.85], -1, 1, 0, .08, .10],
  topL: [[.09, .42, .42, .10], [.10, .36, -.48, -.75], -.9, .95, 0, .10, .10],
  downL: [[.10, .14, .34, .22], [.10, .34, -.26, -.45], -.45, .6, 0, .08, .10],
  diveA: [[.24, .34, -.40, -.7], [.24, .30, -.42, -.7], [.62, 1.62, .16], [.62, 1.60, .18], 0, -.16, -.16],
  diveB: [[.27, .28, -.42, -.7], [.21, .36, -.38, -.7], [.63, 1.56, .20], [.60, 1.66, .13], 0, -.16, -.14],
  dart: [[.09, .12, -.05, -1.0], [.09, .11, -.07, -1.0], [.36, .84, .05], [.36, .84, .05], 0, .02, 0],
  flailL: [[.17, .50, .34, -.1], [.18, .26, -.34, -.7], [.40, 1.86, .30], [.70, 1.22, .20], 0, .04, -.06],
  flailR: [[.18, .26, -.34, -.7], [.17, .50, .34, -.1], [.70, 1.22, .20], [.40, 1.86, .30], 0, .04, -.06],
  flailX: [[.32, .24, .04, -.4], [.32, .24, .04, -.4], [.66, 1.62, .24], [.66, 1.62, .24], 0, -.10, -.16],
  hangA: [[.10, .14, .10, -.35], [.12, .17, .04, -.40], [.27, 1.84, .16], [.27, 1.84, .16], 0, 0, -.03],
  hangB: [[.12, .17, .03, -.40], [.10, .14, .12, -.35], [.27, 1.84, .16], [.27, 1.84, .16], 0, 0, .02],
};
for (const n of ['up', 'top', 'down']) { const [a, b, c, d, ...r] = POSES[n + 'L']; POSES[n + 'R'] = [b, a, d, c, ...r]; }
const lean_ = (t) => t * t * (3 - 2 * t);
/** Ease p's body towards a mixture of poses: want = { name: weight }, the rest is whatever he would be doing anyway. */
export function strike(p, want, rate, dt) { // eased twice, so a limb gathers speed and slows down again instead of being thrown
  if (!p.air) { p.air = {}; p.air0 = {}; } const A = p.air, B = p.air0, k = rate * 1.7; for (const n in want) { A[n] ??= 0; B[n] ??= 0; } for (const n in A) { B[n] = damp(B[n], want[n] || 0, k, dt); A[n] = damp(A[n], B[n], k, dt); if (A[n] < .004 && !want[n] && B[n] < .004) { delete A[n]; delete B[n]; } }
}
/** Forget a jump that was cut short. */
export function unvault(p, J) { p.air = null; J.wind = 0; J.u = null; J.land = 9; }
/** The body through a jump. J: { u: 1 leaving the ground .. 0 at the top .. -1 touching down, or null on the ground; run: 0..1; lead: 'L' or 'R', the leg in front; wind: seconds of crouch left; land: seconds since touching down; hard: 0..1 }. */
export function vault(p, J, dt) {
  const W = {}; if (J.u !== null) { const u = Math.max(-1, Math.min(1, J.u)), k = lean_(Math.abs(u)), a = u > 0 ? 'up' : 'down'; W[a] = k * (1 - J.run); W.top = (1 - k) * (1 - J.run); W[a + J.lead] = k * J.run; W['top' + J.lead] = (1 - k) * J.run; }
  else if (J.wind > 0) W.wind = .85; else if (J.land < .30) { W.land = J.hard * (J.land < .10 ? 1 : 1 - lean_((J.land - .10) / .20)); J.land += dt; }
  if (p.air || J.u !== null || J.wind > 0 || J.land < .30) { strike(p, W, J.u !== null ? 10 : J.wind > 0 ? 17 : 9, dt); let any = false; for (const n in p.air) any = true; if (!any) p.air = null; }
}

// ---------------------------------------------------------------- falling bodies
// fifteen points held together by rods: pelvis, chest, head, then shoulder-elbow-wrist and hip-knee-ankle on each side
const AT = [1, 4, 6, 9, 10, 11, 17, 18, 19, 24, 25, 26, 28, 29, 30], RAD = [.12, .13, .10, .09, .05, .045, .09, .05, .045, .10, .06, .055, .10, .06, .055], HEAVY = [3, 3, 1.6, 1.6, .8, .5, 1.6, .8, .5, 2, 1.2, .7, 2, 1.2, .7];
const N = 32, H = 1 / 90;
export class Doll {
  /** Take over from the pose left in WP and WQ. Everything stays in the person's own space as it was at this moment. */
  constructor(rig, p, WP, WQ, city) {
    this.rig = rig; this.city = city; this.x = p.x; this.y = p.y; this.z = p.z; this.h = p.h; this.s = p.scale; this.c = Math.cos(p.h); this.sn = Math.sin(p.h); this.p0 = Float32Array.from(WP); this.q0 = Float32Array.from(WQ); this.t = 0; this.acc = 0; this.still = 0; this.on = true;
    const P = this.P = new Float32Array(45), O = this.O = new Float32Array(45), at = (b) => [WP[b * 3], WP[b * 3 + 1], WP[b * 3 + 2]]; AT.forEach((b, i) => P.set(at(b), i * 3)); mul(Q, 0, WQ[24], WQ[25], WQ[26], WQ[27], -rig.bq[24], -rig.bq[25], -rig.bq[26], rig.bq[27]); turn(Q, 0, 0, .11, .02); P[6] += V[0]; P[7] += V[1]; P[8] += V[2]; O.set(P); this.start = Float32Array.from(P);
    const B = rig.bp, len = (a, b) => Math.hypot(B[AT[a] * 3] - B[AT[b] * 3], B[AT[a] * 3 + 1] - B[AT[b] * 3 + 1], B[AT[a] * 3 + 2] - B[AT[b] * 3 + 2]), C = this.C = [], eq = (a, b, k = 1) => { const l = len(a, b); C.push([a, b, l * (k < 1 ? k : 1), l * (k < 1 ? 2 - k : 1)]); }, lim = (a, b, lo, hi) => C.push([a, b, lo, hi]);
    eq(0, 9); eq(0, 12); eq(9, 12); eq(1, 3); eq(1, 6); eq(3, 6); lim(0, 1, len(0, 1) * .90, len(0, 1) * 1.01); for (const [a, b] of [[3, 9], [6, 12], [3, 12], [6, 9]]) lim(a, b, len(a, b) * .80, len(a, b) * 1.05);
    const nk = Math.hypot(P[6] - P[3], P[7] - P[4], P[8] - P[5]); lim(1, 2, nk * .97, nk * 1.0); lim(2, 3, .20, .34); lim(2, 6, .20, .34); lim(2, 0, .52, 1);
    for (const [a, b, c, k] of [[3, 4, 5, .34], [6, 7, 8, .34], [9, 10, 11, .46], [12, 13, 14, .46]]) { eq(a, b); eq(b, c); lim(a, c, (len(a, b) + len(b, c)) * k, (len(a, b) + len(b, c)) * .992); }
    lim(10, 13, .11, 9); lim(11, 14, .10, 9); lim(5, 0, .17, 9); lim(8, 0, .17, 9); lim(4, 1, .19, 9); lim(7, 1, .19, 9); lim(10, 1, .36, 9); lim(13, 1, .36, 9); lim(5, 8, .08, 9); lim(4, 0, .15, 9); lim(7, 0, .15, 9);
    this.fp = basis(new Float32Array(4), P[27] - P[36], P[28] - P[37], P[29] - P[38], P[3] - P[0], P[4] - P[1], P[5] - P[2]); this.fc = basis(new Float32Array(4), P[9] - P[18], P[10] - P[19], P[11] - P[20], P[3] - P[0], P[4] - P[1], P[5] - P[2]); this.g = new Float32Array(15); this._ground();
  }
  world(i) { const x = this.P[i * 3], z = this.P[i * 3 + 2]; return [this.x + this.s * (this.c * x + this.sn * z), this.y + this.s * this.P[i * 3 + 1], this.z + this.s * (this.c * z - this.sn * x)]; }
  /** Set the body moving: a push of v m/s along world (dx, dz), hardest at height y0 (model metres), plus some lift. */
  push(dx, dz, v, up, y0, vx0 = 0, vz0 = 0) {
    const l = Math.hypot(dx, dz) || 1, X = (this.c * dx - this.sn * dz) / l * v, Z = (this.sn * dx + this.c * dz) / l * v, bx = this.c * vx0 - this.sn * vz0, bz = this.sn * vx0 + this.c * vz0; for (let i = 0; i < 15; i++) { const o = i * 3, k = .42 + .95 * Math.exp(-(((this.P[o + 1] - y0) / .42) ** 2)), j = 1 + (Math.random() - .5) * .25; this.O[o] -= (X * k * j + bx) * H; this.O[o + 1] -= up * (.6 + .4 * k) * H; this.O[o + 2] -= (Z * k * j + bz) * H; } this.still = 0; this.asleep = false;
  }
  _ground() { const g = this.g; for (let i = 0; i < 15; i++) { const [x, , z] = this.world(i); g[i] = this.sea ? -.75 : ((this.roof ? this.city.deck(x, z, this.y + .8) : this.city.ground(x, z, this.y)) - this.y) / this.s; } }
  step(dt) {
    this.t += dt; if (this.asleep) return; this._ground(); const P = this.P, O = this.O, g = this.g; this.acc = Math.min(this.acc + dt, .07);
    for (const i of [0, 1, 2, 10, 13]) { const [x, y, z] = this.world(i), q = { x, z }; if (this.city.push(q, RAD[i] * this.s + .02, y)) { const dx = q.x - x, dz = q.z - z, o = i * 3; P[o] += (this.c * dx - this.sn * dz) / this.s; P[o + 2] += (this.sn * dx + this.c * dz) / this.s; O[o] += (P[o] - O[o]) * .6; O[o + 2] += (P[o + 2] - O[o + 2]) * .6; } }
    if (this.t < 5) { if (this.near) for (const c of this.near) this.hood(c); else if (this.car) this.hood(this.car); } let speed = 0; while (this.acc >= H) {
      this.acc -= H; const slow = P[1] > g[0] + 1.6 ? .9992 : this.t < 1.1 ? .997 : .982; for (let i = 0; i < 45; i++) { const v = (P[i] - O[i]) * slow; O[i] = P[i]; P[i] += v; } for (let i = 1; i < 45; i += 3) P[i] -= 9.8 * H * H; let e0 = 0; for (let i = 0; i < 45; i++) e0 += HEAVY[(i / 3) | 0] * (P[i] - O[i]) ** 2;
      for (let n = 0; n < 7; n++) { for (const [a, b, lo, hi] of this.C) { const i = a * 3, j = b * 3, dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], d = Math.hypot(dx, dy, dz) || 1e-4, t = d < lo ? lo : d > hi ? hi : d; if (t === d) continue; const m = (d - t) / d, wa = HEAVY[b] / (HEAVY[a] + HEAVY[b]), wb = 1 - wa; P[i] += dx * m * wa; P[i + 1] += dy * m * wa; P[i + 2] += dz * m * wa; P[j] -= dx * m * wb; P[j + 1] -= dy * m * wb; P[j + 2] -= dz * m * wb; } if (n % 3 === 2) this._joints(); this._floor(false); }
      this._floor(true); { let e1 = 0; for (let i = 0; i < 45; i++) e1 += HEAVY[(i / 3) | 0] * (P[i] - O[i]) ** 2; if (e1 > e0) { const f = Math.sqrt(e0 / e1); for (let i = 0; i < 45; i++) O[i] = P[i] - (P[i] - O[i]) * f; } } speed = 0;   // joints may stop a body, never speed it up
      for (let i = 0; i < 45; i++) speed += (P[i] - O[i]) ** 2;
    }
    if (speed) { const v = Math.sqrt(speed / 15) / H; this.v = v; this.still = v < .30 ? this.still + dt : 0; if (this.still > .40 || this.t > 5) this.asleep = true; }
  }
  _floor(rub) { const P = this.P, O = this.O, g = this.g; for (let i = 0; i < 15; i++) { const o = i * 3, y = g[i] + RAD[i]; if (P[o + 1] < y) { P[o + 1] = y; if (rub) { O[o] += (P[o] - O[o]) * .17; O[o + 2] += (P[o + 2] - O[o + 2]) * .17; if (O[o + 1] > P[o + 1] + .0) O[o + 1] = P[o + 1] - (O[o + 1] - P[o + 1]) * .12; } } } }
  /** Knees and elbows only fold one way, and hips do not bend far backwards. */
  _joints() {
    const P = this.P, up = [P[3] - P[0], P[4] - P[1], P[5] - P[2]]; const side = (a, b) => { const sx = P[a * 3] - P[b * 3], sy = P[a * 3 + 1] - P[b * 3 + 1], sz = P[a * 3 + 2] - P[b * 3 + 2], x = sy * up[2] - sz * up[1], y = sz * up[0] - sx * up[2], z = sx * up[1] - sy * up[0], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
    const f = side(9, 12), g = side(3, 6), fold = (a, b, c, n, s) => { const A = a * 3, B = b * 3, C = c * 3, d = ((P[B] - (P[A] + P[C]) / 2) * n[0] + (P[B + 1] - (P[A + 1] + P[C + 1]) / 2) * n[1] + (P[B + 2] - (P[A + 2] + P[C + 2]) / 2) * n[2]) * s; if (d < .012) { const m = (.012 - d) * s * .5; for (let k = 0; k < 3; k++) { P[B + k] += n[k] * m; P[A + k] -= n[k] * m * .5; P[C + k] -= n[k] * m * .5; } } };
    for (const [a, b, c] of [[9, 10, 11], [12, 13, 14]]) { const A = a * 3, B = b * 3, d = (P[B] - P[A]) * f[0] + (P[B + 1] - P[A + 1]) * f[1] + (P[B + 2] - P[A + 2]) * f[2]; if (d < -.17) for (let k = 0; k < 3; k++) P[B + k] += f[k] * (-.17 - d) * .5; fold(a, b, c, f, 1); } fold(3, 4, 5, g, -1); fold(6, 7, 8, g, -1);
  }
  /** Turn the fifteen points back into a full skeleton. */
  fill(WP, WQ) {
    const P = this.P, S = this.start, p0 = this.p0, q0 = this.q0, off = this.rig.off, par = this.rig.par, up = [P[3] - P[0], P[4] - P[1], P[5] - P[2]], qp = this.qp || (this.qp = new Float32Array(4)), qc = this.qc || (this.qc = new Float32Array(4));
    basis(Q, P[27] - P[36], P[28] - P[37], P[29] - P[38], ...up); mul(qp, 0, ...Q, -this.fp[0], -this.fp[1], -this.fp[2], this.fp[3]); basis(Q, P[9] - P[18], P[10] - P[19], P[11] - P[20], ...up); mul(qc, 0, ...Q, -this.fc[0], -this.fc[1], -this.fc[2], this.fc[3]);
    const g = qp[0] * qc[0] + qp[1] * qc[1] + qp[2] * qc[2] + qp[3] * qc[3] < 0 ? -1 : 1, set = (b, w) => { let l = 0; for (let k = 0; k < 4; k++) { Q1[k] = qp[k] * (1 - w) + qc[k] * w * g; l += Q1[k] ** 2; } l = Math.sqrt(l) || 1; const o = b * 4; mul(WQ, o, Q1[0] / l, Q1[1] / l, Q1[2] / l, Q1[3] / l, q0[o], q0[o + 1], q0[o + 2], q0[o + 3]); }, fk = (b) => { const a = par[b]; turn(WQ, a * 4, off[b * 3], off[b * 3 + 1], off[b * 3 + 2]); for (let k = 0; k < 3; k++) WP[b * 3 + k] = WP[a * 3 + k] + V[k]; };
    set(0, 0); set(1, 0); turn(WQ, 0, off[3], off[4], off[5]); for (let k = 0; k < 3; k++) { WP[3 + k] = P[k]; WP[k] = P[k] - V[k]; } for (const [b, w] of [[2, .33], [3, .66], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [16, 1]]) { set(b, w); fk(b); }
    { // the head hangs from the neck
      turn(qc, 0, S[6] - p0[18], S[7] - p0[19], S[8] - p0[20]); const a = V[0], b = V[1], c = V[2]; aim(WQ, 24, a, b, c, P[6] - WP[18], P[7] - WP[19], P[8] - WP[20]); this._carry(6, 7, WQ); fk(7); }
    for (const [i, B, q] of [[3, 9, qc], [6, 17, qc], [9, 24, qp], [12, 28, qp]]) {
      const E = B + 1, W = B + 2, last = i < 9 ? B + 6 : B + 3, a = i * 3; for (let k = 0; k < 3; k++) { WP[B * 3 + k] = P[a + k]; WP[E * 3 + k] = P[a + 3 + k]; WP[W * 3 + k] = P[a + 6 + k]; }
      mul(WQ, B * 4, q[0], q[1], q[2], q[3], q0[B * 4], q0[B * 4 + 1], q0[B * 4 + 2], q0[B * 4 + 3]); turn(q, 0, S[a + 3] - S[a], S[a + 4] - S[a + 1], S[a + 5] - S[a + 2]); aim(WQ, B * 4, V[0], V[1], V[2], P[a + 3] - P[a], P[a + 4] - P[a + 1], P[a + 5] - P[a + 2]);
      this._carry(B, E, WQ); turn(Q2, 0, S[a + 6] - S[a + 3], S[a + 7] - S[a + 4], S[a + 8] - S[a + 5]); aim(WQ, E * 4, V[0], V[1], V[2], P[a + 6] - P[a + 3], P[a + 7] - P[a + 4], P[a + 8] - P[a + 5]); for (let b = W; b <= last; b++) { this._carry(E, b, WQ); if (b > W) fk(b); }
    }
  }
  /** Bone b keeps the angle it had to bone a when the fall began. The turn a has made since then is left in Q2. */
  _carry(a, b, WQ) { const A = a * 4, B = b * 4, q = this.q0; mul(Q2, 0, WQ[A], WQ[A + 1], WQ[A + 2], WQ[A + 3], -q[A], -q[A + 1], -q[A + 2], q[A + 3]); mul(WQ, B, Q2[0], Q2[1], Q2[2], Q2[3], q[B], q[B + 1], q[B + 2], q[B + 3]); }
  /** Lying as they are now, as joint angles for a person standing at (x, z) facing h: the start of getting up. */
  freeze(WP, WQ, x, y, z, h) {
    this.fill(WP, WQ); const a = (this.h - h) / 2, S = Math.sin(a), C = Math.cos(a), L = new Float32Array(N * 4), W = new Float32Array(N * 4), par = this.rig.par; for (let i = 0; i < N; i++) mul(W, i * 4, 0, S, 0, C, WQ[i * 4], WQ[i * 4 + 1], WQ[i * 4 + 2], WQ[i * 4 + 3]);
    for (let i = 0; i < N; i++) { const q = par[i], o = i * 4; if (q < 0) L.set(W.subarray(0, 4), 0); else mul(L, o, -W[q * 4], -W[q * 4 + 1], -W[q * 4 + 2], W[q * 4 + 3], W[o], W[o + 1], W[o + 2], W[o + 3]); }
    const wx = this.x + this.s * (this.c * WP[0] + this.sn * WP[2]) - x, wz = this.z + this.s * (this.c * WP[2] - this.sn * WP[0]) - z, c = Math.cos(h), s = Math.sin(h); return { L, R: [(c * wx - s * wz) / this.s, WP[1] + (this.y - y) / this.s, (s * wx + c * wz) / this.s], w: 1 };
  }
  /** Which way to face when getting up, and whether the body lies on its back. */
  facing() { const P = this.P, a = this.world(0), b = this.world(2), sx = P[9] - P[18], sy = P[10] - P[19], sz = P[11] - P[20], ux = P[3] - P[0], uz = P[5] - P[2], fy = sz * ux - sx * uz, back = fy > 0, dx = b[0] - a[0], dz = b[2] - a[2]; return { back, h: back ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz) }; }
}
/** Heights of a car's outline along its length, so a body rolls over the bonnet instead of through it. */
const NOSE = { sedan: .92, taxi: .95, hatch: .96, coupe: .84, police: .96, suv: 1.08 };
Doll.prototype.hood = function (c) {
  const P = this.P, O = this.O, H0 = c.H || c.V.H, low = NOSE[c.type] ?? H0, cvx = c.vx || 0, cvz = c.vz || 0, s = Math.sin(c.h), k = Math.cos(c.h), [px, , pz] = this.world(0), over = (px - c.x) * k - (pz - c.z) * s, G = this.off || (this.off = over < 0 ? -1 : 1), w = .00080 * Math.min(1, Math.max(0, (this.t - .8) / .5)) * G, wx = (this.c * k + this.sn * s) * w, wz = (this.sn * k - this.c * s) * w;   // nobody stays lying on a roof: they slide off to the nearer side
  for (let i = 0; i < 15; i++) {
    const [x, y, z] = this.world(i), r = RAD[i] * .8, dx = x - c.x, dz = z - c.z, a = dx * s + dz * k - (c.off || 0), l = dx * k - dz * s; if (a > c.hl + r || a < -c.hl - r || Math.abs(l) > c.hw + r) continue; const u = a / c.hl, top = low === H0 ? H0 : u > .42 ? low - (u - .42) * .25 : u > .05 ? H0 + (low - H0) * (u - .05) / .37 : u > -.62 ? H0 : low + .12, up = c.y + top + r - y; if (up <= 0) continue;
    const F = c.hl + r - a, B = c.hl + r + a, end = Math.min(F, B), fb = F < B ? F : -B, side = c.hw + r - Math.abs(l); let mx = 0, my = 0, mz = 0; if (up < end && up < side && up < .5) my = up; else if (end < side) { mx = s * fb; mz = k * fb; } else { const g = Math.sign(l) || 1; mx = k * g * side; mz = -s * g * side; }
    const o = i * 3, fx = (this.c * mx - this.sn * mz) / this.s, fz = (this.sn * mx + this.c * mz) / this.s, vx = (this.c * cvx - this.sn * cvz) / this.s / 90, vz = (this.sn * cvx + this.c * cvz) / this.s / 90; P[o] += fx; P[o + 1] += my / this.s; P[o + 2] += fz; O[o] += fx; O[o + 1] += my / this.s * .8; O[o + 2] += fz; const g = my ? .12 : .75; O[o] += (P[o] - vx - O[o]) * g; O[o + 2] += (P[o + 2] - vz - O[o + 2]) * g; if (my) { O[o] -= wx; O[o + 2] -= wz; }
  }
};
