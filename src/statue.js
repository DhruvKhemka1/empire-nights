// The Statue of Liberty, modelled in code: a copper figure 46 m tall from sandal to flame, her granite pedestal and the
// eleven-pointed fort it grows out of. Everything here is in metres, y = 0 at her feet, facing +z, her left hand side at +x.
import * as THREE from 'three';
import { STONE, arched, face } from './bridges.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bump = (x, s) => Math.exp(-(x * x) / (s * s));
const lin = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }, COPPER = lin(0x92b3a5), DEEP = lin(0x3f6358), GOLD = 0xe2a93a, METAL = 5;     // 5: a plain surface, lit from below like the stone
/** Sizes the rest of the game needs. Heights count from her feet; `hand` is where the torch stands. */
export const FORM = { hand: [-4.85, .5], gallery: 40.6, galleryR: 2.2, flameR: 1.05, flame: 46, head: 33.9 };

/** A surface from a function of two numbers, with its own normals. f gives [x, y, z, how deep in a fold it lies 0..1]. */
function sheet(K, nu, nv, f, wrap = true, shade = true) {
  const P = [], at = (i, j) => P[j * (nu + 1) + (wrap ? (i + nu) % nu : clamp(i, 0, nu))]; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv)); const o = K.p.length / 3, c0 = K.col;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, Math.max(0, j - 1)), d = at(i, Math.min(nv, j + 1)), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l); const p = P[j * (nu + 1) + i]; if (shade) K.col = COPPER.map((q, k) => mix(q, DEEP[k], p[3] || 0)); K.vert(p[0], p[1], p[2], ...n); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, c = a + nu + 1; K.i.push(a, a + 1, c, a + 1, c + 1, c); } K.col = c0; return K;
}
/** Smooth interpolation through rows of numbers; the first number in a row is where it applies. */
function track(R) { return (t) => { let i = 0; while (i < R.length - 2 && R[i + 1][0] < t) i++; const a = R[i], b = R[i + 1], p = R[i - 1] || a, n = R[i + 2] || b, h = b[0] - a[0], k = clamp((t - a[0]) / h, 0, 1), k2 = k * k, k3 = k2 * k; return a.slice(1).map((v, q) => { q++; const m0 = (b[q] - p[q]) / (b[0] - p[0] || 1) * h, m1 = (n[q] - a[q]) / (n[0] - a[0] || 1) * h; return (2 * k3 - 3 * k2 + 1) * v + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * b[q] + (k3 - k2) * m1; }); }; }
/** An arm, or cloth hanging off one: rings of changing size strung along a curve, [x, y, z, radius] each, with n folds `deep` metres deep. */
function limb(K, pts, nu, nv, n = 0, deep = 0, phase = 0) {
  const T = track(pts.map((p, i) => [i / (pts.length - 1), ...p]));
  sheet(K, nu, nv, (u, v) => { const [x, y, z, r] = T(v), a = T(Math.max(0, v - .02)), b = T(Math.min(1, v + .02)), t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(0, 0, 1).addScaledVector(t, -t.z).normalize(), w = new THREE.Vector3().crossVectors(t, s), q = u * 2 * PI, e = n ? Math.abs(Math.cos(q * n / 2 + phase + v * 1.6)) : 1, R = r - (1 - e) * deep; return [x + (s.x * Math.cos(q) + w.x * Math.sin(q)) * R, y + (s.y * Math.cos(q) + w.y * Math.sin(q)) * R, z + (s.z * Math.cos(q) + w.z * Math.sin(q)) * R, n ? (1 - e) ** 2 * .9 : .05]; });
}

// how wide (x) and deep (z) she is at each height, and how far off the middle
const BODY = track([[0, 5.15, 4.75, 0, -.1], [1.2, 4.95, 4.55, 0, -.1], [5, 4.75, 4.25, 0, 0], [10, 4.6, 4.05, .05, 0], [15, 4.5, 3.75, .05, .05], [19, 4.3, 3.35, 0, .05], [22, 4.15, 3.0, 0, .05], [24.2, 3.95, 2.7, 0, 0], [25.5, 3.55, 2.3, 0, -.05], [26.4, 2.5, 1.8, 0, 0], [27.0, 1.55, 1.4, 0, .1], [27.8, 1.18, 1.2, 0, .15], [30, 1.1, 1.15, 0, .15]]);
/** The gown falls in deep upright pleats; over it a cloak goes from her left shoulder down to her right, its folds running across. */
function gown(u, v) {
  const y = 30 * v, t = u * 2 * PI, s = Math.sin(t), c = Math.cos(t), [ax, az, cx, cz] = BODY(y), hem = 9.2 + 3.2 * Math.sin(t + .9) + .5 * Math.sin(3 * t), cloak = sm(hem - .25, hem + .25, y) * (1 - sm(25.2, 26.6, y)), neck = 1 - sm(25.8, 27.4, y);
  const d1 = t * 10 + .55 * Math.sin(y * .24 + t * 2) + .35 * Math.sin(y * .6 + t * 5), e1 = Math.abs(Math.cos(d1)), e2 = Math.abs(Math.cos(t * 17 + y * .12 + Math.sin(t * 3))), g = ((1 - e1) ** 1.3 * (.62 + .25 * Math.sin(t * 4 + 1)) + (1 - e2) * .16) * (1 - .25 * sm(2, 18, y));
  const d2 = t * 6 - y * .62 + .8 * Math.sin(t * 2 + y * .18) + .3 * Math.sin(y * .9 + t * 3), e3 = Math.abs(Math.cos(d2)), e4 = Math.abs(Math.cos(t * 13 - y * 1.05)), vary = .55 + .45 * Math.sin(t * 2.7 + y * .34 + 1.2) * Math.sin(y * .5 - t * 1.3), k = (1 - e3) ** 1.25 * .52 * vary + (1 - e4) * .13;
  const knee = .55 * bump(wrap(t + .42), .42) * bump(y - 9.5, 4.2) + .3 * bump(wrap(t + .5), .5) * bump(y - 3, 4), bust = .32 * (bump(wrap(t - .42), .34) + bump(wrap(t + .42), .34)) * bump(y - 22.6, 1.7), in_ = mix(g, k, cloak) * neck, r = .42 * cloak - in_ + knee + bust, deep = clamp(mix((1 - e1) ** 1.6, (1 - e3) ** 1.6, cloak) * neck * .95 + .35 * bump(y - hem + .35, .35) * (1 - cloak), 0, 1);
  return [cx + s * (ax + r), y, cz + c * (az + r), deep];
}
const wrap = (a) => { a = (a + PI) % (2 * PI); return (a < 0 ? a + 2 * PI : a) - PI; };
function head(u, v) {
  const q_ = wrap(u * 2 * PI) / PI, t = PI * (.42 * q_ + .58 * q_ ** 3), p = (v - .5) * PI, cp = Math.cos(p), sp = Math.sin(p), y = sp * 2.6, jaw = 1 - .30 * sm(-.2, -2.3, y), front = bump(t, .95) * sm(1.25, .9, y); let r = 0;
  const g = (tx, ty, w, h) => bump(wrap(Math.abs(t) - tx), w) * bump(y - ty, h);
  r += .42 * bump(t, .13 + .05 * sm(.3, -.7, y)) * sm(.35, -.55, y) * sm(-.98, -.72, y) + .12 * g(.3, .38, .26, .2) - .24 * g(.33, .0, .17, .23) + .13 * g(.33, -.02, .11, .10) - .05 * g(.33, -.02, .12, .025) + .17 * bump(t, .21) * bump(y + 1.20, .09) + .16 * bump(t, .18) * bump(y + 1.47, .11) - .12 * bump(t, .24) * bump(y + 1.335, .035) - .07 * bump(t, .1) * bump(y + 1.02, .07) + .17 * bump(t, .24) * bump(y + 2.0, .3) + .08 * g(.62, -.65, .25, .5);
  const hair = Math.max(sm(.78, 1.05, Math.abs(t)) * sm(-2.3, -1.6, y), sm(.85, 1.15, y)), w = Math.abs(Math.cos(t * 9 + y * 2.3 + Math.sin(y * 3) * .5)); r += hair * (.24 - .16 * (1 - w)); return [Math.sin(t) * cp * (1.5 * jaw + r), 31.25 + y, .25 + Math.cos(t) * cp * (1.72 * (1 - .18 * sm(-.3, -2.3, y)) + r), clamp(hair * (1 - w) * .9 + .5 * g(.33, .14, .15, .09) + .55 * g(.33, -.02, .12, .03) + .9 * bump(t, .23) * bump(y + 1.335, .045) + .35 * bump(t, .2) * bump(y + 1.68, .07), 0, 1) * (front > .01 || hair > 0 ? 1 : .2)];
}

/** Her, from the plinth under her sandals to the flame. lo: the flat number that says where the floodlights stand. */
export function figure(K, lo) {
  const cu = (c = 0x8db7a3) => K.paint(c, .72, .30, lo, METAL); cu(); sheet(K, 150, 88, gown); sheet(K, 104, 96, head); K.cyl(6.0, 5.8, .45, 24, 0, -.3, 0);
  for (const [x, z, h] of [[1.5, 4.6, .1], [-1.9, 5.0, -.2]]) { K.push(x, .15, z, 0, h); cu(0x7fa995).box(1.25, .3, 2.1, 0, 0, 0); cu(); for (let i = 0; i < 5; i++) K.sphere(.16, -.46 + i * .23, .42, .78 - Math.abs(i - 1.5) * .06, 6, 4); K.sphere(.52, 0, .36, .1, 8, 5, .7); K.pop(); }
  cu(); K.sphere(1.0, 0, 31.1, -1.75, 12, 9, 1.05); K.sphere(.62, 0, 30.1, -2.0, 10, 7, 1.1); for (const e of [-1, 1]) for (let k = 0; k < 2; k++) K.tube([[e * (1.0 + k * .25), 29.4, -.9 + k * .5], [e * (1.35 + k * .3), 28.2, -.5 + k * .6], [e * (1.55 + k * .35), 26.9, .1 + k * .7], [e * (1.45 + k * .3), 26.0, .7 + k * .7]], .30, 7, .10);   // hair gathered at the back, two locks over each shoulder
  // the diadem: a band over the forehead from ear to ear, twenty-five windows, seven rays
  K.push(0, 32.15, .15, -.32); const arc = 1.95, band = (r0, r1, y0, y1) => sheet(K, 46, 1, (u, v) => { const a = mix(-arc, arc, u), r = mix(r0, r1, v), h = mix(y0, y1 + .5 * bump(a, 1.1), v); return [Math.sin(a) * r, h, Math.cos(a) * r * 1.08, .05]; }, false);
  band(1.98, 2.12, -.15, .05); band(2.12, 2.16, .05, .28); band(2.06, 2.30, .28, 1.15); band(2.30, 2.42, 1.15, 1.22); band(2.42, 2.42, 1.22, 1.45); sheet(K, 46, 1, (u, v) => { const a = mix(-arc, arc, u), r = mix(2.42, 1.5, v); return [Math.sin(a) * r, 1.45 + .5 * bump(a, 1.1) - v * .1, Math.cos(a) * r * 1.08, .3]; }, false);
  for (let i = 0; i < 25; i++) { const a = (i - 12) / 12 * 1.55, r = 2.2; K.push(Math.sin(a) * r, .48 + .2 * bump(a, 1.1), Math.cos(a) * r * 1.08, .2, a); K.paint(0xffd89a, .2, 0, -2.2).box(.17, .42, .12, 0, 0, 0); K.pop(); } K.pop(); cu();
  for (let i = -3; i <= 3; i++) { const a = i * .46, L = 3.9 - Math.abs(i) * .22; K.push(0, 32.3, .25, .42); K.push(0, 0, 0, 0, 0, -a); const w = .34, y0 = 1.75, y1 = y0 + L; for (const e of [-1, 1]) { K.quad([e * w, y0, 0], [0, y1, 0], [0, y0, .26 * e], [0, y0, .26 * e]); K.quad([0, y0, -.26 * e], [0, y1, 0], [e * w, y0, 0], [e * w, y0, 0]); } K.pop().pop(); }
  // right arm and the torch
  const [hx, hz] = FORM.hand; limb(K, [[-1.9, 22.6, -.3, 1.7], [-3.1, 24.9, -.1, 2.05], [-3.95, 27.2, .05, 1.95], [-4.35, 29.2, .15, 1.6], [-4.5, 30.3, .2, 1.35]], 40, 22, 13, .38); limb(K, [[-4.2, 28.5, .2, 1.1], [-4.55, 31, .35, 1.18], [-4.75, 33.4, .45, .92], [hx, 35.6, hz, .62], [hx, 36.5, hz, .60]], 22, 16);
  K.sphere(.80, hx, 37.05, hz - .05, 12, 9, 1.0); for (let i = 0; i < 4; i++) K.tube([[hx + .55, 36.75 + i * .30, hz - .35], [hx + .66, 36.75 + i * .30, hz + .25], [hx + .25, 36.77 + i * .30, hz + .78], [hx - .35, 36.79 + i * .30, hz + .70]], .17, 7); K.tube([[hx - .6, 36.7, hz], [hx - .6, 37.3, hz + .45], [hx - .2, 37.8, hz + .72]], .20, 7);
  cu(0x86b09c); K.lathe([[0, 34.7], [.22, 34.8], [.30, 35.3], [.26, 35.5], [.38, 35.9], [.42, 38.0], [.62, 38.3], [.50, 38.6], [.62, 39.0], [1.1, 39.7], [1.75, 40.15], [2.28, 40.35], [2.28, 40.6], [0, 40.6]], 24, hx, 0, hz);
  for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; K.cyl(.05, .05, .95, 5, hx + Math.cos(a) * 2.18, 40.6, hz + Math.sin(a) * 2.18); } K.lathe([[2.10, 41.5], [2.27, 41.5], [2.27, 41.66], [2.10, 41.66], [2.10, 41.5]], 24, hx, 0, hz); K.lathe([[1.0, 40.6], [.85, 41.0], [1.15, 41.6], [1.25, 41.9], [.9, 42.0], [0, 42.0]], 18, hx, 0, hz);
  K.paint(GOLD, .24, .0, -1.7); K.mat[1] = .45; const F = track([[0, .75], [.16, 1.25], [.36, 1.34], [.58, 1.02], [.8, .5], [1, .03]]); K.col = lin(GOLD); sheet(K, 40, 22, (u, v) => { const a = u * 2 * PI + v * 1.5, r = F(v)[0] * (1 + .17 * Math.cos(a * 7 + v * 5) + .06 * Math.cos(a * 13)), sway = .25 * Math.sin(v * 4) * v; return [hx + Math.sin(u * 2 * PI) * r + sway, 41.9 + v * 4.1, hz + Math.cos(u * 2 * PI) * r]; }, true, false);
  // left arm under the cloak, and the tablet on it
  cu(); limb(K, [[2.0, 23.2, -.1, 1.6], [3.5, 24.3, -.1, 1.85], [4.5, 22.4, .05, 1.85], [4.95, 20.3, .6, 1.65], [4.95, 19.3, 1.7, 1.25], [4.75, 19.1, 2.5, 1.0]], 40, 24, 11, .34, 1); limb(K, [[4.9, 19.2, 1.6, .75], [4.55, 19.0, 3.0, .66], [4.1, 19.0, 4.0, .50]], 16, 8); limb(K, [[4.9, 20.2, .6, 1.5], [5.1, 17, .55, 1.35], [5.05, 13.5, .45, 1.1], [4.85, 10.6, .4, .75], [4.75, 9.4, .4, .2]], 34, 20, 9, .42, 2);
  K.push(4.55, 22.3, 3.05, -.16, .62, -.17); cu(0x93bda9); K.box(4.1, 7.1, .5, 0, -3.55, 0); cu(0x7ea793); for (const e of [-1, 1]) { K.box(.2, 7.1, .12, e * 1.95, -3.55, .29); K.box(4.1, .2, .12, 0, e * 3.45 - .1, .29); } cu(0x5f8a7a); for (const [y, w] of [[1.0, 2.1], [-.1, 1.0], [-1.2, 2.9]]) for (let x = -w / 2; x < w / 2; x += .36) K.box(.2, .6, .07, x + .1, y, .27); K.pop();
  cu(); K.push(4.0, 19.0, 4.1); for (let i = 0; i < 4; i++) K.tube([[.15 - i * .05, -.35 + i * .25, -.4], [-.1, -.35 + i * .25, .25], [-.5, -.32 + i * .25, .35]], .17, 6); K.pop();
}

const ring = (K, y0, y1, a, b, top = true) => { const P = (y, r) => [[-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r]], A = P(y0, a), B = P(y1, b); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; K.quad(A[i], A[j], B[j], B[i]); } if (top) K.quad(B[0], B[1], B[2], B[3]); };
/** Half the width of the pedestal's parts and the heights between them, from the top of the fort up. */
export const STAND = { foot: 0, step: 4.6, base: 13.3, belt: 21.5, balcony: 36.4, top: 40.4, r: { foot: 12.6, base: 9.9, shaft: 8.0, balcony: 8.6, attic: 6.4 } };
/** The pedestal: granite courses leaning inward, a doorway and a row of shields on each side, a tall porch of columns, the balcony. */
export function pedestal(K, lo) {
  const S = STAND, R = S.r, st = (c = 0xbcae96, t = STONE) => K.paint(c, .85, .15, lo, t); st(0xa79b86); ring(K, 0, S.step, R.foot, 11.9); ring(K, S.step, S.step + .5, 12.0, 12.0); ring(K, S.step + .5, S.base - .9, 11.2, R.base); st(0xc6b99f); ring(K, S.base - .9, S.base, R.base + .45, R.base + .3);
  st(); ring(K, S.base, S.base + 1.3, 9.5, 9.3); for (let q = 0; q < 4; q++) {
    K.push(0, 0, 0, 0, q * PI / 2); const w0 = 9.1, w1 = 7.5, H = S.balcony - 1.5, lean = (y) => mix(w0, w1, (y - S.base - 1.3) / (H - S.base - 1.3)), at = (s, y, d) => [s * lean(y) / w0, y, lean(y) - d];
    st(); arched(K, at, [0, 0, 1], -w0, w0, S.base + 1.3, S.belt - 1.6, [{ c: 0, hw: 1.5, rise: .25, spring: S.base + 5.4, n: 6 }], 1.2, () => { K.paint(0x3a3227, .6, 0, 0, 0); });
    K.push(0, 0, lean(S.base + 3) + .1); st(0xcabda4); for (const e of [-1, 1]) K.box(.75, 4.4, .6, e * 2.0, S.base + 1.3, -.1); K.box(5.4, .55, .9, 0, S.base + 5.7, -.15); K.quad([-2.9, S.base + 6.25, .25], [2.9, S.base + 6.25, .25], [0, S.base + 7.5, .2], [0, S.base + 7.5, .2]); K.pop();       // the doorway and its gable
    st(0xc2b59c); K.box(lean(S.belt) * 2 + .5, 1.6, 1.1, 0, S.belt - 1.6, lean(S.belt) - .45); for (let i = 0; i < 10; i++) { const x = (i - 4.5) * 1.58; K.push(x, S.belt - .8, lean(S.belt) + .08, PI / 2).cyl(.56, .50, .16, 14, 0, 0, 0).cyl(.2, .14, .3, 8, 0, 0, 0).pop(); }                              // shields for the states
    st(); const y0 = S.belt, y1 = H, s0 = y0 + 2.2, s1 = y1 - 2.2; arched(K, at, [0, 0, 1], -w0, w0, y0, y1, [{ c: 0, hw: 4.3, rise: .05, spring: s1, n: 2, base: s0 }], 2.6, () => { K.paint(0x2c2820, .9, .8, lo, 0); });                                                          // the porch: a deep opening behind four square columns
    K.push(0, 0, lean((s0 + s1) / 2)); st(0xcabda4); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 2.35; K.box(.95, s1 - s0 - .7, .95, x, s0, -.75); K.box(1.25, .35, 1.25, x, s1 - .7, -.75); K.box(1.2, .4, 1.2, x, s0, -.75); } K.box(8.9, .5, 1.5, 0, s0 - .5, -.4); K.box(8.6, .3, .2, 0, s0 + 1.0, -.55); K.pop();
    K.pop();
  }
  st(0xc8bba2); ring(K, S.balcony - 1.5, S.balcony - .75, 7.5, 8.1, false); ring(K, S.balcony - .75, S.balcony - .25, 8.3, R.balcony, false); ring(K, S.balcony - .25, S.balcony, R.balcony + .2, R.balcony + .2);
  for (let q = 0; q < 4; q++) { K.push(0, 0, 0, 0, q * PI / 2); st(0xcabda4); K.box(17.6, .22, .42, 0, S.balcony + .9, R.balcony); K.box(17.6, .18, .5, 0, S.balcony, R.balcony); for (let i = 0; i < 27; i++) K.cyl(.15, .11, .75, 6, (i - 13) * .64, S.balcony + .16, R.balcony); for (const e of [-1, 1]) K.box(.7, 1.3, .7, e * 8.5, S.balcony, 8.5); K.pop(); }
  st(); ring(K, S.balcony, S.top - .9, R.attic, R.attic - .25, false); st(0xc8bba2); ring(K, S.top - .9, S.top, R.attic + .35, R.attic + .2); for (let q = 0; q < 4; q++) { K.push(0, 0, 0, 0, q * PI / 2); K.paint(0x3a3227, .6).box(1.5, 2.3, .15, 0, S.balcony, R.attic - .03); K.pop(); }
}

/** The corners of the star fort, [x, z] in order: eleven points, with the way in at the back, between two of them. */
export const STAR = Array.from({ length: 22 }, (_, i) => { const a = i * PI / 11, r = i % 2 ? 35.5 : 46.5; return [Math.sin(a) * r, Math.cos(a) * r]; });
export function fort(K, g, top, lo) {
  const n = STAR.length, st = (c, t = STONE) => K.paint(c, .9, .55, lo, t), s = (p, k) => [p[0] * k, p[1] * k]; for (let i = 0; i < n; i++) { const a = STAR[i], b = STAR[(i + 1) % n], o = (p, y, k) => { const q = s(p, k); return [q[0], y, q[1]]; }, m = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]; st(0x9c917d); face(K, o(a, g - .5, 1.012), o(b, g - .5, 1.012), o(b, top - .35, 1), o(a, top - .35, 1), m);
    st(0xb3a78f); face(K, o(a, top - .35, 1.012), o(b, top - .35, 1.012), o(b, top + .95, 1.012), o(a, top + .95, 1.012), m); face(K, o(a, top + .95, 1.012), o(b, top + .95, 1.012), o(b, top + .95, .975), o(a, top + .95, .975), [0, 1, 0]); face(K, o(a, top, .975), o(b, top, .975), o(b, top + .95, .975), o(a, top + .95, .975), [-m[0], 0, -m[2]]); face(K, o(a, top - .35, 1.012), o(b, top - .35, 1.012), o(b, top - .35, 1), o(a, top - .35, 1), [0, -1, 0]);
    st(0xa79c88); K.quad([0, top, 0], o(a, top, .98), o(b, top, .98), o(b, top, .98)); K.paint(0x4c5a26, .95); const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; face(K, o(a, top + .04, .9), o(b, top + .04, .9), o(c, top + .04, .62), o(c, top + .04, .62), [0, 1, 0]); }
  K.push(0, g, -35.4, 0, PI); st(0xc0b399); K.box(7.4, 5.2, 2.2, 0, 0, .1); K.box(8.2, .6, 2.7, 0, 5.2, .1); K.paint(0x4a3a24, .45, .6).box(3.4, 3.9, .2, 0, 0, 1.22); K.paint(0x2c2216, .5, .5).box(.07, 3.9, .24, 0, 0, 1.22); K.paint(0xffd9a0, .3, 0, -6); for (const e of [-1, 1]) K.box(.3, .5, .3, e * 2.5, 3.0, 1.3); K.pop();
}
