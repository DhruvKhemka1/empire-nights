// Doors that open. A car's skin is one piece, so each door is cut out of it along its shut lines, given an inner side and edges,
// and hung on a hinge. The vertex shader swings it, so an open door costs no extra draw call.
import { pad } from './build.js';
import { AH, Y0, Y1, BLANK } from './carbody.js';

const lerp = (a, b, t) => a + (b - a) * t, SIDE = (Y0 - 1) / AH, GLASSY = (Y1 + .4) / AH, TOP = (Y1 - .955 * 160) / AH;
/** Split a convex piece along a line: [the part where f >= 0, the rest]. A corner is [x, y, z, nx, ny, nz, u, v, index or -1]. */
function cut(P, f) {
  const a = [], b = [], d = P.map((p) => { const v = f(p); return Math.abs(v) < 1e-5 ? 0 : v; }); for (let i = 0; i < P.length; i++) {
    const j = (i + 1) % P.length, p = d[i], q = d[j]; if (p >= 0) a.push(P[i]); if (p <= 0) b.push(P[i]);
    if (p * q < 0) { const t = p / (p - q), X = []; for (let k = 0; k < 8; k++) X.push(P[i][k] + (P[j][k] - P[i][k]) * t); X.push(-1); a.push(X); b.push(X); }
  } return [a.length > 2 && d.some((v) => v > 0) ? a : null, b.length > 2 && d.some((v) => v < 0) ? b : null];
}
const dense = (P, s = .05) => { const o = [P[0]]; for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, d] = P[i], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / s)); for (let k = 1; k <= n; k++) o.push([lerp(a, c, k / n), lerp(b, d, k / n)]); } return o; };

/** Cut the doors out of a finished car. Part numbers: 1 front left, 2 front right, 3 rear left, 4 rear right. */
export function hang(c, TAG) {
  const { K, GL, S, M, layer } = c; if (!S.doorsAt) return; const { ys, g, ra, sill, Xt, Y, surf, w2 } = M, y0 = sill + .075, base = (z) => ys(z) - .02, top = (z) => lerp(base(z), Y(Xt, Math.min(z, g.b0)), .955);
  const D = S.doorsAt.slice(0, 2).map(([z0, z1, arch], i) => {
    const a = Math.min(g.a0 + .015, z0), ya = base(a), b = g.b0 + .015, yb = top(g.b0), r0 = S.dloR[0] - .05, r1 = S.dloR[1] - .05, yr = base(r0), yt = top(r1), mid = [(z0 + z1) / 2, (y0 + ys((z0 + z1) / 2)) / 2];
    const line = (P, Q) => { const f = (z, y) => (Q[0] - P[0]) * (y - P[1]) - (Q[1] - P[1]) * (z - P[0]), k = f(...mid) > 0 ? 1 : -1; return (p) => k * f(p[2], p[1]); }, A = [z1 + ra * .9, y0], B = [z1 + .06, y0 + .20], C = [z1, y0 + .44];
    const lower = [(p) => z0 - p[2], (p) => p[2] - z1, (p) => p[1] - y0], upper = [i ? (p) => z0 - p[2] : (p) => lerp(a, b, (p[1] - ya) / (yb - ya)) - p[2], (p) => p[2] - z1, (p) => p[2] - lerp(r0, r1, (p[1] - yr) / (yt - yr)), (p) => p[7] - TOP]; if (arch) lower.push(line(A, B), line(B, C));
    const low = dense([[z0, ys(z0)], [z0, y0], ...(arch ? [A, B, C] : [[z1, y0]]), [z1, ys(z1)]]), zt = Math.max(z1, r1), up = dense([...(i ? [[z0, base(z0)], [z0, top(z0)]] : [[a, ya], [b, yb]]), [lerp(i ? z0 : b, zt, .5), top(lerp(i ? z0 : b, zt, .5))], [zt, top(zt)], ...(r1 > z1 ? [[z1, lerp(yr, yt, Math.min(1, Math.max(0, (z1 - r0) / (r1 - r0))))]] : []), [z1, base(z1)]]);
    return { z0, z1, lower, upper, low, up, mid, mu: [(Math.min(a, z0) + zt) / 2, (ya + yb) / 2], hx: surf(z0, sill + .45) - .05, hz: z0 - .02 };
  });
  /** Take the doors out of one mesh; returns what belongs to each. */
  const carve = (k, parts) => {
    const n = k.p.length / 3, I = k.i, out = [], got = [, [], [], [], []], P = k.p, N = k.n, U = k.s, skin = (v) => U[v * 4 + 3] === TAG.PAINT && !(Math.abs(U[v * 4] - BLANK[0]) < 1e-6 && Math.abs(U[v * 4 + 1] - BLANK[1]) < 1e-6), V = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2], N[v * 3], N[v * 3 + 1], N[v * 3 + 2], U[v * 4], U[v * 4 + 1], v]; k.h = new Array(n * 3).fill(0);
    const up = new Int32Array(n).map((_, i) => i), find = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; }, loose = []; for (let t = 0; t < I.length; t += 3) { const a = I[t]; if (skin(a)) continue; loose.push(t); const r = find(a); up[find(I[t + 1])] = r; up[find(I[t + 2])] = r; }
    const seen = new Set(), box = new Map(); for (const t of loose) for (let q = 0; q < 3; q++) { const v = I[t + q]; if (seen.has(v)) continue; seen.add(v); const r = find(v); let b = box.get(r); if (!b) box.set(r, (b = { x: 0, y: 0, z: 0, n: 0, lo: 9, hi: -9, w: 0 })); b.x += P[v * 3]; b.y += P[v * 3 + 1]; b.z += P[v * 3 + 2]; b.n++; b.lo = Math.min(b.lo, P[v * 3]); b.hi = Math.max(b.hi, P[v * 3]); if (k.wells && v >= k.wells[0] && v < k.wells[1]) b.w = 1; }
    for (const b of box.values()) { const x = b.x / b.n, y = b.y / b.n, z = b.z / b.n, i = D.findIndex((d) => z < d.z0 && z > d.z1); b.part = parts && !b.w && i >= 0 && b.lo * b.hi > 0 && Math.abs(x) > w2 * .72 && y > y0 && y < S.H - .12 ? i * 2 + (x > 0 ? 1 : 2) : 0; }
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t]; if (!skin(a)) { const b = box.get(find(a)); if (b.part) got[b.part].push({ whole: [a, I[t + 1], I[t + 2]] }); else out.push(a, I[t + 1], I[t + 2]); continue; }
      const T = [V(a), V(I[t + 1]), V(I[t + 2])], v = (T[0][7] + T[1][7] + T[2][7]) / 3, x = T[0][0] + T[1][0] + T[2][0]; if (v > GLASSY || Math.abs(x) < 1e-6) { out.push(a, I[t + 1], I[t + 2]); continue; }
      const low = v < SIDE; let list = [T], hit = false; D.forEach((d, i) => { const F = low ? d.lower : d.upper; if (F.some((f) => T.every((p) => f(p) <= 1e-5))) return; const next = []; for (const P0 of list) { let cur = P0; for (const f of F) { const [q, r] = cut(cur, f); if (r) next.push(r); cur = q; if (!cur) break; } if (cur) { got[i * 2 + (x > 0 ? 1 : 2)].push({ poly: cur, low }); hit = true; } } list = next; });
      if (!hit) { out.push(a, I[t + 1], I[t + 2]); continue; } for (const q of list) fan(k, out, q, 0, 0, 0, 0, null);
    } k.i = out; return got;
  };
  const put = (k, p, dx, hx, hz, part) => { k.p.push(p[0] + dx, p[1], p[2]); k.n.push(p[3], p[4], p[5]); k.c.push(1, 1, 1); k.s.push(p[6], p[7], layer, TAG.PAINT); k.h.push(hx, hz, part); return k.p.length / 3 - 1; };
  const fan = (k, out, P, dx, hx, hz, part, memo) => { const id = P.map((p) => { if (p[8] < 0) return put(k, p, dx, hx, hz, part); if (!part) return p[8]; let q = memo.get(p[8]); if (q === undefined) memo.set(p[8], (q = put(k, p, dx, hx, hz, part))); return q; }); for (let i = 1; i < id.length - 1; i++) out.push(id[0], id[i], id[i + 1]); };
  const body = carve(K, true), glass = carve(GL, false), rest = (hx, hz, part) => { while (K.h.length < K.p.length) K.h.push(hx, hz, part); }, coat = () => { K.col = [1, 1, 1]; K.mat = [...BLANK, layer, TAG.PAINT]; };
  /** A band along the edge of an opening, turned inwards from the skin. */
  const band = (P, s, depth, m, away, from = 0) => { for (let i = 0; i + 1 < P.length; i++) { const [za, ya] = P[i], [zb, yb] = P[i + 1]; if ([-1, 1].some((e) => Math.hypot((za + zb) / 2 - e * S.wb / 2, (ya + yb) / 2 - S.r) < ra - .004)) continue; const xa = surf(za, ya) - from, xb = surf(zb, yb) - from, dp = typeof depth === 'function' ? depth : () => depth, q = [[s * xa, ya, za], [s * xb, yb, zb], [s * (xb - dp(yb)), yb, zb], [s * (xa - dp(ya)), ya, za]]; const u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], w = [q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0]; if ((ny * ((ya + yb) / 2 - m[1]) + nz * ((za + zb) / 2 - m[0]) > 0) !== away) q.reverse(); K.quad(...q); } };
  D.forEach((d, i) => { for (const s of [1, -1]) {
    const part = i * 2 + (s > 0 ? 1 : 2), hx = s * d.hx, hz = d.hz, whole = new Map(), skins = [new Map(), new Map(), new Map()]; for (const q of body[part]) {
      if (q.whole) { for (const v of q.whole) { let id = whole.get(v); if (id === undefined) { K.p.push(K.p[v * 3], K.p[v * 3 + 1], K.p[v * 3 + 2]); K.n.push(K.n[v * 3], K.n[v * 3 + 1], K.n[v * 3 + 2]); K.c.push(K.c[v * 3], K.c[v * 3 + 1], K.c[v * 3 + 2]); K.s.push(K.s[v * 4], K.s[v * 4 + 1], K.s[v * 4 + 2], K.s[v * 4 + 3]); K.h.push(hx, hz, part); whole.set(v, (id = K.p.length / 3 - 1)); } K.i.push(id); } continue; }
      fan(K, K.i, q.poly, 0, hx, hz, part, skins[0]); fan(K, K.i, q.poly, s * (q.low ? -.075 : -.035), hx, hz, part, skins[q.low ? 1 : 2]);   // the outside, and its own lining behind it
    }
    const gm = new Map(); for (const q of glass[part]) fan(GL, GL.i, q.poly, 0, hx, hz, part, gm);
    coat(); band(d.low, s, .075, d.mid, true); band(d.up, s, .035, d.mu, true); const zm = d.mid[0], ym = ys(zm), w = d.z0 - d.z1, X = (y, o) => s * (surf(zm, y) - .075 - o);
    K.paint(0x2b2c2f, .8); pad(K, .024, .20, w * .66, X(ym - .16, .008), ym - .16, zm - .02, .3, 12, 6); K.paint(0x17181a, .6); pad(K, .066, .062, w * .46, X(ym - .29, .030), ym - .29, zm - .06, .4, 12, 6); pad(K, .050, .11, w * .58, X(y0 + .13, .020), y0 + .13, zm + (i ? .08 : -.02), .3, 12, 6); K.paint(0xb9bdc1, .2, 1).box(.012, .022, .10, X(ym - .19, .026), ym - .19, d.z0 - w * .30); rest(hx, hz, part);
    coat(); band(d.low, s, .070, d.mid, false); band(d.up, s, .030, d.mu, false); K.paint(0x121315, .9); band(d.low, s, (y) => (y < y0 + .02 ? .10 : .035), d.mid, false, .070); band(d.up, s, .024, d.mu, false, .030); if (!i && D.length > 1) { K.paint(0x151618, .8); const h = top(d.z1); for (const [a, b, e] of [[y0 - .02, ym - .02, .125], [ym - .02, h, .085]]) { const x0 = s * (surf(d.z1, a) - e), x1 = s * (surf(d.z1, b) - (b === h ? .07 : e)); K.tube([[x0, a, d.z1 - .01], [x1, b, d.z1 - .01]], .058, 8); } } rest(0, 0, 0);
  } });
  for (const k of [K, GL]) while (k.h.length < k.p.length) k.h.push(0, 0, 0);
}
export const HINGE = { pars: 'attribute vec3 aH; attribute vec4 aOp; vec2 cs_; vec3 helm_(vec3 d) { float u = d.x, v = dot(d.yz, vec2(0.913, 0.408)), w = dot(d.yz, vec2(0.408, -0.913)), a = u * cs_.x + v * cs_.y, b = v * cs_.x - u * cs_.y; return vec3(a, b * 0.913 + w * 0.408, b * 0.408 - w * 0.913); }\n', normal: `#include <beginnormal_vertex>
  cs_ = vec2(1.0, 0.0); if (aH.z > 4.6) { cs_ = vec2(cos(aSt.x), sin(aSt.x)); objectNormal = helm_(objectNormal); } else if (aH.z > 0.5) { int q_ = int(aH.z + 0.5); float a_ = abs(q_ == 1 ? aOp.x : q_ == 2 ? aOp.y : q_ == 3 ? aOp.z : aOp.w) * ((q_ & 1) == 1 ? -1.0 : 1.0); cs_ = vec2(cos(a_), sin(a_)); objectNormal = vec3(cs_.x * objectNormal.x + cs_.y * objectNormal.z, objectNormal.y, cs_.x * objectNormal.z - cs_.y * objectNormal.x); }`,
  swing: ' if (aH.z > 4.6) { vec3 c_ = vec3(aH.x, (aH.z - 5.0) * 10.0, aH.y); transformed = c_ + helm_(transformed - c_); } else if (aH.z > 0.5) { vec2 r_ = transformed.xz - aH.xy; transformed.xz = aH.xy + vec2(cs_.x * r_.x + cs_.y * r_.y, cs_.x * r_.y - cs_.y * r_.x); if (aOp[int(aH.z + 0.5) - 1] < 0.0) vId -= 0.07; }\n' };
