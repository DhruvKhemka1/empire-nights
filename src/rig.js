// Skeletal animation for everybody in the city. Every visible person is posed here each frame (clips blended, heads turned,
// arms reaching) and the bones go to the GPU as one small texture, so a hundred people cost a fraction of a millisecond.
import * as THREE from 'three';
import { unpack, clamp } from './core.js';
import { Doll, plant, aim, POSES } from './motion.js';

export const BONE = { ROOT: 0, PELVIS: 1, SPINE: 2, SPINE1: 3, SPINE2: 4, NECK: 5, HEAD: 6, JAW: 7, LCL: 8, LUA: 9, LFA: 10, LH: 11, RCL: 16, RUA: 17, RFA: 18, RH: 19, LT: 24, LC: 25, LF: 26, RT: 28, RC: 29, RF: 30 };
const N = 32, L0 = new Float32Array(N * 4), L1 = new Float32Array(N * 4), R0 = new Float32Array(3), R1 = new Float32Array(3), WQ = new Float32Array(N * 4), WP = new Float32Array(N * 3), H = new Float32Array(4), TMP = new Float32Array(4), HM = new THREE.Matrix4(), HQ = new THREE.Quaternion();
const FADE = .35;

const mul = (o, i, ax, ay, az, aw, bx, by, bz, bw) => { o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz; };
/** How far fingers close (radians at each joint): 2 both hands on a pistol, 3 a steering wheel, 4 a pistol in one hand. */
const CLOSE = { 2: [[14, .80], [15, 1.15], [22, .95], [23, 1.38]], 3: [[14, .45], [15, 1.2], [22, .45], [23, 1.2]], 4: [[22, .95], [23, 1.38]], 5: [[14, 1.30], [15, 1.62], [22, 1.30], [23, 1.62]], 6: [[14, .5], [15, .7], [22, 1.02], [23, 1.35]], 7: [[22, .62], [23, .92]] };

export class Rig {
  constructor(a) { this.par = a.meta.parents; this.off = a.off; this.bq = a.bq; this.bp = a.bp; this.Q = a.Q; this.R = a.R; this.clips = {}; for (const c of a.meta.clips) { c.dur = c.n / c.fps; c.loop = c.speed > 0; this.clips[c.name] = c; } this.hip = a.bp[4]; }
  _at(c, t, L, R, w) {
    const f = clamp(t, 0, c.dur) * c.fps, i = Math.min(f | 0, c.n - 1), j = c.loop ? (i + 1) % c.n : Math.min(i + 1, c.n - 1), k = f - i, Q = this.Q, s = 1 / 32767; let a = (c.at + i) * N * 4, b = (c.at + j) * N * 4;
    if (w >= 1) for (let q = 0; q < N * 4; q++) L[q] = (Q[a + q] * (1 - k) + Q[b + q] * k) * s; else for (let q = 0; q < N * 4; q += 4) { const x = (Q[a + q] * (1 - k) + Q[b + q] * k) * s, y = (Q[a + q + 1] * (1 - k) + Q[b + q + 1] * k) * s, z = (Q[a + q + 2] * (1 - k) + Q[b + q + 2] * k) * s, v = (Q[a + q + 3] * (1 - k) + Q[b + q + 3] * k) * s, g = x * L[q] + y * L[q + 1] + z * L[q + 2] + v * L[q + 3] < 0 ? -w : w; L[q] = L[q] * (1 - w) + x * g; L[q + 1] = L[q + 1] * (1 - w) + y * g; L[q + 2] = L[q + 2] * (1 - w) + z * g; L[q + 3] = L[q + 3] * (1 - w) + v * g; }
    a = (c.at + i) * 3; b = (c.at + j) * 3; for (let q = 0; q < 3; q++) { const v = this.R[a + q] * (1 - k) + this.R[b + q] * k; R[q] = w >= 1 ? v : R[q] * (1 - w) + v * w; }
  }
  /** One clip at a time; long idles and gestures loop without a visible seam. */
  sample(c, t, L, R) { if (c.loop) { this._at(c, ((t % c.dur) + c.dur) % c.dur, L, R, 1); return; } const T = c.dur - FADE; t = ((t % T) + T) % T; this._at(c, t, L, R, 1); if (t < FADE) this._at(c, T + t, L, R, 1 - t / FADE); }

  /** Pose person p and write 32 bone matrices (three rows each) at `row` of the texture array. Also leaves hand and head positions on p. */
  pose(p, out, row) {
    if (p.doll) p.doll.fill(WP, WQ); else { this.skeleton(p); if (p.plantT > 0) plant(this, p, WP, WQ, this.city, p.plantT); }
    const bq = this.bq, bp = this.bp; let k = row * N * 12; for (let i = 0; i < N; i++, k += 12) {
      if (p.headless && (i === 6 || i === 7)) { out.fill(0, k, k + 12); out[k + 3] = WP[15]; out[k + 7] = WP[16]; out[k + 11] = WP[17]; continue; }   // seen through his own eyes
      const o = i * 4, v = i * 3; mul(TMP, 0, WQ[o], WQ[o + 1], WQ[o + 2], WQ[o + 3], -bq[o], -bq[o + 1], -bq[o + 2], bq[o + 3]); const x = TMP[0], y = TMP[1], z = TMP[2], w = TMP[3], a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - w * z), c = 2 * (x * z + w * y), d = 2 * (x * y + w * z), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - w * x), g = 2 * (x * z - w * y), h = 2 * (y * z + w * x), m = 1 - 2 * (x * x + y * y), X = bp[v], Y = bp[v + 1], Z = bp[v + 2];
      out[k] = a; out[k + 1] = b; out[k + 2] = c; out[k + 3] = WP[v] - a * X - b * Y - c * Z; out[k + 4] = d; out[k + 5] = e; out[k + 6] = f; out[k + 7] = WP[v + 1] - d * X - e * Y - f * Z; out[k + 8] = g; out[k + 9] = h; out[k + 10] = m; out[k + 11] = WP[v + 2] - g * X - h * Y - m * Z;
    }
    const S = p.joints || (p.joints = new Float32Array(16)); S.set(WP.subarray(57, 60), 0); S.set(WP.subarray(33, 36), 3); S.set(WP.subarray(18, 21), 6); S.set(WQ.subarray(76, 80), 9); if (p.pack) { const b = p.spine || (p.spine = new Float32Array(7)); mul(TMP, 0, WQ[16], WQ[17], WQ[18], WQ[19], -bq[16], -bq[17], -bq[18], bq[19]); b.set(WP.subarray(12, 15), 0); b.set(TMP, 3); } const K = p.ankles || (p.ankles = [0, 0, 0, 0]); K[0] = WP[79]; K[1] = WP[80]; K[2] = WP[91]; K[3] = WP[92];
  }
  /** Every joint of p in place, from the clips and whatever is layered on top. */
  skeleton(p) {
    this.sample(p.a, p.at, L0, R0); if (p.fade < 1 && p.b) { this.sample(p.b, p.bt, L1, R1); this._mix(p.fade * p.fade * (3 - 2 * p.fade), 0, N); for (let q = 0; q < 3; q++) R0[q] = R1[q] * (1 - this.k) + R0[q] * this.k; }
    if (p.over && p.ow > .01) { this.sample(p.over, p.ot, L1, R1); this._over(p.ow, p.overFrom || 3, 24); }
    if (p.air) this._air(p.air); if (p.limp > 0) this._limp(p); if (CLOSE[p.grip]) for (const [b, z] of CLOSE[p.grip]) { const o = b * 4, a = this.par[b] * 4, q = this.bq, h = z / 2; mul(L0, o, -q[a], -q[a + 1], -q[a + 2], q[a + 3], q[o], q[o + 1], q[o + 2], q[o + 3]); mul(L0, o, L0[o], L0[o + 1], L0[o + 2], L0[o + 3], 0, 0, Math.sin(h), Math.cos(h)); } else if (p.grip) for (const [b, z] of [[22, .75], [23, 1.0]]) { const o = b * 4, h = z / 2; mul(L0, o, L0[o], L0[o + 1], L0[o + 2], L0[o + 3], 0, 0, Math.sin(h), Math.cos(h)); }
    if (p.froz && p.froz.w > .001) { const F = p.froz; L1.set(F.L); this._mix(1 - F.w, 0, N); for (let q = 0; q < 3; q++) R0[q] = R0[q] * (1 - F.w) + F.R[q] * F.w; }
    const par = this.par, off = this.off;
    for (let i = 0; i < N; i++) {
      const o = i * 4, v = i * 3; let l = 1 / (Math.hypot(L0[o], L0[o + 1], L0[o + 2], L0[o + 3]) || 1); const lx = L0[o] * l, ly = L0[o + 1] * l, lz = L0[o + 2] * l, lw = L0[o + 3] * l, a = par[i];
      if (a < 0) { WP[0] = R0[0]; WP[1] = R0[1] - (p.dip || 0); WP[2] = R0[2]; WQ[0] = lx; WQ[1] = ly; WQ[2] = lz; WQ[3] = lw; }
      else { const q = a * 4, x = WQ[q], y = WQ[q + 1], z = WQ[q + 2], w = WQ[q + 3], ox = off[v], oy = off[v + 1], oz = off[v + 2], tx = 2 * (y * oz - z * oy), ty = 2 * (z * ox - x * oz), tz = 2 * (x * oy - y * ox); WP[v] = WP[a * 3] + ox + w * tx + y * tz - z * ty; WP[v + 1] = WP[a * 3 + 1] + oy + w * ty + z * tx - x * tz; WP[v + 2] = WP[a * 3 + 2] + oz + w * tz + x * ty - y * tx; mul(WQ, o, x, y, z, w, lx, ly, lz, lw); }
      if (i === 1 && p.hips) { const h = p.hips; for (let q = 0; q < 3; q++) { const d = (h[q] - WP[3 + q]) * h[3]; WP[q] += d; WP[3 + q] += d; } } if (p.tuck && i > 2 && i < 7) { const T = p.tuck; if (i < 5) this._turn(o, 0, T[0] * .5, T[1] * .5); else this._turn(o, 0, -T[0] * T[2], -T[1] * .4); }
      if (i === 0 && (p.lnP || p.lnR || p.hipY || p.lunge)) { this._turn(0, p.hipY || 0, p.lnP || 0, p.lnR || 0); const x = WP[0], y = WP[1], z = WP[2], a = H[0], b = H[1], c = H[2], w = H[3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); WP[0] = x + w * tx + b * tz - c * ty; WP[1] = y + w * ty + c * tx - a * tz; WP[2] = z + w * tz + a * ty - b * tx + (p.lunge || 0); } else if (i === 2 && (p.leanX || p.leanZ)) this._turn(o, 0, p.leanX || 0, p.leanZ || 0); else if (i === 3 && (p.twist || p.lead)) this._turn(o, (p.twist || 0) * .5 + (p.lead || 0) * .35, 0, 0); else if (i === 4 && (p.twist || p.bend)) this._turn(o, (p.twist || 0) * .5, p.bend || 0, 0); else if (i === 5 && p.hx !== undefined) this._turn(o, p.hx * .35 - (p.hipY ? (p.hipY + p.twist) * .4 : 0), p.hy * .35, 0); else if (i === 6 && p.hx !== undefined) this._turn(o, p.hx * .65 - (p.hipY ? (p.hipY + p.twist) * .5 : 0) + (p.look ? 0 : (p.lead || 0) * .8), p.hy * .65 - (p.leanX || 0) * .5, (p.tilt || 0) - (p.lnR || 0) * .6 - (p.leanZ || 0) * .5);
    }
    if (p.toeL) this._leg(24, p.toeL, 1); if (p.toeR) this._leg(28, p.toeR, -1); if (p.reachR) this._arm(17, p.reachR, 1, p.holdR); if (p.reachL) this._arm(9, p.reachL, -1, p.holdL);
  }
  /** One of the still poses in motion.js as joint angles and a hip position, made the first time it is asked for. */
  still(n) {
    const S = this.stills || (this.stills = {}); if (S[n]) return S[n]; const keep = L0.slice(), kr = R0.slice(), [a, b, c, d, drop, bend, lean] = POSES[n];
    const A0 = this.arm0 || (this.arm0 = [this._bent(9), this._bent(17)]);
    this.skeleton({ a: this.clips.idle_neutral_01, at: 0, fade: 1, seed: .5, dip: drop, bend, leanX: lean, toeL: [a[0], a[1], a[2], 1, a[3]], toeR: [-b[0], b[1], b[2], 1, b[3]], reachL: c.length && [c[0], c[1], c[2], 1], reachR: d.length && [-d[0], d[1], d[2], 1] });
    if (n.startsWith('hang')) { this._elbow(9, A0[0]); this._elbow(17, A0[1]); }
    const Q = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const o = i * 4, q = this.par[i] * 4; if (this.par[i] < 0) Q.set(WQ.subarray(0, 4), 0); else mul(Q, o, -WQ[q], -WQ[q + 1], -WQ[q + 2], WQ[q + 3], WQ[o], WQ[o + 1], WQ[o + 2], WQ[o + 3]); }
    const R = WP.slice(0, 3); if (!c.length) Q.set(this._swing(8, c), 32); if (!d.length) Q.set(this._swing(16, d), 64); L0.set(keep); R0.set(kr); return (S[n] = { Q, R });
  }
  /** The joints of one whole arm (8 bones from b) out of the running clip, at the moment the hand is k of the way between furthest back (-1) and furthest forward (1). */
  _swing(b, k) { const c = this.clips.run_fast_01, S = []; for (let t = 0; t < 48; t++) { this.skeleton({ a: c, at: c.dur * t / 48, fade: 1, seed: .5 }); S.push([WP[(b + 3) * 3 + 2] - WP[2], L0.slice(b * 4, b * 4 + 32)]); } const z = S.map((s) => s[0]), lo = Math.min(...z), hi = Math.max(...z), w = lo + (hi - lo) * (k + 1) / 2; return S.reduce((a, s) => (Math.abs(s[0] - w) < Math.abs(a[0] - w) ? s : a))[1]; }
  /** How arm b (upper arm; forearm and hand follow it) sits when it is bent in the running clip: the pattern for every still pose, so that between a still pose and a run the elbow only opens and closes like a hinge. */
  _bent(b) { const c = this.clips.run_neutral; let m = 2, o = null; for (let t = 0; t < 12; t++) { this.skeleton({ a: c, at: c.dur * t / 12, fade: 1, seed: .5 }); const [u, f] = this._limb(b), d = u.dot(f); if (d < m) { m = d; o = { u, f, q: [0, 1, 2].map((i) => new THREE.Quaternion().fromArray(WQ, (b + i) * 4)) }; } } return o; }
  _limb(b) { const v = (i) => new THREE.Vector3().fromArray(WP, i * 3), e = v(b + 1); return [e.clone().sub(v(b)).normalize(), v(b + 2).sub(e).normalize()]; }
  _elbow(b, A) {
    const [u, f] = this._limb(b), fr = (a, n) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, n, a.clone().cross(n))), n1 = u.clone().cross(f), n0 = A.u.clone().cross(A.f).normalize(); if (n1.length() < .03) return; n1.normalize();
    const U = fr(u, n1).multiply(fr(A.u, n0).invert()), F = fr(f, n1).multiply(fr(A.f, n0).invert()), kids = []; for (let i = b + 3; i < N; i++) { let k = i; while (k > b + 2) k = this.par[k]; if (k === b + 2) kids.push(i); }
    const old = new THREE.Quaternion().fromArray(WQ, (b + 2) * 4).invert(), h = F.clone().multiply(A.q[2]); for (const i of kids) h.clone().multiply(old).multiply(new THREE.Quaternion().fromArray(WQ, i * 4)).toArray(WQ, i * 4); U.multiply(A.q[0]).toArray(WQ, b * 4); F.multiply(A.q[1]).toArray(WQ, (b + 1) * 4); h.toArray(WQ, (b + 2) * 4);
  }
  /** Mix still poses into the current one: A = { name: weight }. Every joint is first put on the same side as the standing pose, never on whichever side happens to be nearer this frame: that choice changing in mid-blend is what makes a limb spin round. */
  _air(A) {
    let t = 0; for (const n in A) { this.still(n); t += A[n]; } if (t < .001) return; const f = t > 1 ? 1 / t : 1, r = Math.max(0, 1 - t), H = this.still('land').Q;
    const add = (Q, w) => { for (let q = 0; q < N * 4; q += 4) { const a = Q[q], b = Q[q + 1], c = Q[q + 2], d = Q[q + 3], k = (a * H[q] + b * H[q + 1] + c * H[q + 2] + d * H[q + 3] < 0 ? -w : w) / (Math.hypot(a, b, c, d) || 1); L0[q] += a * k; L0[q + 1] += b * k; L0[q + 2] += c * k; L0[q + 3] += d * k; } };
    L1.set(L0); L0.fill(0); add(L1, r); for (let e = 0; e < 3; e++) R0[e] *= r; for (const n in A) { const S = this.stills[n], w = A[n] * f; add(S.Q, w); for (let e = 0; e < 3; e++) R0[e] += S.R[e] * w; }
  }
  /** Let go: from here on p falls like a body, starting from this very pose. */
  drop(p) { this.skeleton(p); if (p.tip) { // already lying on the air when it lands: turn the whole pose about the hips first
      const S = Math.sin(p.tip / 2), C = Math.cos(p.tip / 2), s = Math.sin(p.tip), c = Math.cos(p.tip), h = this.hip; for (let i = 0; i < N; i++) { const y = WP[i * 3 + 1] - h, z = WP[i * 3 + 2]; WP[i * 3 + 1] = h + y * c - z * s; WP[i * 3 + 2] = y * s + z * c; mul(WQ, i * 4, S, 0, 0, C, WQ[i * 4], WQ[i * 4 + 1], WQ[i * 4 + 2], WQ[i * 4 + 3]); } p.tip = 0; }
    return new Doll(this, p, WP, WQ, this.city); }
  freeze(d, x, y, z, h) { return d.freeze(WP, WQ, x, y, z, h); }
  _mix(w, a, b) { this.k = w; for (let q = a * 4; q < b * 4; q += 4) { const g = L0[q] * L1[q] + L0[q + 1] * L1[q + 1] + L0[q + 2] * L1[q + 2] + L0[q + 3] * L1[q + 3] < 0 ? -1 : 1; for (let e = 0; e < 4; e++) L0[q + e] = L1[q + e] * (1 - w) * g + L0[q + e] * w; } }
  _over(w, a, b) { for (let q = a * 4; q < b * 4; q += 4) { const g = L0[q] * L1[q] + L0[q + 1] * L1[q + 1] + L0[q + 2] * L1[q + 2] + L0[q + 3] * L1[q + 3] < 0 ? -w : w; for (let e = 0; e < 4; e++) L0[q + e] = L0[q + e] * (1 - w) + L1[q + e] * g; } }
  _turn(o, yaw, pitch, roll) { const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2), cr = Math.cos(roll / 2), sr = Math.sin(roll / 2); mul(H, 0, 0, sy, 0, cy, sp, 0, 0, cp); if (roll) mul(H, 0, H[0], H[1], H[2], H[3], 0, 0, sr, cr); mul(WQ, o, H[0], H[1], H[2], H[3], WQ[o], WQ[o + 1], WQ[o + 2], WQ[o + 3]); }
  /** Two-bone reach: hand to target (model space), elbow swung down and out. t = [x, y, z, weight]. */
  _arm(u, t, side, g = null) {
    const f = u + 1, h = u + 2, S = u * 3, E = f * 3, W = h * 3, sx = WP[S], sy = WP[S + 1], sz = WP[S + 2], k = t[3] ?? 1; const tx = WP[W] + (t[0] - WP[W]) * k, ty = WP[W + 1] + (t[1] - WP[W + 1]) * k, tz = WP[W + 2] + (t[2] - WP[W + 2]) * k;
    const a = Math.hypot(this.off[E], this.off[E + 1], this.off[E + 2]), b = Math.hypot(this.off[W], this.off[W + 1], this.off[W + 2]); let dx = tx - sx, dy = ty - sy, dz = tz - sz, d = Math.hypot(dx, dy, dz) || 1e-3; const D = clamp(d, Math.abs(a - b) + .02, (a + b) * .995); dx /= d; dy /= d; dz /= d; const ca = (a * a + D * D - b * b) / (2 * a * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca)); let px = side * -.45, py = -1, pz = -.15; const pd = px * dx + py * dy + pz * dz; px -= pd * dx; py -= pd * dy; pz -= pd * dz; const pl = Math.hypot(px, py, pz) || 1;
    const ex = sx + (dx * ca + px / pl * sa) * a, ey = sy + (dy * ca + py / pl * sa) * a, ez = sz + (dz * ca + pz / pl * sa) * a, hx = sx + dx * D, hy = sy + dy * D, hz = sz + dz * D; const ox = WP[E] - sx, oy = WP[E + 1] - sy, oz = WP[E + 2] - sz, qx = WP[W] - WP[E], qy = WP[W + 1] - WP[E + 1], qz = WP[W + 2] - WP[E + 2]; aim(WQ, u * 4, ox, oy, oz, ex - sx, ey - sy, ez - sz); aim(WQ, f * 4, qx, qy, qz, hx - ex, hy - ey, hz - ez); WP[E] = ex; WP[E + 1] = ey; WP[E + 2] = ez; WP[W] = hx; WP[W + 1] = hy; WP[W + 2] = hz;
    for (let i = h; i < h + 5; i++) { const q = this.par[i] * 4, v = i * 3, o = i * 4, r = this.par[i] * 3, x = WQ[q], y = WQ[q + 1], z = WQ[q + 2], w = WQ[q + 3]; if (i > h) { const X = this.off[v], Y = this.off[v + 1], Z = this.off[v + 2], ax = 2 * (y * Z - z * Y), ay = 2 * (z * X - x * Z), az = 2 * (x * Y - y * X); WP[v] = WP[r] + X + w * ax + y * az - z * ay; WP[v + 1] = WP[r + 1] + Y + w * ay + z * ax - x * az; WP[v + 2] = WP[r + 2] + Z + w * az + x * ay - y * ax; } const l = 1 / (Math.hypot(L0[o], L0[o + 1], L0[o + 2], L0[o + 3]) || 1); mul(WQ, o, x, y, z, w, L0[o] * l, L0[o + 1] * l, L0[o + 2] * l, L0[o + 3] * l); if (g && i === h && g[6] > 0) this._hold(h, g); }
  }
  /** Turn a hand so its fingers point along g[0..2] and its palm faces g[3..5]; g[6] is how firmly. */
  _hold(h, g) {
    const bq = this.bq, [F, A] = this._palm(h), N = [A[1] * F[2] - A[2] * F[1], A[2] * F[0] - A[0] * F[2], A[0] * F[1] - A[1] * F[0]], T = [g[1] * g[5] - g[2] * g[4], g[2] * g[3] - g[0] * g[5], g[0] * g[4] - g[1] * g[3]], m = (r, c) => g[r] * F[c] + T[r] * A[c] + g[3 + r] * N[c];
    HM.set(m(0, 0), m(0, 1), m(0, 2), 0, m(1, 0), m(1, 1), m(1, 2), 0, m(2, 0), m(2, 1), m(2, 2), 0, 0, 0, 0, 1); HQ.setFromRotationMatrix(HM); const o = h * 4; mul(TMP, 0, HQ.x, HQ.y, HQ.z, HQ.w, bq[o], bq[o + 1], bq[o + 2], bq[o + 3]); const s = TMP[0] * WQ[o] + TMP[1] * WQ[o + 1] + TMP[2] * WQ[o + 2] + TMP[3] * WQ[o + 3] < 0 ? -g[6] : g[6]; let l = 0; for (let q = 0; q < 4; q++) { WQ[o + q] = WQ[o + q] * (1 - g[6]) + TMP[q] * s; l += WQ[o + q] ** 2; } l = 1 / Math.sqrt(l); for (let q = 0; q < 4; q++) WQ[o + q] *= l;
  }
  /** Which way a hand's fingers point and its palm faces in the bind pose. */
  _palm(h) { const bq = this.bq, bp = this.bp, P = this.palms || (this.palms = {}); if (!P[h]) { const k = (h + 3) * 4, x = bq[k], y = bq[k + 1], z = bq[k + 2], w = bq[k + 3], A = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)], F = [0, 1, 2].map((q) => bp[(h + 4) * 3 + q] - bp[(h + 3) * 3 + q]), e = F[0] * A[0] + F[1] * A[1] + F[2] * A[2]; F.forEach((v, q) => { F[q] = v - A[q] * e; }); const l = Math.hypot(...F); P[h] = [F.map((v) => v / l), A]; } return P[h]; }
  /** The right hand as it was last drawn: fingers, palm and thumb, in the person's own space. */
  hand(J, o) {
    const b = this.bq, B = 76, [F, A] = this._palm(19), q = TMP; mul(q, 0, J[9], J[10], J[11], J[12], -b[B], -b[B + 1], -b[B + 2], b[B + 3]); const [x, y, z, w] = q, r = (v, t) => { const X = 2 * (y * v[2] - z * v[1]), Y = 2 * (z * v[0] - x * v[2]), Z = 2 * (x * v[1] - y * v[0]); t[0] = v[0] + w * X + y * Z - z * Y; t[1] = v[1] + w * Y + z * X - x * Z; t[2] = v[2] + w * Z + x * Y - y * X; }; r(F, o[0]); r([A[1] * F[2] - A[2] * F[1], A[2] * F[0] - A[0] * F[2], A[0] * F[1] - A[1] * F[0]], o[1]); const f = o[0], a = o[1], t = o[2]; t[0] = f[1] * a[2] - f[2] * a[1]; t[1] = f[2] * a[0] - f[0] * a[2]; t[2] = f[0] * a[1] - f[1] * a[0]; return o;
  }
  /** Ankle to a target (model space), knee up and forward. t = [x, y, z, -, how far the toes point up]; with t[5..7] the knee points that way instead, and t[3] is how much of it to follow. */
  _leg(u, t, side) {
    if (t[5] !== undefined && t[3] < 1) { const W = (u + 2) * 3; t = t.map((v, i) => (i < 3 ? WP[W + i] + (v - WP[W + i]) * t[3] : i === 4 ? v * t[3] : v)); }
    const f = u + 1, h = u + 2, S = u * 3, K = f * 3, W = h * 3, off = this.off, sx = WP[S], sy = WP[S + 1], sz = WP[S + 2], a = Math.hypot(off[K], off[K + 1], off[K + 2]), b = Math.hypot(off[W], off[W + 1], off[W + 2]); let dx = t[0] - sx, dy = t[1] - sy, dz = t[2] - sz, d = Math.hypot(dx, dy, dz) || 1e-3; const D = clamp(d, Math.abs(a - b) + .03, (a + b) * .995); dx /= d; dy /= d; dz /= d;
    let px = t[5] ?? side * .16, py = t[6] ?? .75, pz = t[7] ?? 1; const q = px * dx + py * dy + pz * dz; px -= q * dx; py -= q * dy; pz -= q * dz; const pl = Math.hypot(px, py, pz) || 1, ca = (a * a + D * D - b * b) / (2 * a * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), kx = sx + (dx * ca + px / pl * sa) * a, ky = sy + (dy * ca + py / pl * sa) * a, kz = sz + (dz * ca + pz / pl * sa) * a, ex = sx + dx * D, ey = sy + dy * D, ez = sz + dz * D, ox = WP[K], oy = WP[K + 1], oz = WP[K + 2], vx = WP[W], vy = WP[W + 1], vz = WP[W + 2];
    aim(WQ, u * 4, ox - sx, oy - sy, oz - sz, kx - sx, ky - sy, kz - sz); aim(WQ, f * 4, vx - ox, vy - oy, vz - oz, ex - kx, ey - ky, ez - kz); WP[K] = kx; WP[K + 1] = ky; WP[K + 2] = kz; WP[W] = ex; WP[W + 1] = ey; WP[W + 2] = ez; if (t[4]) { this._turn(h * 4, 0, -t[4], 0); this._turn((h + 1) * 4, 0, -t[4], 0); }
    const o = (h + 1) * 3, g = h * 4, x = WQ[g], y = WQ[g + 1], z = WQ[g + 2], w = WQ[g + 3], X = off[o], Y = off[o + 1], Z = off[o + 2], ax = 2 * (y * Z - z * Y), ay = 2 * (z * X - x * Z), az = 2 * (x * Y - y * X); WP[o] = ex + X + w * ax + y * az - z * ay; WP[o + 1] = ey + Y + w * ay + z * ax - x * az; WP[o + 2] = ez + Z + w * az + x * ay - y * ax;
  }
  _limp(p) { // a slack body: arms and knees drift, differently for everyone
    const w = p.limp, s = p.seed * 6.28, B = [[9, 0, .5 + .4 * Math.sin(s), .5], [10, 0, 0, -.6 - .4 * Math.sin(s * 2)], [17, 0, -.7 + .4 * Math.sin(s * 3), -.4], [18, 0, 0, -.5 - .5 * Math.cos(s)], [24, 0, .10, .35 * Math.sin(s * 1.7)], [25, 0, 0, -.5 - .4 * Math.sin(s * 2.3)], [28, 0, -.12, .3 * Math.cos(s)], [29, 0, 0, -.35 - .35 * Math.cos(s * 1.3)]]; for (const [b, x, y, z] of B) { const o = b * 4, c = Math.hypot(x, y, z) * w / 2, l = Math.hypot(x, y, z) || 1, sn = Math.sin(c) / l; mul(L0, o, L0[o], L0[o + 1], L0[o + 2], L0[o + 3], x * sn, y * sn, z * sn, Math.cos(c)); }
  }
}

/** The bone texture shared by every person drawn this frame. */
export class Bones {
  constructor(rows = 232) { this.rows = rows; this.a = new Float32Array(rows * N * 12); const t = this.t = new THREE.DataTexture(this.a, N * 3, rows, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; this.n = 0; }
}
export async function loadRigs() { const [m, f] = await Promise.all([unpack('assets/people/anim_m.bin'), unpack('assets/people/anim_f.bin')]); return { m: new Rig(m), f: new Rig(f) }; }

export const SKIN_PARS = `attribute vec4 aSi, aSw; attribute vec4 aWho; uniform highp sampler2D tBone; varying vec4 vWho; vec4 b0_, b1_, b2_;
void bones_() { b0_ = b1_ = b2_ = vec4(0.0); int row = int(aWho.x + 0.5); for (int i = 0; i < 4; i++) { float w = aSw[i]; if (w > 0.002) { int c = int(aSi[i] + 0.5) * 3; b0_ += texelFetch(tBone, ivec2(c, row), 0) * w; b1_ += texelFetch(tBone, ivec2(c + 1, row), 0) * w; b2_ += texelFetch(tBone, ivec2(c + 2, row), 0) * w; } } }\n`;
export const SKIN_N = 'bones_(); vWho = aWho; vec3 objectNormal = normalize(vec3(dot(b0_.xyz, normal), dot(b1_.xyz, normal), dot(b2_.xyz, normal)));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.0);\n#endif\n';
export const SKIN_P = 'vec4 sp_ = vec4(position * 1e-4, 1.0); vec3 transformed = vec3(dot(b0_, sp_), dot(b1_, sp_), dot(b2_, sp_));\n';
