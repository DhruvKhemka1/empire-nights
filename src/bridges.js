// The four bridges over the East River, built when the game loads from their real lines, spans and heights (data/city/bridges.json).
// The Brooklyn, Manhattan and Williamsburg Bridges carry traffic (decks.js holds up whoever is on them); the Queensboro is closed, its far
// end lies outside the map. Ramps, piers and anchorages stand in the streets and are solid.
//
// Every bridge is modelled in its own frame: z runs along the bridge from the Manhattan side, y is up, x is across it.
import * as THREE from 'three';
import { Kit, blocks, settle } from './build.js';
import { lit, thru, U } from './light.js';
import { barricade, closedSign } from './limits.js';

const DEEP = -3, SHORE = 2;                                 // how far piers go down into the river; how high the far shore lies
export const STONE = 2;
const BRICK = 3, ROAD = 4;                       // patterns the material knows; 0 is painted steel
const P2 = Math.PI * 2, lerp = (a, b, k) => a + (b - a) * k, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const rgb = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

// ---------------------------------------------------------------------------------------------------------------- shapes
/** A four-sided face that is turned towards `n`, whichever way round its corners come. */
export function face(K, a, b, c, d, n) {
  const u = sub(b, a), w = Math.abs(d[0] - a[0]) + Math.abs(d[1] - a[1]) + Math.abs(d[2] - a[2]) < 1e-6 ? sub(c, a) : sub(d, a);
  (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] >= 0 ? K.quad(a, b, c, d) : K.quad(d, c, b, a);
}
/** A straight steel member from a to b, w wide and h deep. */
function beam(K, a, b, w, h = w) {
  let [x, y, z] = sub(b, a); const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; let sx = 1, sz = 0; if (Math.abs(y) < .985) { const q = Math.hypot(x, z); sx = -z / q; sz = x / q; }
  const nx = -sz * y, ny = sz * x - sx * z, nz = sx * y, p = (e, i, j) => [e[0] + sx * i * w / 2 + nx * j * h / 2, e[1] + ny * j * h / 2, e[2] + sz * i * w / 2 + nz * j * h / 2];
  K.quad(p(a, 1, 1), p(b, 1, 1), p(b, -1, 1), p(a, -1, 1)); K.quad(p(a, -1, -1), p(b, -1, -1), p(b, 1, -1), p(a, 1, -1)); K.quad(p(a, 1, -1), p(b, 1, -1), p(b, 1, 1), p(a, 1, 1)); K.quad(p(a, -1, 1), p(b, -1, 1), p(b, -1, -1), p(a, -1, -1));
}
/** A block whose foot and head may differ in size. */
function taper(K, x, z, y0, y1, w0, d0, w1 = w0, d1 = d0, top = true, x1 = x, z1 = z) {
  const a = [[-1, 1], [1, 1], [1, -1], [-1, -1]], p = (k, y, w, d, X, Z) => [X + a[k][0] * w / 2, y, Z + a[k][1] * d / 2]; for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; K.quad(p(k, y0, w0, d0, x, z), p(j, y0, w0, d0, x, z), p(j, y1, w1, d1, x1, z1), p(k, y1, w1, d1, x1, z1)); }
  if (top) K.quad(p(0, y1, w1, d1, x1, z1), p(1, y1, w1, d1, x1, z1), p(2, y1, w1, d1, x1, z1), p(3, y1, w1, d1, x1, z1));
}
/** The outline of an arch from its left foot over the crown to its right foot. */
function curve(A) {
  const L = []; if (A.gothic) { const R = A.hw * A.gothic, e = Math.acos((R - A.hw) / R), n = 7; for (let k = 0; k <= n; k++) { const t = e * k / n; L.push([A.c + R - A.hw - R * Math.cos(t), A.spring + R * Math.sin(t)]); } for (let k = n - 1; k >= 0; k--) { const [s, y] = L[k]; L.push([2 * A.c - s, y]); } return L; }
  const n = A.n || 12; for (let k = 0; k <= n; k++) { const t = Math.PI * (1 - k / n); L.push([A.c + A.hw * Math.cos(t), A.spring + A.rise * Math.sin(t)]); } return L;
}
/** A wall with arches in it. `map(s, y, d)` places a point s along the wall, y up and d into it; `n` is the way it faces. With `back` the arches are niches, closed at `depth`. */
export function arched(K, map, n, s0, s1, bot, top, arches, depth, back) {
  const f = (v) => typeof v === 'function' ? v : () => v, B = f(bot), T = f(top); let s = s0; const wall = (a, b) => { if (b - a > .02) face(K, map(a, B(a), 0), map(b, B(b), 0), map(b, T(b), 0), map(a, T(a), 0), n); };
  for (const A of arches) {
    wall(s, A.c - A.hw); s = A.c + A.hw; const L = curve(A), mid = map(A.c, A.spring - .4, depth / 2);
    for (let k = 0; k < L.length - 1; k++) { const [a, ya] = L[k], [b, yb] = L[k + 1]; face(K, map(a, ya, 0), map(b, yb, 0), map(b, T(b), 0), map(a, T(a), 0), n); face(K, map(a, ya, 0), map(b, yb, 0), map(b, yb, depth), map(a, ya, depth), sub(mid, map((a + b) / 2, (ya + yb) / 2, depth / 2))); }
    const base = A.base ?? null; for (const e of [-1, 1]) { const q = A.c + e * A.hw, b = base ?? B(q); face(K, map(q, b, 0), map(q, b, depth), map(q, A.spring, depth), map(q, A.spring, 0), sub(mid, map(q, A.spring, depth / 2))); }
    if (base !== null) { const a = A.c - A.hw, b = A.c + A.hw; face(K, map(a, B(a), 0), map(b, B(b), 0), map(b, base, 0), map(a, base, 0), n); }       // the wall goes on under the opening
    if (back) { const c = K.col, m = K.mat; back(A); for (let k = 0; k < L.length - 1; k++) { const [a, ya] = L[k], [b, yb] = L[k + 1]; face(K, map(a, base ?? B(a), depth), map(b, base ?? B(b), depth), map(b, yb, depth), map(a, ya, depth), n); } K.col = c; K.mat = m; }
  }
  wall(s, s1);
}
/** A smooth curve through [t, y] points. */
function profile(k) {
  const n = k.length, g = (i) => (k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]), m = k.map((_, i) => i === 0 ? g(0) : i === n - 1 ? g(n - 2) : (g(i - 1) + g(i)) / 2);
  return (t) => { if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (t > k[i + 1][0]) i++; const h = k[i + 1][0] - k[i][0], u = (t - k[i][0]) / h, v = u * u, w = v * u; return (2 * w - 3 * v + 1) * k[i][1] + (w - 2 * v + u) * h * m[i] + (3 * v - 2 * w) * k[i + 1][1] + (w - v) * h * m[i + 1]; };
}

// ---------------------------------------------------------------------------------------------------------------- one bridge under construction
class Work {
  constructor(b, city) {
    this.b = b; this.city = city; this.K = new Kit(); this.Y = profile(b.deck); const [ax, az] = b.a, l = Math.hypot(b.b[0] - ax, b.b[1] - az); Object.assign(this, { ax, az, dx: (b.b[0] - ax) / l, dz: (b.b[1] - az) / l });
    this.K.push(ax, 0, az, 0, Math.atan2(this.dx, this.dz)); this.r = { p: [], d: [], s: [], c: [], i: [] }; this.l = { p: [], k: [], c: [], i: [] }; this.solids = []; this.lamps = []; this.signs = [];
  }
  at(x, z) { return [this.ax + this.dz * x + this.dx * z, this.az - this.dx * x + this.dz * z]; }
  ground(x, z) { const C = this.city, [X, Z] = this.at(x, z); return X < C.x1 && Z < C.z1 && Z > C.z0 ? C.terrain(X, Z) : SHORE; }
  /** A rope, cable or thin bar through a list of points. Drawn as a strip that always faces you, never thinner than a pixel but fainter instead. */
  rope(pts, r, col, rough = .55) {
    const R = this.r, o = R.p.length / 3, c = typeof col === 'number' ? rgb(col) : col, n = pts.length; for (let k = 0; k < n; k++) { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], [x, z] = this.at(pts[k][0], pts[k][2]), t = sub(b, a), l = Math.hypot(...t) || 1, u = (this.dz * t[0] + this.dx * t[2]) / l, v = (-this.dx * t[0] + this.dz * t[2]) / l; for (const s of [-1, 1]) { R.p.push(x, pts[k][1], z); R.d.push(u, t[1] / l, v); R.s.push(s, r, rough); R.c.push(...c); } if (k) { const q = o + k * 2; R.i.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
  }
  /** A light: a dot at night, never smaller than a pixel but fainter instead. */
  light(x, y, z, r, col, k = 1) { const L = this.l, o = L.p.length / 3, c = rgb(col), [X, Z] = this.at(x, z); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { L.p.push(X, y, Z); L.k.push(a, b); L.c.push(c[0] * k, c[1] * k, c[2] * k, r); } L.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  /** Something you cannot walk or drive through: a box from x0..x1 across and z0..z1 along, up to `top`. */
  solid(x0, x1, z0, z1, top) { const [x, z] = this.at((x0 + x1) / 2, (z0 + z1) / 2); this.solids.push({ x, z, ux: this.dz, uz: -this.dx, vx: this.dx, vz: this.dz, a: Math.abs(x1 - x0) / 2, b: Math.abs(z1 - z0) / 2, top }); }
}

// ---------------------------------------------------------------------------------------------------------------- parts all of them share
const PALE = 0xa79c8a;
const niche = (K, col = 0x5b4a3f) => () => K.paint(col, .92, 0, 0, BRICK);

/** Solid masonry with the road on top: walls, blind arches where it is high enough, a string course and a parapet. */
function viaduct(S, t0, t1, w, o = {}) {
  const { K, Y } = S, col = o.col ?? PALE, bay = o.bay ?? 9.6, n = Math.max(1, Math.round((t1 - t0) / bay)), L = (t1 - t0) / n, g = (x, z) => o.low ?? S.ground(x, z) - .7;
  for (const e of [-1, 1]) {
    const x = e * w, N = [e, 0, 0], map = (s, y, d) => [x - e * d, y, s];
    for (let i = 0; i < n; i++) {
      const a = t0 + i * L, b = a + L, m = (a + b) / 2, G = g(x, m) + .7, H = Y(m) - G, bot = (s) => g(x, s), top = (s) => Y(s) - .3, A = []; K.paint(col, .86, 0, 0, STONE);
      if (H > 6.6 && !o.plain) { const hw = Math.min(L * .355, H * .42), rise = Math.min(hw, H * .34), spring = Y(m) - 1.75 - rise; if (spring > G + 1.6) A.push({ c: m, hw, rise, spring }); }
      arched(K, map, N, a, b, bot, top, A, .7, niche(K, i % 3 === 1 ? 0x4a4f50 : 0x6a4e40));
      if (A.length) { const { c, hw, spring } = A[0]; if (i % 3 === 1) { K.paint(0x30363a, .5, .35); K.push(x - e * .66, 0, c, 0, e * Math.PI / 2); K.box(hw * 1.5, Math.min(3.4, spring - G - .3), .06, 0, G); K.pop(); } else if (i % 3 === 2) for (const q of [-.42, .42]) { K.paint(0x20262b, .16, .2, -.5); face(K, [x - e * .66, G + 1.5, c + (q - .24) * hw], [x - e * .66, G + 1.5, c + (q + .24) * hw], [x - e * .66, spring - .1, c + (q + .24) * hw], [x - e * .66, spring - .1, c + (q - .24) * hw], N); } }
      K.paint(col, .86, 0, 0, STONE); if (i || o.first !== false) taper(K, x + e * .16, a, g(x, a), Y(a) - .3, .5, 1.05);
      const z = [a, b]; for (const [y0, y1, out, inn] of [[-.42, .12, .34, .2], [.12, 1.12, .10, .36], [1.12, 1.34, .22, .48]]) { const p = (s, y, q) => [x + e * q, Y(s) + y, s]; face(K, p(z[0], y0, out), p(z[1], y0, out), p(z[1], y1, out), p(z[0], y1, out), N); face(K, p(z[0], y1, out), p(z[1], y1, out), p(z[1], y1, -inn), p(z[0], y1, -inn), [0, 1, 0]); if (y0 > 0) face(K, p(z[0], y0, -inn), p(z[1], y0, -inn), p(z[1], y1, -inn), p(z[0], y1, -inn), [-e, 0, 0]); if (out > .15) face(K, p(z[0], y0, out), p(z[1], y0, out), p(z[1], y0, 0), p(z[0], y0, 0), [0, -1, 0]); }
      if (!o.low) S.solid(x - e * .9, x + e * .42, a - .1, b + .1, Y(m) + 1.3);
    }
  }
  for (const [t, d] of [[t0, -1], [t1, 1]]) if (o.ends !== false && Y(t) - S.ground(0, t) > .6) { K.paint(col, .88, 0, 0, STONE); face(K, [-w, g(0, t), t], [w, g(0, t), t], [w, Y(t) - .1, t], [-w, Y(t) - .1, t], [0, 0, d]); }
  if (!o.low) for (const [t, d] of [[t0, -1], [t1, 1]]) if (!(o.open && d < 0)) S.solid(-w, w, t - d * 1.2, t + d * .05, Math.max(Y(t), S.ground(0, t)) + 1.3);
  road(S, t0, t1, w - .4);
}
/** What cars would drive on. */
function road(S, t0, t1, w, y = 0) { const { K, Y } = S, n = Math.max(1, Math.round((t1 - t0) / 14)); K.paint(0x3d3e41, .93, 0, 0, ROAD); for (let i = 0; i < n; i++) { const a = lerp(t0, t1, i / n), b = lerp(t0, t1, (i + 1) / n); face(K, [-w, Y(a) + y, a], [w, Y(a) + y, a], [w, Y(b) + y, b], [-w, Y(b) + y, b], [0, 1, 0]); } }
/** The far approach: follows the roadway itself (bends and all) from t0 down to the street, on walls or, where a street runs under it, as a plain slab. */
function ramp(S, t0, col = PALE) {
  const { K } = S, L = S.b.road.filter((p) => p[4] >= t0).map(([X, Z, y, w]) => { const a = X - S.ax, b = Z - S.az; return { x: a * S.dz - b * S.dx, z: a * S.dx + b * S.dz, y, w }; }), n = L.length;
  L.forEach((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.nx = (b.z - a.z) / l; p.nz = -(b.x - a.x) / l; p.g = Math.min(S.ground(p.x, p.z), S.ground(p.x + p.nx * p.w, p.z + p.nz * p.w), S.ground(p.x - p.nx * p.w, p.z - p.nz * p.w)); });
  const at = (p, u, y) => [p.x + p.nx * u, y, p.z + p.nz * u], under = (p, q) => { const [X, Z] = S.at((p.x + q.x) / 2, (p.z + q.z) / 2); for (const e of S.streets) { if (Math.abs(e.x - X) > e.r + 24 || Math.abs(e.z - Z) > e.r + 24) continue; const P = e.p; for (let i = 0; i < P.length - 2; i += 2) for (let k = 0; k <= 6; k++) { const x = lerp(P[i], P[i + 2], k / 6), z = lerp(P[i + 1], P[i + 3], k / 6); if (Math.hypot(x - X, z - Z) < p.w + e.w + 2) return true; } } return false; };
  let was = false; for (let i = 0; i < n - 1; i++) {
    const p = L[i], q = L[i + 1], H = Math.min(p.y - p.g, q.y - q.g), open = H > 4.6 && under(p, q), lift = .03; if (H < -.2) continue;
    K.paint(0x3d3e41, .93, 0, 0, ROAD); face(K, at(p, -p.w, p.y + lift), at(p, p.w, p.y + lift), at(q, q.w, q.y + lift), at(q, -q.w, q.y + lift), [0, 1, 0]); if (H < .5) { was = false; continue; }
    K.paint(col, .86, 0, 0, STONE); const low = (r) => open ? r.y - 1.3 : r.g - 1;
    for (const e of [-1, 1]) { const N = [e * p.nx, 0, e * p.nz], I = [-N[0], 0, -N[2]], o = (r) => e * (r.w + .4), j = (r) => e * r.w; face(K, at(p, o(p), low(p)), at(q, o(q), low(q)), at(q, o(q), q.y + 1.05), at(p, o(p), p.y + 1.05), N); face(K, at(p, j(p), p.y), at(q, j(q), q.y), at(q, j(q), q.y + 1.05), at(p, j(p), p.y + 1.05), I); face(K, at(p, j(p), p.y + 1.05), at(q, j(q), q.y + 1.05), at(q, o(q), q.y + 1.05), at(p, o(p), p.y + 1.05), [0, 1, 0]); }
    if (open) face(K, at(p, -p.w, p.y - 1.3), at(p, p.w, p.y - 1.3), at(q, q.w, q.y - 1.3), at(q, -q.w, q.y - 1.3), [0, -1, 0]);
    if (open !== was || i === 0) { const r = p, d = open ? 1 : -1; face(K, at(r, -r.w - .4, r.g - 1), at(r, r.w + .4, r.g - 1), at(r, r.w + .4, r.y), at(r, -r.w - .4, r.y), [(q.x - p.x) * d, 0, (q.z - p.z) * d]); } was = open;
    if (!open) { const l = Math.hypot(q.x - p.x, q.z - p.z), a = (q.x - p.x) / l, b = (q.z - p.z) / l, [x, z] = S.at((p.x + q.x) / 2, (p.z + q.z) / 2), vx = S.dz * a + S.dx * b, vz = -S.dx * a + S.dz * b; S.solids.push({ x, z, ux: vz, uz: -vx, vx, vz, a: Math.max(p.w, q.w) + .4, b: l / 2 + .2, top: Math.max(p.y, q.y) + 1 }); }
    if (i % 6 === 3) for (const e of [-1, 1]) { const f = at(p, e * (p.w + .2), p.y + 1), h = at(p, e * (p.w + .2), p.y + 7.6), a = at(p, e * (p.w - 1.8), p.y + 8); S.rope([f, h, a], .07, 0x55595c); S.light(a[0], a[1] - .1, a[2], .3, 0xffc58a, 12); if ((i / 6 | 0) % 2 === (e > 0 ? 1 : 0)) { const [X, Z] = S.at(a[0], a[2]); S.lamps.push([X, a[1] - .2, Z]); } }
  }
}
/** Lane lines, and a low concrete wall where the roadway is narrower than the bridge. */
function lanes(S, walls = []) {
  const { K } = S, R = S.b.road, W = S.b.way, f = ([X, Z, y]) => { const a = X - S.ax, b = Z - S.az; return [a * S.dz - b * S.dx, y, a * S.dx + b * S.dz]; }; let c = 0;
  for (let i = 0; i < R.length - 1; i++) { const p = f(R[i]), q = f(R[i + 1]), t = R[i][4], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, nx = (q[2] - p[2]) / l, nz = -(q[0] - p[0]) / l, part = W.parts.find((x) => t < x.to), [a, b] = part.lanes, mid = (a + b) / 2, inn = a - part.lane / 2, out = b + part.lane / 2; c++;
    const strip = (u, w, y = .055, m = q) => { const v = (r, k) => [r[0] + nx * k, r[1] + y, r[2] + nz * k]; face(K, v(p, u - w), v(p, u + w), v(m, u + w), v(m, u - w), [0, 1, 0]); }; if (S.city.terrain(R[i][0], R[i][1]) > R[i][2] - .12) continue; K.paint(0xb9b8ae, .8); if (c % 2) for (const e of [-1, 1]) strip(e * mid, .06, .055, p.map((v, k) => lerp(v, q[k], .55))); for (const e of [-1, 1]) strip(e * out, .06); K.paint(0xb58a2a, .8); if (inn < 1) for (const e of [-.14, .14]) strip(e, .05); else for (const e of [-1, 1]) strip(e * inn, .06);
    for (const [t0, t1, u] of walls) if (t >= t0 && t < t1) for (const e of [-1, 1]) { K.paint(0x9b9a94, .9, 0, 0, STONE); const v = (r, k, y) => [r[0] + nx * k, r[1] + y, r[2] + nz * k]; for (const [k0, y0, k1, y1, n] of [[-.28, 0, -.1, .85, -1], [.28, 0, .1, .85, 1], [-.1, .85, .1, .85, 0]]) face(K, v(p, e * u + k0, y0), v(q, e * u + k0, y0), v(q, e * u + k1, y1), v(p, e * u + k1, y1), n ? [n * nx, .3, n * nz] : [0, 1, 0]); } }
}
/** Underside of a steel deck: floor beams, stringers and the plate they carry. */
function floor(S, t0, t1, w, o) {
  const { K, Y } = S, { every, deep, wide = .35, col, ribs = [], rib = .45, thick = .3, edge = 0 } = o, n = Math.max(1, Math.round((t1 - t0) / every)), L = (t1 - t0) / n, plate = Math.max(1, Math.round(9 / L));
  K.paint(col, .62, .25); for (let i = 0; i <= n; i++) { const z = t0 + i * L, y = Y(z) - thick, a = z - wide / 2, b = z + wide / 2; K.quad([-w, y - deep, a], [w, y - deep, a], [w, y - deep, b], [-w, y - deep, b]); K.quad([w, y - deep, a], [-w, y - deep, a], [-w, y, a], [w, y, a]); K.quad([-w, y - deep, b], [w, y - deep, b], [w, y, b], [-w, y, b]); }
  for (let i = 0; i < n; i += plate) { const a = t0 + i * L, b = t0 + Math.min(n, i + plate) * L, ya = Y(a), yb = Y(b); K.paint(col, .8, .1); K.quad([-w, ya - thick, a], [w, ya - thick, a], [w, yb - thick, b], [-w, yb - thick, b]);
    K.paint(col, .62, .25); for (const x of ribs) { const q = (e, y, z) => [x + e * rib * .32, y, z], da = ya - thick - rib, db = yb - thick - rib; K.quad(q(-1, da, a), q(1, da, a), q(1, db, b), q(-1, db, b)); K.quad(q(1, da, a), q(1, ya - thick, a), q(1, yb - thick, b), q(1, db, b)); K.quad(q(-1, db, b), q(-1, yb - thick, b), q(-1, ya - thick, a), q(-1, da, a)); }
    if (edge) for (const e of [-1, 1]) face(K, [e * w, ya - thick - edge, a], [e * w, yb - thick - edge, b], [e * w, yb + .25, b], [e * w, ya + .25, a], [e, 0, 0]); }
}
/** A long truss standing on edge: chords, posts and lacing. */
function truss(S, x, t0, t1, o) {
  const { K, Y } = S, { panel, lo, hi, chord, post, lace, col, cross = false, mid = false, every = 3 } = o, n = Math.max(1, Math.round((t1 - t0) / panel)), L = (t1 - t0) / n, z = (i) => t0 + i * L;
  K.paint(col, .58, .3); for (let i = 0; i < n; i += every) { const a = z(i), b = z(Math.min(n, i + every)); for (const h of mid ? [lo, (lo + hi) / 2, hi] : [lo, hi]) beam(K, [x, Y(a) + h, a], [x, Y(b) + h, b], chord * (mid && h > lo && h < hi ? .6 : 1), chord * (mid && h > lo && h < hi ? .6 : 1.15)); }
  for (let i = 0; i <= n; i++) { const a = z(i); if (post > .3) beam(K, [x, Y(a) + lo, a], [x, Y(a) + hi, a], post * .8, post); else S.rope([[x, Y(a) + lo, a], [x, Y(a) + hi, a]], post / 2, col); if (i === n) break; const b = z(i + 1), up = i % 2 === 0, d = (p, q) => lace > .34 ? beam(K, [x, Y(a) + p, a], [x, Y(b) + q, b], lace * .8, lace) : S.rope([[x, Y(a) + p, a], [x, Y(b) + q, b]], lace / 2, col); if (cross || up) d(lo, hi); if (cross || !up) d(hi, lo); }
}
/** Steel bents: columns where the streets leave room for them, with a girder across their heads. */
function bents(S, L, o) {
  const { K, Y } = S; for (const [t, X] of L) { if (!X.length) continue; const top = Y(t) - o.under, a = Math.min(...X), b = Math.max(...X); K.paint(o.col, .6, .3); beam(K, [a - 1.6, top - .55, t], [b + 1.6, top - .55, t], .7, 1.1);
    for (const x of X) { const g = S.ground(x, t); K.paint(0x9a958a, .9, 0, 0, STONE); taper(K, x, t, g - .6, g + .55, 1.9, 1.9, 1.7, 1.7); K.paint(o.col, .6, .3); const h = top - 1, s = o.size ?? .8; for (const e of [-1, 1]) K.box(s, h - g - .5, .1, x, g + .5, t + e * s * .42); K.box(.12, h - g - .5, s * .84, x, g + .5, t); K.box(s * 1.35, .22, s * 1.35, x, g + .55, t); S.solid(x - .8, x + .8, t - .8, t + .8, g + 60); }
    const xs = [...X].sort((p, q) => p - q); for (let i = 0; i < xs.length - 1; i++) if (xs[i + 1] - xs[i] < 13 && top - S.ground(xs[i], t) > 11) { const g = Math.max(S.ground(xs[i], t), S.ground(xs[i + 1], t)) + 6.2; S.rope([[xs[i], g, t], [xs[i + 1], top - 1, t]], .15, o.col); S.rope([[xs[i + 1], g, t], [xs[i], top - 1, t]], .15, o.col); S.rope([[xs[i], g, t], [xs[i + 1], g, t]], .15, o.col); } }
}
/** A great block of masonry that holds the cables down. */
function anchorage(S, z0, z1, w, top, o = {}) {
  const { K } = S, low = Math.min(S.ground(-w, z0), S.ground(w, z0), S.ground(-w, z1), S.ground(w, z1)) - 1, c = (z0 + z1) / 2, d = z1 - z0, col = o.col ?? PALE, H = top - low; K.paint(col, .86, 0, 0, STONE); taper(K, 0, c, low, low + 3.2, w * 2 + 1.6, d + 1.6, w * 2 + 1.2, d + 1.2);
  const A = (len, k) => { const L = [], p = len / k; for (let i = 0; i < k; i++) { const hw = Math.min(p * .33, H * .24); L.push({ c: -len / 2 + p * (i + .5), hw, rise: hw, spring: low + 3.2 + (H - 3.2) * .60 - hw * .3, base: low + 3.2 }); } return L; };
  for (const e of [-1, 1]) { arched(K, (s, y, q) => [e * (w - q), y, c + s], [e, 0, 0], -d / 2, d / 2, low + 3, top - 2.4, A(d, o.long ?? 3), 1.3, niche(K, 0x6c6254)); arched(K, (s, y, q) => [s, y, c + e * (d / 2 - q)], [0, 0, e], -w, w, low + 3, top - 2.4, A(w * 2, o.wide ?? 3), 1.3, niche(K, 0x6c6254)); }
  K.paint(col, .84, 0, 0, STONE); K.box(w * 2 + 1.8, 1.1, d + 1.8, 0, top - 2.4, c); K.box(w * 2 + .5, 1.3, d + .5, 0, top - 1.3, c); if (z1 < S.b.far) S.solid(-w - .7, w + .7, z0 - .7, z1 + .7, top + 40);
}
/** The main cables of a suspension bridge with everything that hangs from them. `X` are the places across the deck. */
function cables(S, X, o) {
  const { Y } = S, [ta, tb] = S.b.tower, { top, dip, r, col, back, foot, hang, every, to, ropeR = .045, low = 0 } = o, mid = (ta + tb) / 2, half = (tb - ta) / 2, k = (top - dip) / (half * half);
  const main = (t) => dip + k * (t - mid) ** 2, side = (t, a, b, ya, yb) => { const u = (t - a) / (b - a); return ya + (yb - ya) * u - (hang.side ? k : k * .1) * (t - a) * (b - t); }, F = [[back[0], ta, foot[0], top], [tb, back[1], top, foot[1]]];
  const c = rgb(col), thin = rgb(o.ropeCol ?? 0x8c8a84); for (const x of X) {
    const L = [], add = (a, b, f, n) => { for (let i = L.length ? 1 : 0; i <= n; i++) { const t = lerp(a, b, i / n); L.push([x, f(t), t]); } }; add(back[0], ta, (t) => side(t, ...F[0]), 22); add(ta, tb, main, 56); add(tb, back[1], (t) => side(t, ...F[1]), 22); S.rope(L, r, c, .5);
    const drop = (t, y) => { const b = Y(t) + to; if (y - b > .6) S.rope([[x, y, t], [x, b, t]], ropeR, thin); }; for (let t = ta + every; t < tb; t += every) drop(t, main(t)); if (hang.side) { for (let t = ta - every; t > back[0] + 4; t -= every) drop(t, side(t, ...F[0])); for (let t = tb + every; t < back[1] - 4; t += every) drop(t, side(t, ...F[1])); }
    if (o.stays) for (const T of [ta, tb]) for (const e of [-1, 1]) for (let i = 2; i <= o.stays; i++) { const t = T + e * i * 4.6; S.rope([[x, top - 1.2 - i * .06, T + e * 3], [x, Y(t) + to, t]], ropeR, thin); }
    if (o.beads && Math.abs(x) > low) { const step = 13.5; for (let t = back[0] + 6; t < back[1] - 6; t += step) S.light(x, (t < ta ? side(t, ...F[0]) : t > tb ? side(t, ...F[1]) : main(t)) + .5, t, .24, o.beads, 9); }
  }
}
/** Lamps along the edge of the deck. */
function deckLamps(S, t0, t1, x, y, col = 0xffc58a, every = 34) { const { K, Y } = S; for (let t = t0 + every / 2; t < t1; t += every) for (const e of [-1, 1]) { const b = Y(t) + (y > 6 ? y - 4 : 0); S.rope([[e * x, b, t], [e * x, Y(t) + y, t], [e * (x - 1.4), Y(t) + y + .5, t]], .07, 0x55595c); S.light(e * (x - 1.4), Y(t) + y + .35, t, .3, col, 12); } }
/** The way up is closed: striped barricades, a sign and a stretch of kerb behind them. */
function shut(S, t, w) { const { K } = S, n = Math.floor((w * 2 - 1) / 2.15); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 2.15, z = t + Math.sin(i * 7.3) * .12; K.push(x, S.ground(x, z) + .02, z, 0, Math.PI + Math.sin(i * 3.1) * .1); barricade(K); K.pop(); if (i === n >> 1 || n > 9 && (i === 2 || i === n - 3)) S.signs.push([x, S.ground(x, z) + .02, z - .30]); } S.solid(-w, w, t - .35, t + 1.4, S.ground(0, t) + 1.35); }
/** Lights under a low deck, so the street below is never pitch dark. */
function under(S, T, X, drop = 1.9) { const { K, Y } = S; for (const t of T) for (const x of X) { const y = Y(t) - drop; K.paint(0x3a3d40, .5, .4); K.box(.5, .16, .5, x, y, t); K.paint(0xffd9a0, .3, 0, -9); K.box(.36, .05, .36, x, y - .05, t, 't'); const [X_, Z_] = S.at(x, t); S.lamps.push([X_, y - .1, Z_]); } }

// ---------------------------------------------------------------------------------------------------------------- Brooklyn Bridge, 1883
function flag(K, y) { K.paint(0xb9b9b4, .35, .7); K.cyl(.09, .06, 9.5, 6, 0, y); const w = 5.6, h = 3, n = 5, X = (i) => i / n * w, Zq = (i) => Math.sin(i * 1.15) * .34 * i / n, dn = (i) => i / n * .55; for (let s = 0; s < 13; s++) for (let i = 0; i < n; i++) { const c = s < 7 && i < 2, y0 = y + 9.2 - h * (s + 1) / 13, y1 = y0 + h / 13; K.paint(c ? 0x23305c : s % 2 ? 0xe9e6df : 0x9c2430, .8); K.quad([X(i), y0 - dn(i), Zq(i)], [X(i + 1), y0 - dn(i + 1), Zq(i + 1)], [X(i + 1), y1 - dn(i + 1), Zq(i + 1)], [X(i), y1 - dn(i), Zq(i)], true); } }
function gothicTower(S, t) {
  const { K, Y } = S, y = Y(t), glow = -(y - 1) / 100, st = (w, d, a, b, w1, d1) => taper(K, 0, 0, a, b, w, d, w1, d1), H = 84; K.push(0, 0, t); K.paint(0x94897a, .88, 0, glow, STONE);
  st(47, 21, DEEP, 4.5, 46.4, 20.4); st(44, 18.4, 4.5, 24, 43.6, 18); st(43, 17.5, 24, y - 1.4, 42.8, 17.3); K.box(44.6, 1.5, 19, 0, y - 1.4, 0);
  for (const x of [-17, 0, 17]) { const w = x ? 6.4 : 4.4; taper(K, x, 0, 4.5, y - 1.4, w, 20.2, w, 19.2); }
  const hz = 7.7, hx = 21.1, A = [-7.75, 7.75].map((c) => ({ c, hw: 5.15, spring: 60.5, gothic: 2.1, base: y })); for (const e of [-1, 1]) { arched(K, (s, q, d) => [s * e, q, e * (hz - d)], [0, 0, e], -hx, hx, y, 77.5, A, hz); face(K, [e * hx, y, -hz], [e * hx, y, hz], [e * hx, 77.5, hz], [e * hx, 77.5, -hz], [e, 0, 0]);
    for (const a of A) { const L = curve(a), O = curve({ ...a, hw: a.hw + .95, gothic: 2.02 }); for (let k = 0; k < L.length - 1; k++) { const z = e * (hz + .28); face(K, [...L[k], z], [...L[k + 1], z], [...O[k + 1], z], [...O[k], z], [0, 0, e]); face(K, [...O[k], z], [...O[k + 1], z], [...O[k + 1], e * hz], [...O[k], e * hz], [O[k][0] - a.c, O[k][1] - a.spring, 0]); } }                  // the moulding round each arch
    for (const x of [-17, 0, 17]) { const w = x ? 5 : 3; K.push(x, 0, e * hz, 0, e > 0 ? 0 : Math.PI); K.box(w, 68 - y, 1.15, 0, y, .57); K.quad([-w / 2, 68, 1.15], [w / 2, 68, 1.15], [w / 2, 71, 0], [-w / 2, 71, 0]); for (const s of [-1, 1]) face(K, [s * w / 2, 68, 1.15], [s * w / 2, 68, 0], [s * w / 2, 71, 0], [s * w / 2, 71, 0], [s, 0, 0]); K.pop(); } }
  K.box(43.2, 1.1, 16.4, 0, 77.5, 0); K.box(44.8, 1.5, 18, 0, 78.6, 0); K.box(45.8, .9, 19, 0, 80.1, 0); K.box(42.6, H - 81, 16, 0, 81, 0); flag(K, H); K.pop(); S.light(0, H + 9.8, t, .35, 0xff3020, 14);
}
function brooklyn(S) {
  const { K, Y } = S, w = 13.2, tan = 0x8d785c, far = S.b.far, E = far; const [open, solid] = [[[-446, -391], [-335, -317], [-127, -75]], [[-496, -446], [-391, -335], [-317, -127], [-75, -39]]];
  for (const [a, b] of solid) viaduct(S, a, b, w, { ends: true, open: a === S.b.foot || a === -496 }); for (const [a, b] of open) { floor(S, a, b, w, { every: 2.6, deep: .75, col: tan, ribs: [-9, -4.5, 0, 4.5, 9], rib: .7, edge: 1.1 }); road(S, a, b, w); for (const e of [-1, 1]) truss(S, e * w, a, b, { panel: 4.4, lo: -.6, hi: 1.9, chord: .34, post: .2, lace: .16, col: tan, cross: true, every: 2 }); }
  under(S, [-432, -418, -404], [-7, 7]); under(S, [-326], [-7, 7]); under(S, [-116, -101, -86], [-8, 8]); anchorage(S, -39, 0, 18, Y(-10) + .1, { long: 2, wide: 2 }); anchorage(S, far, far + 39, 18, Y(far) + .1, { long: 2, wide: 2 });
  floor(S, 0, E, w + .5, { every: 2.35, deep: .8, wide: .22, col: tan, ribs: [-10.5, -7, -3.4, 3.4, 7, 10.5], rib: .55, edge: .6 }); road(S, 0, E, w);
  for (const e of [-1, 1]) { truss(S, e * w, 0, E, { panel: 4.7, lo: 0, hi: 5.2, chord: .36, post: .3, lace: .17, col: tan, cross: true }); truss(S, e * 3.7, 0, E, { panel: 4.7, lo: 0, hi: 5.2, chord: .36, post: .3, lace: .17, col: tan }); }
  for (let t = 4.7; t < E; t += 9.4) S.rope([[-w, Y(t) + 5.2, t], [w, Y(t) + 5.2, t]], .13, tan); { const n = 60; for (let i = 0; i < n; i++) { const a = E * i / n, b = E * (i + 1) / n, p = (x, y, z) => [x, Y(z) + y, z]; K.paint(0x7a6750, .9); K.quad(p(-2.4, 5.5, a), p(-2.4, 5.5, b), p(2.4, 5.5, b), p(2.4, 5.5, a)); K.quad(p(-2.4, 5.35, a), p(2.4, 5.35, a), p(2.4, 5.35, b), p(-2.4, 5.35, b)); } for (const e of [-1, 1]) for (const h of [6, 6.55]) S.rope(Array.from({ length: 61 }, (_, i) => [e * 2.4, Y(E * i / 60) + h, E * i / 60]), .035, tan); }
  for (const t of S.b.tower) gothicTower(S, t); cables(S, [-w - .1, -3.7, 3.7, w + .1], { top: 80.6, dip: Y(527) + 6.2, r: .21, col: 0x9a8668, back: [-12, far + 12], foot: [Y(-10) + 1, Y(far) + 1], hang: { side: true }, every: 2.35, to: 5.1, stays: 26, ropeCol: 0x9c9484, beads: 0xe8f2ff, low: 10 }); deckLamps(S, 0, E, w, 8.2);
  ramp(S, far + 39); lanes(S);
}

// ---------------------------------------------------------------------------------------------------------------- Manhattan Bridge, 1909
function blueTower(S, t, col) {
  const { K, Y } = S, y = Y(t), X = [-14.6, -6.1, 6.1, 14.6], T = 95; K.push(0, 0, t); K.paint(0x9c9587, .88, 0, 0, STONE); taper(K, 0, 0, DEEP, 5.5, 44, 19, 42.6, 17.8); K.box(43.4, 1, 18.6, 0, 5.5, 0);
  K.paint(col, .5, .3); for (const x of X) { taper(K, x, 0, 6.5, y - 2, 2.9, 8.2, 2.7, 6.2); taper(K, x, 0, y - 2, T, 2.7, 6.2, 2.3, 4.5); for (const e of [-1, 1]) taper(K, x, e * 2.9, 6.5, T - 4, 3.2, .5, 2.8, .5, true, x, e * 2.1); K.box(3.4, 1, 9, x, 6.5, 0); }
  const X_ = (a, b, y0, y1, n, th) => { for (let i = 0; i < n; i++) { const p = lerp(y0, y1, i / n), q = lerp(y0, y1, (i + 1) / n); for (const z of [-1.7, 1.7]) { beam(K, [a, p, z], [b, q, z], th, th * .8); beam(K, [b, p, z], [a, q, z], th, th * .8); } beam(K, [a, q, 0], [b, q, 0], 4, th * 1.2); } };
  for (const e of [-1, 1]) { X_(e * 6.1, e * 14.6, 9, y - 3, 3, .5); X_(e * 6.1, e * 14.6, y + 13, 84, 4, .45); } X_(-6.1, 6.1, 9, y - 3, 2, .7); X_(-6.1, 6.1, y + 19, 77, 2, .6);
  // portals: over the road and right at the top, each a plate with an arch cut into it
  for (const [y0, y1, hw, a, b] of [[y + 9, y + 15.5, 5.0, -6.1, 6.1], [80, 92, 4.6, -6.1, 6.1], [84, 92, 3.0, 6.1, 14.6], [84, 92, 3.0, -14.6, -6.1]]) for (const e of [-1, 1]) arched(K, (s, q, d) => [s, q, e * (1.9 - d)], [0, 0, e], a, b, y0, y1, [{ c: (a + b) / 2, hw, rise: Math.min(hw, (y1 - y0) * .72), spring: y0, n: 14 }], 1.9);
  K.box(34.5, 1.6, 6.4, 0, 92, 0); K.box(36.4, 1, 7.8, 0, 93.6, 0); K.box(34, 1.6, 6, 0, 94.6, 0); for (const x of X) { taper(K, x, 0, 96.2, 98.6, 3.6, 5, 2.4, 3.2); K.lathe([[0, 0], [.9, .1], [.55, .8], [1.25, 1.9], [1.5, 2.8], [1.25, 3.7], [.5, 4.4], [.12, 5.2], [0, 5.6]], 10, x, 98.6, 0); }
  K.pop(); for (const x of X) S.light(x, 104.6, t, .3, 0xff3020, 8);
}
/** The gate at Canal Street: a triumphal arch with a colonnade curving out on both sides. */
function gate(S) {
  const { K, Y } = S, col = 0xb5ad9d, z0 = -214.2, z1 = -206.9, zc = (z0 + z1) / 2, hz = (z1 - z0) / 2, g = S.ground(0, zc) - .3, H = 21.3, st = () => K.paint(col, .82, .66, -(g + .5) / 100, STONE); st();
  for (const e of [-1, 1]) { arched(K, (s, y, d) => [s * e, y, zc + e * (hz - d)], [0, 0, e], -12, 12, g, g + 17, [{ c: 0, hw: 6.1, rise: 6.1, spring: g + 6.4, n: 18 }], hz); face(K, [e * 12, g, z0], [e * 12, g, z1], [e * 12, g + 17, z1], [e * 12, g + 17, z0], [e, 0, 0]);
    for (const x of [-10.6, -7.4, 7.4, 10.6]) { K.push(0, 0, zc + e * (hz + .28)); K.box(1.5, 1.5, .9, x, g, 0); K.cyl(.52, .44, 9.4, 12, x, g + 1.5, e * .1); K.box(1.35, .7, .9, x, g + 10.9, 0); K.pop(); } K.box(24.6, 1.5, .8, 0, g + 11.6, zc + e * (hz + .3)); K.box(4.6, 3.4, .7, 0, g + 13, zc + e * (hz + .2)); K.box(1.7, 2.2, 1, 0, g + 11.6, zc + e * (hz + .45));
    S.solid(e * 6.2, e * 12.1, z0 - .3, z1 + .3, g + H); }
  K.box(25.6, .9, hz * 2 + 1.7, 0, g + 13.6, zc); K.box(24.2, 2.7, hz * 2 + .3, 0, g + 14.5, zc); K.box(26, 1, hz * 2 + 2, 0, g + 17.2, zc); K.box(22, H - 18.2, hz * 2 - .6, 0, g + 18.2, zc); K.box(23, .5, hz * 2, 0, g + H - .5, zc);
  for (const e of [-1, 1]) { // colonnade
    const L = [[13.6, -212.4], [16.6, -213.2], [19.2, -215.6], [21.6, -218.9], [23.4, -222.6], [24.6, -226.4], [25.4, -230.3], [25.9, -234.3], [26.1, -238.3], [26.1, -242.3]]; for (let i = 0; i < L.length; i++) { const [x, z] = L[i], y = S.ground(e * x, z) - .2; st(); if (i < L.length - 1) { const [u, v] = L[i + 1], a = Math.atan2(e * (u - x), v - z), l = Math.hypot(u - x, v - z); K.push(e * (x + u) / 2, y, (z + v) / 2, 0, a); K.box(2.9, .5, l + .5, 0, 0, 0); K.box(1.9, 1.3, l + .3, 0, 9.4, 0); K.box(2.6, .5, l + .55, 0, 10.7, 0); K.box(1.1, .9, l + .3, 0, 11.2, 0); K.box(1.5, .2, l + .4, 0, 12.1, 0); K.pop(); }
      const end = i === L.length - 1 || i === 0; for (const s of [-.62, .62]) { const [u, v] = L[Math.min(L.length - 1, i + 1)], [p, q] = L[Math.max(0, i - 1)], a = Math.atan2(e * (u - p), v - q), X = e * x + Math.cos(a) * s, Z = z - Math.sin(a) * s; if (end) continue; K.cyl(.66, .66, .3, 10, X, y + .5, Z); K.cyl(.5, .42, 8.1, 10, X, y + .8, Z); K.box(1.15, .5, 1.15, X, y + 8.9, Z); } if (end) { K.push(e * x, y, z); K.box(3, 12.6, 3, 0, 0, 0); K.box(3.5, .6, 3.5, 0, 12.6, 0); K.pop(); S.solid(e * x - 1.5, e * x + 1.5, z - 1.5, z + 1.5, y + 13); } else S.solid(e * x - .95, e * x + .95, z - .95, z + .95, y + 12); } }
}
function manhattan(S) {
  const { K, Y } = S, w = 18.3, blue = 0x4f7894, far = S.b.far, deep = { every: 6.1, deep: 1.1, wide: .4, col: blue, ribs: [-16, -12.4, -8.4, -4, 0, 4, 8.4, 12.4, 16], rib: .55 }, [a0, a1] = S.b.block;
  gate(S); viaduct(S, -205.5, -109, w, { bay: 9.6, col: 0xa39b8c, open: true }); bents(S, S.b.bents || [], { col: blue, under: 1.7, size: 1 });
  under(S, [-98, -84, -70], [-12, 0, 12], 2); under(S, [-26, -13], [-10, 10], 2); under(S, [52, 64], [-10, 10], 2); under(S, [135, 147], [-10, 10], 2);
  for (const [a, b] of [[-109, a0], [a1, far]]) { floor(S, a, b, w, deep); road(S, a, b, 6); for (const x of [-14.6, -6.1, 6.1, 14.6]) truss(S, x, a, b, { panel: 6.1, lo: -.5, hi: 6.7, chord: .62, post: .42, lace: .40, col: blue });
    const n = Math.round((b - a) / 12.2); for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const p = lerp(a, b, i / n), q = lerp(a, b, (i + 1) / n), v = (x, y, z) => [e * x, Y(z) + y, z]; K.paint(blue, .7, .2); face(K, v(5.8, 6.9, p), v(15.4, 6.9, p), v(15.4, 6.9, q), v(5.8, 6.9, q), [0, -1, 0]); face(K, v(15.4, 6.6, p), v(15.4, 6.6, q), v(15.4, 8.3, q), v(15.4, 8.3, p), [e, 0, 0]); K.paint(0x3d3e41, .93, 0, 0, ROAD); face(K, v(5.8, 7.2, p), v(15.4, 7.2, p), v(15.4, 7.2, q), v(5.8, 7.2, q), [0, 1, 0]); beam(K.paint(blue, .6, .3), v(5.8, 6.4, p), v(15.4, 6.4, p), .4, .7); for (const h of [.3, 1.3, 2.6]) S.rope([v(18.2, h, p), v(18.2, h, q)], .04, blue); S.rope([v(18.2, 0, p), v(18.2, 2.6, p)], .05, blue); } }
  anchorage(S, a0, a1, 24, Y(a0) - .5, { long: 4, wide: 3, col: 0x9d9687 }); road(S, a0, a1, w); for (const e of [-1, 1]) truss(S, e * 14.6, a0, a1, { panel: 6.1, lo: .2, hi: 6.7, chord: .62, post: .42, lace: .40, col: blue }); anchorage(S, far, far + 72, 24, Y(far) - .3, { long: 4, wide: 3, col: 0x9d9687 });
  for (const t of S.b.tower) blueTower(S, t, blue); cables(S, [-14.6, -6.1, 6.1, 14.6], { top: 97, dip: Y(780) + 8.4, r: .27, col: 0x587f99, back: [a1 - 6, far + 6], foot: [Y(a1) + 7, Y(far) + 7], hang: { side: true }, every: 6.1, to: 6.7, ropeR: .07, ropeCol: 0x6d8fa5, beads: 0xe8f2ff, low: 10 }); deckLamps(S, a1, far, 15.2, 12.6); deckLamps(S, -109, a0, 15.2, 12.6);
  ramp(S, far + 72, 0x9d9687); lanes(S, [[-206, -108, 6.2], [a0, a1, 6.2], [far, far + 72, 6.2]]);
}

// ---------------------------------------------------------------------------------------------------------------- Williamsburg Bridge, 1903
function steelTower(S, t, col) {
  const { K, Y } = S, y = Y(t), T = 98; K.push(0, 0, t); K.paint(0x9b9486, .88, 0, 0, STONE); for (const e of [-1, 1]) { taper(K, e * 13.6, 0, DEEP, 5.6, 21, 25, 19.4, 23.4); K.box(20.2, .9, 24.2, e * 13.6, 5.6, 0); }
  const at = (h) => { const k = h < y ? (h - 6.5) / (y - 6.5) : 1 + (h - y) / (T - y), q = (a, b, c) => k < 1 ? lerp(a, b, Math.sin(k * Math.PI / 2)) : lerp(b, c, k - 1); return [q(6.8, 8.6, 9.2), q(20.4, 15.6, 13.8), q(9.4, 6.6, 3.9)]; };          // inner and outer edge of a leg, half its length
  const H = []; for (let k = 0; k <= 4; k++) H.push(lerp(6.5, y - 3, k / 4)); for (let k = 1; k <= 7; k++) H.push(lerp(y - 3, T, k / 7)); K.paint(col, .56, .3);
  for (const e of [-1, 1]) for (let k = 0; k < H.length - 1; k++) { const [a, b, c] = at(H[k]), [a1, b1, c1] = at(H[k + 1]), p0 = H[k], p1 = H[k + 1], C = [[a, c], [b, c], [b, -c], [a, -c]], D = [[a1, c1], [b1, c1], [b1, -c1], [a1, -c1]]; for (let j = 0; j < 4; j++) { const i = (j + 1) % 4, v = (q, h) => [e * q[0], h, q[1]]; beam(K, v(C[j], p0), v(D[j], p1), 1.15, 1.15); beam(K, v(D[j], p1), v(D[i], p1), .55, .7); beam(K, v(C[j], p0), v(D[i], p1), .42, .5); beam(K, v(C[i], p0), v(D[j], p1), .42, .5); } }
  const across = (y0, y1, th) => { const [a, , c] = at(y0), [b, , d] = at(y1); for (const s of [-1, 1]) { beam(K, [-a, y0, s * c], [b, y1, s * d], th, th); beam(K, [a, y0, s * c], [-b, y1, s * d], th, th); beam(K, [-b, y1, s * d], [b, y1, s * d], th * 1.1, th * 1.3); } }; across(9, y - 4, .8); across(y + 14, y + 33, .75); across(y + 33, T - 6, .75);
  for (const s of [-1, 1]) arched(K, (q, h, d) => [q, h, s * (4.1 - d)], [0, 0, s], -9.2, 9.2, y + 8, y + 14.5, [{ c: 0, hw: 7.6, rise: 4.6, spring: y + 8, n: 14 }], .6);
  K.box(29.4, 2.2, 8.8, 0, T - 1, 0); K.box(31, .8, 10.2, 0, T + 1.2, 0); for (const e of [-1, 1]) { const n = 8; for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n, r = 2.9, p = (q, z) => [e * 11.5 - Math.cos(q) * r, T + 2 + Math.sin(q) * r, z]; K.quad(p(a, 4), p(a, -4), p(b, -4), p(b, 4)); for (const s of [-1, 1]) face(K, p(a, s * 4), p(b, s * 4), [e * 11.5, T + 2, s * 4], [e * 11.5, T + 2, s * 4], [0, 0, s]); } }
  K.pop(); for (const e of [-1, 1]) S.light(e * 11.5, T + 5.4, t, .3, 0xff3020, 10);
}
function williamsburg(S) {
  const { K, Y } = S, w = 18, grey = 0x7b8388, rose = 0x8d5148, far = S.b.far, [a0, a1] = S.b.block, X = 11; viaduct(S, S.b.way.start, -499, w, { bay: 10, col: 0x99948a, open: true });
  floor(S, -499, a0, w, { every: 5.2, deep: 1.1, wide: .4, col: grey, ribs: [-14.6, -10.6, -6.4, -2.2, 2.2, 6.4, 10.6, 14.6], rib: .7, edge: 1.5 }); road(S, -499, a0, w); for (const e of [-1, 1]) for (const h of [.5, 1.1, 1.9]) S.rope(Array.from({ length: 50 }, (_, i) => { const t = lerp(-499, a0, i / 49); return [e * (w - .1), Y(t) + h, t]; }), .05, rose); bents(S, S.b.bents || [], { col: grey, under: 1.5, size: .85 });
  under(S, [-490.5], [-10, 10], 1.7); under(S, [-410], [-10, 0, 10], 1.7); under(S, [-338], [-10, 10], 1.7); under(S, [-262], [-10, 10], 1.7); under(S, [-185], [-10, 10], 1.7);
  anchorage(S, a0, a1, 19, Y(a0) - .3, { long: 2, wide: 2, col: 0x98938a }); road(S, a0, a1, w); anchorage(S, far, far + 37, 19, Y(far) - .3, { long: 2, wide: 2, col: 0x98938a });
  floor(S, a1, far, w, { every: 6.1, deep: 1.3, wide: .45, col: grey, ribs: [-15, -8, -4.6, -1.6, 1.6, 4.6, 8, 15], rib: .6, edge: .8 }); road(S, a1, far, w);
  for (const e of [-1, 1]) { truss(S, e * X, a1, far, { panel: 6.1, lo: -1.6, hi: 10.4, chord: .85, post: .45, lace: .38, col: grey, cross: true, mid: true }); for (let t = a1 + 6.1; t < far; t += 6.1) { S.rope([[e * X, Y(t) + 5, t], [e * w, Y(t) + .4, t]], .13, grey); S.rope([[e * (w - .1), Y(t), t], [e * (w - .1), Y(t) + 2.3, t]], .05, rose); } for (const h of [.6, 1.4, 2.3]) S.rope(Array.from({ length: 70 }, (_, i) => { const t = lerp(a1, far, i / 69); return [e * (w - .1), Y(t) + h, t]; }), .05, rose); }
  for (let t = a1 + 6.1; t < far; t += 12.2) beam(K.paint(grey, .6, .3), [-X, Y(t) + 10.4, t], [X, Y(t) + 10.4, t], .4, .6);
  for (const e of [-1, 1]) for (const t of [262, S.b.tower[1] + 93]) { const g = S.ground(e * X, t), top = Y(t) - 2.4; K.paint(0x98938a, .9, 0, 0, STONE); taper(K, e * X, t, g - 2, g + 1, 5, 9, 4.6, 8.6); K.paint(grey, .58, .3); for (const z of [-3, 3]) beam(K, [e * X, g + 1, t + z], [e * X, top, t + z * .7], .9, .9); for (let i = 0; i < 3; i++) { const p = lerp(g + 1, top, i / 3), q = lerp(g + 1, top, (i + 1) / 3), a = 3 - i * .3, b = 2.7 - i * .3; beam(K, [e * X, p, t - a], [e * X, q, t + b], .35); beam(K, [e * X, p, t + a], [e * X, q, t - b], .35); beam(K, [e * X, q, t - b], [e * X, q, t + b], .4); } if (t < 300) S.solid(e * X - 2.6, e * X + 2.6, t - 4.6, t + 4.6, g + 40); }          // trestles that carry the side spans
  for (const t of S.b.tower) steelTower(S, t, grey); cables(S, [-13, -9.8, 9.8, 13], { top: 100.6, dip: Y(599) + 2.5, r: .24, col: 0x8a9094, back: [a0 + 12, far + 25], foot: [Y(a0) + 1, Y(far) + 1], hang: { side: false }, every: 6.1, to: .2, ropeR: .07, ropeCol: 0x8a9094, beads: 0xe8f2ff, low: 12 }); deckLamps(S, a1, far, w - .4, 8); deckLamps(S, -499, a0, w - .4, 8);
  ramp(S, far + 37, 0x98938a); lanes(S, [[S.b.way.start, far + 37, 8.75]]);
}

// ---------------------------------------------------------------------------------------------------------------- Queensboro Bridge, 1909
function queensboro(S) {
  const { K, Y } = S, w = 15.2, X = 9.3, col = 0x8b7a62, far = S.b.far, T = S.b.tower, TOP = 97; viaduct(S, S.b.foot, -122, w, { bay: 9.4, col: 0xa1988a }); shut(S, S.b.foot - .8, w - .5); viaduct(S, -94, -.5, w, { bay: 11.6, col: 0xa1988a });
  floor(S, -122, -94, w, { every: 3, deep: 1, col, ribs: [-11, -6, 0, 6, 11], rib: .8, edge: 1.6 }); road(S, -122, -94, w); for (const e of [-1, 1]) for (const h of [.5, 1.2]) S.rope([[e * w, Y(-122) + h, -122], [e * w, Y(-94) + h, -94]], .06, col); under(S, [-116, -100], [-10, 0, 10], 2);
  // height of the upper chord: peaks at the towers, dips in between
  const S_ = [0, ...T, far], arm = (t) => { let i = 0; while (i < S_.length - 2 && t > S_[i + 1]) i++; const a = S_[i], b = S_[i + 1], u = (t - a) / (b - a); if (i === 0) return lerp(Y(0) + 9.5, TOP, Math.pow(u, 1.55)); if (i === S_.length - 2) return lerp(TOP, Y(far) + 9.5, 1 - Math.pow(1 - u, 1.55)); const low = Y((a + b) / 2) + (b - a > 250 ? 14.5 : 22); return low + (TOP - low) * Math.pow(Math.abs(2 * u - 1), 1.75); };
  floor(S, 0, far, w, { every: 7.3, deep: 1.35, wide: .5, col, ribs: [-13.6, -7.4, -3.7, 0, 3.7, 7.4, 13.6], rib: .7, edge: .7 }); road(S, 0, far, w);
  for (let i = 0; i < S_.length - 1; i++) { const a = S_[i], b = S_[i + 1], n = Math.max(4, Math.round((b - a) / 15 / 2) * 2), z = (k) => lerp(a, b, k / n); for (let k = 0; k < n; k++) { const p = z(k), q = z(k + 1), hp = arm(p), hq = arm(q), lp = Y(p) - 1.6, lq = Y(q) - 1.6, left = k < n / 2 !== (i === 0), mid = i > 0 && i < S_.length - 2; const down = i === 0 ? false : i === S_.length - 2 ? true : k < n / 2; K.paint(col, .6, .28);
    for (const e of [-1, 1]) { const x = e * X; beam(K, [x, hp, p], [x, hq, q], 1.05, 1.25); beam(K, [x, lp, p], [x, lq, q], 1.0, 1.3); beam(K, [x, lq, q], [x, hq, q], .62, .8); if (down) beam(K, [x, hp, p], [x, lq, q], .6, .75); else beam(K, [x, lp, p], [x, hq, q], .6, .75); const H = Math.min(hp - lp, hq - lq); if (H > 26) { const y = (u, l, h) => l + (h - l) * u; S.rope([[x, y(.5, lp, hp), p], [x, y(.5, lq, hq), q]], .2, col); S.rope(down ? [[x, lp, p], [x, y(.5, (lp + lq) / 2, (hp + hq) / 2), (p + q) / 2]] : [[x, lq, q], [x, y(.5, (lp + lq) / 2, (hp + hq) / 2), (p + q) / 2]], .2, col); } }
    beam(K, [-X, hq, q], [X, hq, q], .5, .7); S.rope([[-X, hp, p], [X, hq, q]], .16, col); S.rope([[X, hp, p], [-X, hq, q]], .16, col); if (hq - Y(q) > 24) { const y = Y(q) + 15; beam(K, [-X, y, q], [X, y, q], .45, .9); S.rope([[-X, y, q], [0, y + 7, q], [X, y, q]], .2, col); } } }
  { const n = Math.round(far / 14.6); for (let i = 0; i < n; i++) { const p = far * i / n, q = far * (i + 1) / n, v = (x, y, z) => [x, Y(z) + y, z]; K.paint(col, .75, .15); K.quad(v(-X, 6.5, p), v(X, 6.5, p), v(X, 6.5, q), v(-X, 6.5, q)); K.paint(0x3d3e41, .93, 0, 0, ROAD); K.quad(v(-X, 6.9, q), v(X, 6.9, q), v(X, 6.9, p), v(-X, 6.9, p)); K.paint(col, .6, .28); for (const e of [-1, 1]) { face(K, v(e * (X + .55), 6, p), v(e * (X + .55), 6, q), v(e * (X + .55), 7.9, q), v(e * (X + .55), 7.9, p), [e, 0, 0]); for (const h of [.5, 1.2]) S.rope([v(e * w, h, p), v(e * w, h, q)], .06, col); } beam(K, v(-X, 6.1, p), v(X, 6.1, p), .45, .8); } }
  for (const t of T) { // stone piers with an arch between their shafts, steel towers with spires on top
    const wet = t > 170 && !(t > 490 && t < 712), g = wet ? DEEP : S.ground(0, t) - .8, y = Y(t) - 2.4; K.push(0, 0, t); K.paint(0xa39886, .86, 0, 0, STONE); taper(K, 0, 0, g, g + 4, 34, 16, 32.6, 14.8); for (const e of [-1, 1]) arched(K, (s, h, d) => [s * e, h, e * (5.6 - d)], [0, 0, e], -14.6, 14.6, g + 4, y - 1.6, [{ c: 0, hw: 5.2, rise: 5.2, spring: y - 9.5, base: g + 4 }], 5.6); for (const e of [-1, 1]) face(K, [e * 14.6, g + 4, -5.6], [e * 14.6, g + 4, 5.6], [e * 14.6, y - 1.6, 5.6], [e * 14.6, y - 1.6, -5.6], [e, 0, 0]); K.box(31, 1.6, 13, 0, y - 1.6, 0); if (!wet && t < 200) S.solid(-17, 17, t - 8, t + 8, g + 30);
    K.paint(col, .58, .3); const H = [y, y + 16, y + 32, y + 46, TOP]; for (const e of [-1, 1]) for (let k = 0; k < 4; k++) { const a = lerp(4.6, 1.5, k / 4), b = lerp(4.6, 1.5, (k + 1) / 4); for (const s of [-1, 1]) beam(K, [e * X, H[k], s * a], [e * X, H[k + 1], s * b], 1.5, 1.3); beam(K, [e * X, H[k], a], [e * X, H[k + 1], -b], .5, .6); beam(K, [e * X, H[k], -a], [e * X, H[k + 1], b], .5, .6); beam(K, [e * X, H[k + 1], -b], [e * X, H[k + 1], b], .8, 1); }
    for (let k = 1; k < 4; k++) { const a = H[k], b = H[k + 1]; beam(K, [-X, a, 0], [X, a, 0], 1.6, 1.3); beam(K, [-X, a, 0], [X, b, 0], .55, .7); beam(K, [X, a, 0], [-X, b, 0], .55, .7); } K.box(22, 1.4, 4.4, 0, TOP - .4, 0);
    for (const e of [-1, 1]) for (const s of [-1.3, 1.3]) { taper(K, e * X, s, TOP + 1, TOP + 3.4, 1.7, 1.7, 1.3, 1.3); K.lathe([[.95, 0], [.95, .3], [.6, .6], [.55, 1.8], [.85, 2.1], [.42, 3], [.3, 5.6], [.05, 8], [0, 8.1]], 8, e * X, TOP + 3.4, s); } K.pop(); for (const e of [-1, 1]) S.light(e * X, TOP + 11.8, t, .3, 0xff3020, 8);
  }
  for (const e of [-1, 1]) for (let t = 8; t < far; t += 15) S.light(e * (X + .6), arm(t) + 1, t, .24, 0xe8f2ff, 8); deckLamps(S, 0, far, w - .4, 5.4); viaduct(S, far, 1600, w, { low: SHORE - 1, bay: 26, plain: true, first: false });
}

// ---------------------------------------------------------------------------------------------------------------- materials
export function solidMaterial(noise) {
  return lit(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), (s) => {
    s.uniforms.tN = { value: noise }; s.vertexShader = 'attribute vec3 aC; attribute vec4 aM; varying vec3 vC, vN_; varying vec4 vM;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vC = aC; vM = aM; vN_ = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vC, vN_; varying vec4 vM; uniform sampler2D tN; float joint_ = 0.0;`)
      .replace('#include <color_fragment>', `
      vec3 cc = vC; { float up_ = abs(vN_.y); vec2 q = up_ > 0.7 ? vWPos.xz : vec2(dot(vWPos.xz, normalize(vec2(-vN_.z, vN_.x) + 1e-5)), vWPos.y); float px = max(length(dFdx(vWPos)), length(dFdy(vWPos)));
        vec4 n1 = texture2D(tN, q * vec2(0.021, 0.013)), n2 = texture2D(tN, q * vec2(0.17, 0.045) + 0.3);
        if (vM.w > 1.5 && vM.w < 3.5) {                       // blocks laid in courses, or bricks
          vec2 b = vM.w > 2.5 ? vec2(0.42, 0.14) : vec2(1.62, 0.76); vec2 g = q / b; float row = floor(g.y); g.x += 0.5 * mod(row, 2.0) + 0.13 * sin(row * 5.1); vec2 f = fract(g), e = min(f, 1.0 - f) * b;
          float h = fract(sin(dot(vec2(floor(g.x), row), vec2(127.1, 311.7))) * 43758.5453), w = vM.w > 2.5 ? 0.007 : 0.016, near = 1.0 - smoothstep(b.y * 0.22, b.y * 0.8, px); joint_ = (1.0 - smoothstep(w, w + max(px, 0.006), min(e.x, e.y))) * near;
          cc *= mix(1.0, 0.80 + 0.40 * h, near * 0.85) * (0.82 + 0.36 * n2.g); cc = mix(cc, cc * vec3(0.50, 0.48, 0.46), joint_ * 0.8); }
        float run = smoothstep(0.42, 0.86, texture2D(tN, vec2(q.x * 0.31, q.y * 0.016)).b); cc *= 0.80 + 0.34 * n1.r; cc = mix(cc, cc * (vM.w < 1.0 ? vec3(0.62, 0.50, 0.42) : vec3(0.55, 0.53, 0.51)), run * (up_ > 0.7 ? 0.2 : 0.42)); }          // rust and soot run down the faces
      diffuseColor.rgb = cc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vM.x + 0.1 * joint_, 0.05, 1.0) * (1.0 - 0.35 * uWet);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.w > 1.5 ? 0.0 : vM.y;')
      .replace('#include <emissivemap_fragment>', `
      if (vM.w > 1.5) { float h_ = vWPos.y + vM.z * 100.0; if (vM.z < 0.0 && h_ > 0.0) totalEmissiveRadiance += cc * vec3(1.0, 0.80, 0.56) * uNight * 1.15 * (1.0 - vM.y) * exp(-h_ * 0.042) * (0.55 + 0.45 * abs(vN_.z + vN_.x)); }           // floodlights at the foot of a tower; stone is never metal, so that number says how far to turn them down
      else totalEmissiveRadiance += cc * (vM.z < 0.0 ? -vM.z * uNight : vM.z);`);
  }, 'bridge');
}
function ropeMaterial(px) {
  return lit(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }), (s) => {
    s.uniforms.uPxl = px; s.vertexShader = 'attribute vec3 aDir, aC, aS; uniform float uPxl; varying vec3 vC; varying vec2 vR;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 eye_ = cameraPosition - position, sd_ = normalize(cross(aDir, eye_) + vec3(1e-5, 0.0, 0.0)), fr_ = normalize(cross(sd_, aDir)); float far_ = max(-(viewMatrix * vec4(position, 1.0)).z, 0.2), rr_ = max(aS.y, far_ * uPxl * 0.6);
        vec3 objectNormal = normalize(fr_ + sd_ * aS.x * 0.9);\n#ifdef USE_TANGENT\n vec3 objectTangent = vec3(tangent.xyz);\n#endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position + sd_ * aS.x * rr_; vC = aC; vR = vec2(min(1.0, aS.y / rr_), aS.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vC; varying vec2 vR;').replace('#include <color_fragment>', 'diffuseColor = vec4(vC, vR.x);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vR.y * (1.0 - 0.35 * uWet);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.25;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;');
  }, 'rope');
}
function beadMaterial(px) {
  return thru(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPxl: px, uNight: U.uNight, uHazeD: U.uHazeD },
    vertexShader: 'attribute vec2 aK; attribute vec4 aC; uniform float uPxl, uNight, uHazeD; varying vec2 q; varying vec3 c; void main(){ vec4 v = viewMatrix * vec4(position, 1.0); float r = max(aC.a, -v.z * uPxl * 1.15), k = aC.a / r; q = aK; c = aC.rgb * k * k * uNight * exp(v.z * uHazeD * 1.4); v.xy += aK * r; v.z += 0.6; gl_Position = projectionMatrix * v; if (uNight < 0.02) gl_Position = vec4(0.0, 0.0, -9.0, 1.0); }',
    fragmentShader: 'varying vec2 q; varying vec3 c; void main(){ float a = max(0.0, 1.0 - dot(q, q)); if (a <= 0.0) discard; gl_FragColor = vec4(c * a * (0.6 + 0.4 * a), 0.0); }' }), THREE.OneFactor, THREE.OneFactor);
}

const MAKE = { brooklyn, manhattan, williamsburg, queensboro };
export class Bridges {
  constructor(view, city, data, net) {
    const near = net.edges.filter((e) => !e.br).map((e) => { const p = e.p, n = p.length / 2; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += p[i * 2] / n; z += p[i * 2 + 1] / n; } return { p, x, z, r: e.len, w: Math.max(e.hl, e.hr) }; });
    this.v = view; this.px = { value: .001 }; const root = this.root = new THREE.Group(), stone = solidMaterial(view.noise), rope = ropeMaterial(this.px), bead = beadMaterial(this.px), sp = [], su = [], si = [], sn = []; this.lamps = []; this.rects = {};
    for (const [name, build] of Object.entries(MAKE)) {
      const S = new Work(data[name], city); S.streets = near; build(S);
      root.add(blocks(S.K.geometry(), 256, (g) => { const m = new THREE.Mesh(g, stone); m.castShadow = true; m.renderOrder = 7; m.layers.enable(1); m.layers.enable(2); return m; }));
      const geo = (A, idx) => { const g = new THREE.BufferGeometry(); for (const [n, a, k] of A) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); g.computeBoundingSphere(); return settle(g); }, add = (g, m, o) => { const q = new THREE.Mesh(g, m); q.renderOrder = o; q.matrixAutoUpdate = false; root.add(q); };
      const r = S.r, l = S.l; add(geo([['position', r.p, 3], ['aDir', r.d, 3], ['aS', r.s, 3], ['aC', r.c, 3]], r.i), rope, 40); if (l.p.length) add(geo([['position', l.p, 3], ['aK', l.k, 2], ['aC', l.c, 4]], l.i), bead, 60);
      const R = this.rects[name] = [1e9, -1e9, 1e9, -1e9]; for (const q of S.solids) { city.block(q); R[0] = Math.min(R[0], q.x); R[1] = Math.max(R[1], q.x); R[2] = Math.min(R[2], q.z); R[3] = Math.max(R[3], q.z); } this.lamps.push(...S.lamps);
      for (const [x, y, z] of S.signs) { const o = sp.length / 3; for (const [a, b] of [[.61, 1], [-.61, 1], [-.61, 1.76], [.61, 1.76]]) { const [X, Z] = S.at(x + a, z); sp.push(X, y + b, Z); sn.push(-S.dx, 0, -S.dz); } su.push(0, 0, 1, 0, 1, 1, 0, 1); si.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); g.setIndex(si); root.add(new THREE.Mesh(g, lit(new THREE.MeshStandardMaterial({ map: closedSign(), roughness: .45, side: THREE.DoubleSide }), null, 'hoard2')));
    view.scene.add(root); this.city = city;
  }
  /** People keep to the part of a pavement that columns and walls leave free. Where nothing is left, they use the other side of the street. */
  walks(net) {
    const at = this.city.blockAt, o = {}, cell = (x, z) => at.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)), hit = (x, z) => { const L = cell(x, z); if (L) for (const q of L) { const dx = x - q.x, dz = z - q.z; if (Math.abs(dx * q.ux + dz * q.uz) < q.a + .42 && Math.abs(dx * q.vx + dz * q.vz) < q.b + .42) return true; } return false; }; let n = 0;
    const box = Object.values(this.rects); for (const E of net.edges) for (const sd of [1, -1]) {
      const m = E.p.length >> 2 << 1, X = E.p[m], Z = E.p[m + 1]; if (!box.some((r) => X > r[0] - 200 && X < r[1] + 200 && Z > r[2] - 200 && Z < r[3] + 200)) continue;
      const w = sd > 0 ? E.sr : E.sl, k = (sd > 0 ? E.hr : E.hl); if (!(w > 1.3) || E.inner) continue; let some = false; for (let s = 0; s <= E.len && !some; s += 14) { net.on(E, s, o); some = !!cell(o.x - o.dz * sd * k, o.z + o.dx * sd * k); } if (!some) continue;
      const N = Math.floor((w - .4 - .5) / .2) + 1, bad = new Uint8Array(N); let any = false; for (let s = E.ta; s <= E.len - E.tb; s += .5) { net.on(E, s, o); for (let j = 0; j < N; j++) if (!bad[j] && hit(o.x - o.dz * sd * (k + .5 + j * .2), o.z + o.dx * sd * (k + .5 + j * .2))) { bad[j] = 1; any = true; } } if (!any) continue;
      let lo = 0, len = 0; for (let j = 0, r = 0; j < N; j++) { r = bad[j] ? 0 : r + 1; if (r > len) { len = r; lo = j - r + 1; } } n++; if (!len) { if (sd > 0) E.sr = 0; else E.sl = 0; continue; }
      const a = .5 + lo * .2, b = a + (len - 1) * .2, c = Math.min(1.6, w * .42); E[sd > 0 ? 'wr' : 'wl'] = b > c ? [Math.max(a, c), b] : [a, b];
    }
    return n;
  }
  /** Size of a pixel one metre away: thin things never get thinner than that. */
  update() { const v = this.v; this.px.value = 2 / (v.camera.projectionMatrix.elements[5] * Math.max(300, v.H * (v.scale || 1))); }
}
