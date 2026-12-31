// Hands around things: both hands on a pistol, and whatever is in a fist turning with that fist.
import { clamp, lerp, smooth } from './core.js';

const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
/** Raise a pistol in both hands. a: how far up, in radians. k: how far into the pose, 0 to 1. kick: recoil. */
export function level(p, a, k, kick = 0, fore = 0) {
  const c = Math.cos(a), s = Math.sin(a), ca = Math.cos(a + kick * .9), sa = Math.sin(a + kick * .9), R = p.reachR || (p.reachR = [0, 0, 0, 0]), L = p.reachL || (p.reachL = [0, 0, 0, 0]), z = .055 + c * .405 - kick * .05, y = 1.432 + s * .46 + kick * .05;
  R[0] = -.062; R[1] = y; R[2] = z; L[0] = .066; L[1] = y - .010 + s * .034; L[2] = z + c * .034; R[3] = L[3] = k; if (fore) { L[1] += s * .17 + .03; L[2] += c * .17; L[0] -= .02; R[0] -= .03; R[2] -= .10 * c; R[1] -= .10 * s; L[2] -= .10 * c; L[1] -= .10 * s; }
  const H = p.holdR || (p.holdR = new Array(7).fill(0)), h = p.holdL || (p.holdL = new Array(7).fill(0)), f = norm([.05, sa, ca]), n = norm([1, 0, -.05]); H[0] = f[0]; H[1] = f[1]; H[2] = f[2]; H[3] = n[0]; H[4] = n[1]; H[5] = n[2]; H[6] = k;
  const F = [-.50, .84 * sa - .20 * ca, .84 * ca + .20 * sa], N = [-.86, -.51 * sa, -.51 * ca]; const g = norm(F), e = N[0] * g[0] + N[1] * g[1] + N[2] * g[2], m = norm(N.map((v, i) => v - g[i] * e)); for (let i = 0; i < 3; i++) { h[i] = g[i]; h[3 + i] = m[i]; } h[6] = k; p.grip = 2;
}
/** Held against the chest while the other hand finds a magazine. */
export function reload(p, t, k) {
  const R = p.reachR || (p.reachR = [0, 0, 0, 0]), L = p.reachL || (p.reachL = [0, 0, 0, 0]), u = clamp(t, 0, 1), in_ = u < .35 ? 1 - u / .35 : u < .7 ? (u - .35) / .35 : 1; R[0] = -.115; R[1] = 1.235; R[2] = .33; L[0] = .02 + .14 * (1 - in_); L[1] = 1.175 - .26 * (1 - in_); L[2] = .37 - .15 * (1 - in_); R[3] = L[3] = k;
  const H = p.holdR || (p.holdR = new Array(7).fill(0)), h = p.holdL || (p.holdL = new Array(7).fill(0)), f = norm([.34, .42, .84]), n0 = [.94, -.18, -.29], e = n0[0] * f[0] + n0[1] * f[1] + n0[2] * f[2], n = norm(n0.map((v, i) => v - f[i] * e)); for (let i = 0; i < 3; i++) { H[i] = f[i]; H[3 + i] = n[i]; } H[6] = k; const g = norm([-.62, .55, .56]), m0 = [-.55, .1, -.7], q = m0[0] * g[0] + m0[1] * g[1] + m0[2] * g[2], m = norm(m0.map((v, i) => v - g[i] * q)); for (let i = 0; i < 3; i++) { h[i] = g[i]; h[3 + i] = m[i]; } h[6] = k; p.grip = 2;
}
export function lower(p) { p.reachR = p.reachL = p.holdR = p.holdL = null; p.grip = 0; p.hipY = p.lunge = 0; }

/** Aim a hand: which way the fingers point (F) and which way the thumb does (T). side: -1 right hand, 1 left. */
export function grasp(h, side, F, T, w) { const f = norm(F), a = side < 0 ? [T[1] * f[2] - T[2] * f[1], T[2] * f[0] - T[0] * f[2], T[0] * f[1] - T[1] * f[0]] : [f[1] * T[2] - f[2] * T[1], f[2] * T[0] - f[0] * T[2], f[0] * T[1] - f[1] * T[0]], n = norm(a); for (let i = 0; i < 3; i++) { h[i] = f[i]; h[3 + i] = n[i]; } h[6] = w; }
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const arms = (p) => { p.reachR || (p.reachR = [0, 0, 0, 0]); p.reachL || (p.reachL = [0, 0, 0, 0]); p.holdR || (p.holdR = new Array(7).fill(0)); p.holdL || (p.holdL = new Array(7).fill(0)); };
/** Fists up, and the punches thrown from there. u: 0 to 1 through a punch, below 0 for just the guard. s: 1 right fist, -1 left. k: how far the hands are up. */
export function box(p, u, s, k) {
  arms(p); const wind = u < 0 ? 0 : smooth(0, .16, u) * (1 - smooth(.18, .32, u)), out = u < 0 ? 0 : smooth(.17, .33, u) * (1 - smooth(.42, .80, u)), arc = Math.sin(Math.PI * out) * .07;
  for (const d of [-1, 1]) { const hit = d === -s, R = d < 0 ? p.reachR : p.reachL, H = d < 0 ? p.holdR : p.holdL, w = hit ? wind : 0, o = hit ? out : 0, rest = hit ? 0 : out; const q = mix(mix([d * .125, 1.42, .27 - rest * .05], [d * .25, 1.33, .06], w), [d * .015, 1.50, .74], o); R[0] = q[0] + d * (hit ? arc : 0); R[1] = q[1]; R[2] = q[2]; R[3] = k; grasp(H, d, mix([-d * .15, .75, .60], [0, .04, 1], Math.max(o, w * .5)), mix([0, .6, -.75], [-d, .15, 0], o), k); }
  p.twist = s * (out * .55 - wind * .35) * k; p.hipY = s * (out * .42 - wind * .20) * k; p.lunge = (out * .11 - wind * .03) * k; p.bend = (.06 + out * .10) * k; p.grip = 5;
}
/** One blow with something held in the right hand: up over the shoulder, then down across the front. */
export function club(p, u) {
  arms(p); const k = Math.min(1, u * 7) * (1 - smooth(.80, 1, u)), w = smooth(0, .24, u) * (1 - smooth(.26, .42, u)), o = smooth(.25, .42, u) * (1 - smooth(.60, .95, u)), q = mix(mix([-.24, 1.12, .24], [-.27, 1.68, -.02], w), [.10, 1.10, .62], o), R = p.reachR; R[0] = q[0]; R[1] = q[1]; R[2] = q[2]; R[3] = k; grasp(p.holdR, -1, mix(mix([0, -.1, 1], [0, .9, -.1], w), [.25, -.55, .80], o), mix(mix([0, 1, .2], [0, .25, -1], w), [.1, .7, .7], o), k);
  const L = p.reachL; L[0] = .22; L[1] = 1.22 + w * .12; L[2] = .30 - o * .18; L[3] = k * .8; grasp(p.holdL, 1, [-.1, .3, 1], [0, 1, -.3], k * .6); p.twist = (o * .60 - w * .50) * k; p.hipY = (o * .38 - w * .26) * k; p.lunge = o * .09 * k; p.bend = o * .26 * k; p.grip = 6;
}

const M = new Float32Array(16);
/** Put a thing in somebody's right fist, turned as the fist is turned. Returns world points on it: at(x, y, z). */
export function fist(p, fx, name, along = .080, off = .030, up = 0, way = null, tint = null) {
  const J = p.joints; if (!J) return null; const H = p.rig.hand(J, H_), D = p.doll || p, c = Math.cos(D.h), s = Math.sin(D.h), k = p.scale, w = (x, y, z) => [c * x + s * z, y, -s * x + c * z], [f, a, t] = H, F = w(...f), A = w(...a), T = w(...t), O = w(J[0] * k, J[1] * k, J[2] * k);
  let X = A, Y = T, Z = F; if (way === 'bar') { X = F; Y = A; Z = T; } else if (way === 'cup') { X = F.map((v) => -v); Y = T; Z = A; } else if (way === 'phone') { Y = norm([F[0] * .82 + T[0] * .57, F[1] * .82 + T[1] * .57, F[2] * .82 + T[2] * .57]); Z = A; X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]]; }
  for (let i = 0; i < 3; i++) { M[i] = X[i] * k; M[4 + i] = Y[i] * k; M[8 + i] = Z[i] * k; M[12 + i] = O[i] + (F[i] * along + A[i] * off + T[i] * up) * k; } M[12] += D.x; M[13] += D.y; M[14] += D.z; M[15] = 1; fx.place(name, M, tint);
  return { x: M[12] + (T[0] * .076 + F[0] * .15) * k, y: M[13] + (T[1] * .076 + F[1] * .15) * k, z: M[14] + (T[2] * .076 + F[2] * .15) * k };
}
const H_ = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
