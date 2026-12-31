// The passenger cars. Each body is one continuous skin wrapped round the car from the middle of the nose to the middle of the
// tail, and folded in over the bonnet and boot; the glasshouse is a second one. Lamps, grilles, shut lines and the outline of the
// windows are drawn, in metres, on a flat picture of that skin. +z is forward, +x the driver's (left) side. No real make or model.
import * as THREE from 'three';
import { Kit, pad } from './build.js';

export const AW = 1536, AH = 768, Y0 = 288, Y1 = 448; const HB = 1.28, ZS = AW / 6.1, XS = 320 / 2.12;   // picture: body strip, glasshouse strip, view from above
export const BLANK = [.9985, .997];                                                                        // a spot that is always plain paint
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), step3 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Smooth curve through [x, y] points with no overshoot, so reflections run along it without a ripple. */
export function spline(P) {
  const A = P.slice().sort((a, b) => a[0] - b[0]), n = A.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((A[i + 1][1] - A[i][1]) / (A[i + 1][0] - A[i][0])); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return (x) => { if (x <= A[0][0]) return A[0][1]; if (x >= A[n - 1][0]) return A[n - 1][1]; let i = 0; while (x > A[i + 1][0]) i++; const h = A[i + 1][0] - A[i][0], t = (x - A[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * A[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * A[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
/** A rounded corner seen from above, from (0, z1) round to (X, z0), in N equal steps: [x, z, distance]. */
export function corner(X, z0, z1, n, N) {
  const P = [], D = [0], K = 600; for (let i = 0; i <= K; i++) { const a = i / K * Math.PI / 2; P.push([X * Math.pow(Math.sin(a), 2 / n), z0 + (z1 - z0) * Math.pow(Math.cos(a), 2 / n)]); if (i) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); }
  const out = []; let j = 0; for (let k = 0; k <= N; k++) { const t = D[K] * k / N; while (j < K - 1 && D[j + 1] < t) j++; const f = clamp((t - D[j]) / Math.max(D[j + 1] - D[j], 1e-9), 0, 1); out.push([lerp(P[j][0], P[j + 1][0], f), lerp(P[j][1], P[j + 1][1], f), t]); } out[0][0] = 0; return out;
}

/** Collects triangles, then gives every spot one shared normal, whichever piece it belongs to. */
export class Skin {
  constructor() { this.p = []; this.m = []; this.i = []; }
  v(P, uv) { this.p.push(P[0], P[1], P[2]); this.m.push(uv[0], uv[1]); return this.p.length / 3 - 1; }
  /** Rows of [point, uv] pairs, x >= 0; the other half is its mirror image. `keep(i, j)` leaves holes. */
  grid(R, keep) { for (const s of [1, -1]) { const id = R.map((r) => r.map(([P, uv]) => this.v([P[0] * s, P[1], P[2]], uv))); for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < R[i].length - 1; j++) { if (keep && !keep(i, j)) continue; const a = id[i][j], b = id[i + 1][j], c = id[i + 1][j + 1], d = id[i][j + 1]; s > 0 ? this.i.push(a, b, c, a, c, d) : this.i.push(a, c, b, a, d, c); } } }
  /** One side only, exactly as given (q: which way it faces). */
  half(R, q) { const id = R.map((r) => r.map(([P, uv]) => this.v(P, uv))); for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < R[i].length - 1; j++) { const a = id[i][j], b = id[i + 1][j], c = id[i + 1][j + 1], d = id[i][j + 1]; q > 0 ? this.i.push(a, b, c, a, c, d) : this.i.push(a, c, b, a, d, c); } }
  into(K, layer, tag) {
    const p = this.p, N = new Map(), key = (k) => Math.round(p[k * 3] * 4000) + ',' + Math.round(p[k * 3 + 1] * 4000) + ',' + Math.round(p[k * 3 + 2] * 4000), ks = []; for (let k = 0; k < p.length / 3; k++) ks.push(key(k));
    for (let t = 0; t < this.i.length; t += 3) { const [a, b, c] = [this.i[t] * 3, this.i[t + 1] * 3, this.i[t + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [this.i[t], this.i[t + 1], this.i[t + 2]]) { const n = N.get(ks[q]) || [0, 0, 0]; n[0] += x; n[1] += y; n[2] += z; N.set(ks[q], n); } }
    const o = K.p.length / 3; K.col = [1, 1, 1]; for (let k = 0; k < p.length / 3; k++) { const n = N.get(ks[k]) || [0, 1, 0], l = Math.hypot(...n) || 1; K.mat = [this.m[k * 2], this.m[k * 2 + 1], layer, tag]; K.vert(p[k * 3], p[k * 3 + 1], p[k * 3 + 2], n[0] / l, n[1] / l, n[2] / l); } for (const q of this.i) K.i.push(o + q);
  }
}

/** Everything about one car that both the shape and the drawing need to agree on. */
function plan(S) {
  const { L, W, wb, fo, r } = S, zf = wb / 2 + fo, zr = zf - L, w2 = W / 2, zw = [wb / 2, -wb / 2].filter((z) => z > zr), ra = r + .058, sill = S.sill, cF = Math.min(S.cF ?? .5, fo - ra - .015), cR = L < wb ? S.cR : Math.min(S.cR ?? .45, L - wb - fo - ra - .015), zcF = zf - cF, zcR = zr + cR;
  const ys = spline(S.shoulder), hc = spline(S.deck), KX = spline(S.side || [[0, .93], [.08, .972], [.18, .990], [.40, 1], [.60, .993], [.70, .996], [.745, 1.0], [.80, .990], [.92, .966], [1, .934]]), PF = spline(S.nose), PR = spline(S.tail), wz = (z) => w2 * (1 - .032 * ((z - (S.zc ?? .05)) / (L / 2)) ** 2);
  const F = corner(wz(zcF), zcF, zf, S.nF ?? 3, 60), R = corner(wz(zcR), zcR, zr, S.nR ?? 3.4, 60), uF = F[60][2], uS = zcF - zcR, uR = R[60][2], Ut = uF + uS + uR;
  const yb = (z) => { let y = sill; if (z > zcF) y = lerp(sill, S.lipF ?? .18, (z - zcF) / cF); if (z < zcR) y = lerp(sill, S.lipR ?? .22, (zcR - z) / cR); for (const c of zw) { const d = Math.abs(z - c); if (d < ra) y = Math.max(y, r + Math.sqrt(ra * ra - d * d)); } return y; };
  const at = (A, k, q) => { for (let i = 1; i < A.length; i++) if ((A[i][k] - q) * (A[0][k] - q) <= 0) { const f = (q - A[i - 1][k]) / ((A[i][k] - A[i - 1][k]) || 1e-9); return lerp(A[i - 1][2], A[i][2], f); } return A[A.length - 1][2]; };
  const U = { f: (x) => at(F, 0, x), s: (z) => (z > zcF ? at(F, 1, z) : z < zcR ? Ut - at(R, 1, z) : uF + zcF - z), r: (x) => Ut - at(R, 0, x) };
  // glasshouse: rings at the waist and at the roof edge
  const cA = S.cA ?? .36, cB = S.cB ?? .22, cC = S.cC ?? .18, cD = S.cD ?? .30, bA = .10, bB = .05, g = { a0: S.zA - cA, b0: S.zB - cB, c0: S.zC + cC, d0: S.zD + cD }, gw = (z) => wz(z) * KX(1) - .034, tum = S.tumble, Xt = gw((g.a0 + g.d0) / 2) - tum, roof = spline([[S.zB + bB, S.H - .055], [S.zB - .22, S.H - .012], [lerp(S.zB, S.zC, .38), S.H], [S.zC + .30, S.H - (S.fall ?? .03) * .55], [S.zC - .03, S.H - .035 - (S.fall ?? .03)]]), Y = (x, z) => roof(z) - (S.crown ?? .052) * Math.pow(Math.min(1.05, Math.abs(x) / Xt), 2.5);
  const gF = corner(gw(g.a0), g.a0, S.zA + bA, S.nG ?? 2.5, 60), gR = corner(gw(g.d0), g.d0, S.zD - .03, S.nGr ?? 3, 60), vF = gF[60][2], vS = g.a0 - g.d0, vR = gR[60][2], Ug = vF + vS + vR, Hg = S.H - ys(S.zB) + .02;
  const surf = (z, y) => { const y0 = yb(z), y1 = ys(z); if (y <= y1) return wz(z) * KX(clamp((y - sill) / (y1 - sill), 0, 1)); return lerp(gw(z), Xt, clamp((y - y1) / (Y(Xt, clamp(z, S.zC, S.zB)) - y1), 0, 1)) + .02 * Math.sin(Math.PI * clamp((y - y1) / (S.H - y1), 0, 1)); };
  return { foot: [...gF.map(([x, z]) => [z - .012, x]), ...gR.map(([x, z]) => [z + .012, x]).reverse()], S, zf, zr, w2, zw, ra, r, sill, cF, cR, zcF, zcR, ys, hc, KX, PF, PR, wz, uF, uS, uR, Ut, yb, U, g, gw, tum, Xt, Y, vF, vS, vR, Ug, Hg, bA, bB, surf, V: { s: (z) => vF + (g.a0 - z) / vS * vS, t: (z) => vF + (g.b0 - z) / (g.b0 - g.c0) * vS } };
}

export function build(S, layer, LO, TAG) {
  const M = plan(S), { zf, zr, zw, ra, r, sill, cF, cR, zcF, zcR, ys, hc, KX, PF, PR, wz, uF, uS, uR, Ut, yb, g, gw, tum, Xt, Y, vF, vS, vR, Ug, bA, bB } = M, K = new Kit(), GL = new Kit(), body = new Skin(), cab = new Skin();
  const NF = LO ? 5 : 15, NR = LO ? 4 : 12, st = []; for (const [x, z, u] of corner(wz(zcF), zcF, zf, S.nF ?? 3, NF)) st.push({ x, z, u, f: (z - zcF) / cF, b: 0 });
  { const Z = new Set([g.a0, g.d0]); for (const c of zw) for (const a of LO ? [1, .75, 0] : [1, .975, .90, .77, .58, .32, 0]) { Z.add(c + ra * a); Z.add(c - ra * a); } if (!LO) for (const c of zw) for (const a of [.05, .11]) { Z.add(c + ra + a); Z.add(c - ra - a); } const gap = LO ? 1.2 : .30; const A = [...Z].filter((z) => z < zcF - .012 && z > zcR + .012).sort((a, b) => b - a), B = [zcF, ...A, zcR]; for (let i = 1; i < B.length; i++) { const n = Math.ceil((B[i - 1] - B[i]) / gap); for (let k = i === 1 ? 1 : 1; k <= n; k++) { const z = lerp(B[i - 1], B[i], k / n); if (i < B.length - 1 || k < n) st.push({ x: wz(z), z, u: uF + zcF - z, f: 0, b: 0 }); } } }
  for (const [x, z, u] of corner(wz(zcR), zcR, zr, S.nR ?? 3.4, NR).reverse()) st.push({ x, z, u: Ut - u, f: 0, b: (zcR - z) / cR });
  const side = (s, v) => { const y0 = yb(s.z), y1 = ys(s.z), y = lerp(y0, y1, v), h = clamp((y - sill) / (y1 - sill), 0, 1); let x = s.x * KX(h), z = s.z + PF(h) * s.f - PR(h) * s.b; if (!s.f && !s.b) for (const c of zw) { const d = Math.hypot(s.z - c, y - r) - ra; x += .020 * step3(.115, .0, d) * step3(1, .85, v); } return [x, y, z]; };
  const VR = LO ? [0, .22, .5, .74, 1] : [0, .045, .12, .22, .34, .46, .57, .66, .72, .765, .83, .90, .955, 1], TR = LO ? [0, .25, 1] : [0, .03, .08, .17, .32, .55, .80, 1];
  const strip = (s, y) => [s.u / Ut, (Y0 - y / HB * Y0) / AH], plane = (P) => [(P[2] * ZS + AW / 2) / AW, (Y1 + 160 + P[0] * XS) / AH];
  body.grid(st.map((s) => VR.map((v) => { const P = side(s, v); return [P, strip(s, P[1])]; })));
  // folded in over the bonnet and the boot; between them only a narrow ledge under the glass
  const uA = uF + zcF - g.a0, uD = Ut - (uF + zcF - g.d0), front = st.filter((s) => s.z >= g.a0 - 1e-6), rear = st.filter((s) => s.z <= g.d0 + 1e-6), mid = st.filter((s) => s.z <= g.a0 + 1e-6 && s.z >= g.d0 - 1e-6), nz = side(st[0], 1)[2], tz = side(st[st.length - 1], 1)[2];
  const over = (s, t, zi) => { const e = side(s, 1), x = e[0] * (1 - t), z = lerp(e[2], zi, t), y = e[1] + (hc(z) - e[1]) * (1 - Math.pow(1 - t, 2.4)) + (S.ridge ?? .010) * Math.exp(-(((x - .46 * M.w2) / .055) ** 2)) * step3(0, .4, s.u) * (z > 0 ? step3(zf - .15, zf - .6, z) : 0); return [x, y, z]; };
  body.grid(front.map((s) => TR.map((t) => { const P = over(s, t, lerp(nz, g.a0, s.u / uA)); return [P, plane(P)]; }))); body.grid(rear.map((s) => TR.map((t) => { const P = over(s, t, lerp(tz, g.d0, (Ut - s.u) / uD)); return [P, plane(P)]; })));
  if (!LO) for (const s of [1, -1]) { K.paint(0x0a0b0c, .55); for (let i = 0; i < mid.length - 1; i++) { const a = side(mid[i], 1), b = side(mid[i + 1], 1), q = [[a[0] * s, a[1], a[2]], [b[0] * s, b[1], b[2]], [(b[0] - .06) * s, b[1] - .004, b[2]], [(a[0] - .06) * s, a[1] - .004, a[2]]]; K.quad(...(s > 0 ? q.reverse() : q)); } }
  body.into(K, layer, TAG.PAINT);
  // glasshouse
  const nf = LO ? 3 : 10, nr = LO ? 3 : 9, ns = LO ? 3 : 9, bF = corner(gw(g.a0), g.a0, S.zA + bA, S.nG ?? 2.5, nf), tF = corner(gw(g.a0) - tum, g.b0, S.zB + bB, S.nG ?? 2.5, nf), bR = corner(gw(g.d0), g.d0, S.zD - .03, S.nGr ?? 3, nr).reverse(), tR = corner(gw(g.d0) - tum * .94, g.c0, S.zC - .03, S.nGr ?? 3, nr).reverse(), sg = [];
  bF.forEach(([x, z, u], i) => sg.push({ bx: x, bz: z, tx: tF[i][0], tz: tF[i][1], u, f: 1 - u / vF, s: u / vF })); for (let i = 1; i < ns; i++) { const s = i / ns, z = lerp(g.a0, g.d0, s); sg.push({ bx: gw(z), bz: z, tx: lerp(gw(g.a0) - tum, gw(g.d0) - tum * .94, s) + .012 * Math.sin(Math.PI * s), tz: lerp(g.b0, g.c0, s), u: vF + s * vS, f: 0, s: 1 }); } bR.forEach(([x, z, u], i) => sg.push({ bx: x, bz: z, tx: tR[i][0], tz: tR[i][1], u: Ug - u, f: -(1 - u / vR), s: u / vR }));
  const wall = (s, v) => { const by = ys(clamp(s.bz, S.zD, S.zA)) - .02, ty = Y(s.tx, s.tz), b = Math.sin(Math.PI * v); return [lerp(s.bx, s.tx, v) + .020 * b * s.s * (s.bx > .05 ? 1 : 0), lerp(by, ty, v), lerp(s.bz, s.tz, v) + .030 * b * s.f]; };
  const GV = LO ? [0, .5, 1] : [0, .08, .22, .38, .55, .72, .86, .95, 1], RT = LO ? [0, .5, 1] : [0, .04, .10, .22, .45, .72, 1]; cab.grid(sg.map((s) => GV.map((v) => [wall(s, v), [s.u / Ug, (Y1 - v * 160) / AH]]))); const z0 = S.zB + bB, z1 = S.zC - .03;
  cab.grid(sg.map((s) => RT.map((t) => { const x = s.tx * (1 - t), z = lerp(s.tz, lerp(z0, z1, s.u / Ug), t), P = [x, Y(x, z), z]; return [P, plane(P)]; }))); cab.into(K, layer, TAG.PAINT); if (!LO) { const only = new Skin(); only.grid(sg.map((s) => GV.map((v) => [wall(s, v), [s.u / Ug, (Y1 - v * 160) / AH]]))); only.into(GL, layer, TAG.PAINT); }
  // floor, wheel wells
  K.paint(0x060606, .95).box(S.W * .86, .05, S.L - .7, 0, sill - .02, (zf + zr) / 2); K.wells = [K.p.length / 3, 0];
  for (const c of zw) for (const s of [1, -1]) { const X = (wz(c) * .985 - .012) * s, I = (M.w2 - .36) * s, n = LO ? 5 : 10, A = (k) => { const a = Math.PI * k / n; return [r + Math.sin(a) * ra, c + Math.cos(a) * ra]; }; for (let k = 0; k < n; k++) { const [a0, b0] = A(k), [a1, b1] = A(k + 1), q = [[X, a0, b0], [I, a0, b0], [I, a1, b1], [X, a1, b1]], f = [[I, sill, b0], [I, sill, b1], [I, a1, b1], [I, a0, b0]]; K.quad(...(s > 0 ? q : q.reverse())); K.quad(...(s > 0 ? f.reverse() : f)); } }
  K.wells[1] = K.p.length / 3; const paint = (k = K) => { k.col = [1, 1, 1]; k.mat = [...BLANK, layer, TAG.PAINT]; return k; };
  if (!LO) { // the bits you could snap off
    for (const s of [1, -1]) { const z = g.a0 + .06, x = gw(z), y = ys(z) + (S.van ? .20 : .100), k = S.mirror || [.225, .150, .125], X = s * (x + .030 + k[0] / 2); K.paint(0x101112, .4, .1).tube([[s * (x - .03), y - .085, z + .01], [s * (x + .03), y - .070, z], [s * (x + .085), y - .040, z - .01]], .024, 6, .017); paint().push(X, y, z - .02, 0, s * .20, 0); pad(K, k[0], k[1], k[2], 0, 0, .012, .62, 16, 10); K.pop(); K.paint(0x0c0d0e, .4).push(X, y, z - .02, 0, s * .20, 0); pad(K, k[0] * .94, k[1] * .90, .05, 0, 0, -.040, .55, 14, 6); K.paint(0x9aa4ac, .05, 1).push(0, 0, -.0665, 0, Math.PI, 0).quad([-k[0] * .39, -k[1] * .33, 0], [k[0] * .39, -k[1] * .33, 0], [k[0] * .39, k[1] * .33, 0], [-k[0] * .39, k[1] * .33, 0]).pop().pop(); }
    const glass = (x, v, o) => { const q = Math.abs(x); let i = 0; while (i < bF.length - 2 && sg[i + 1].bx < q) i++; const a = wall(sg[i], v), b = wall(sg[i + 1], v), t = clamp((q - sg[i].bx) / (sg[i + 1].bx - sg[i].bx || 1), 0, 1); return [Math.sign(x || 1) * lerp(a[0], b[0], t), lerp(a[1], b[1], t) + o * .8, lerp(a[2], b[2], t) + o * .6]; }, wm = Math.min(.60, gw(g.a0) - .12);   // wipers, parked along the foot of the glass
    for (const [x0, x1] of [[wm, .05], [.01, .01 - (wm - .05)]]) { const L_ = [0, .2, .4, .6, .8, 1].map((t) => glass(lerp(x0, x1, t), .115 - .035 * t, .010)), m = glass(lerp(x0, x1, .48), .100, .022), e = glass(x1 + .03, .0, .030); K.paint(0x0b0b0c, .7).tube(L_, .0045, 5); K.paint(0x141516, .45, .3).tube([e, glass(lerp(x0, x1, .80), .060, .028), m], .0065, 5, .0045); }
    const e = side(st[st.length - 1], .06); K.paint(0xb9bdc1, .18, 1); for (const s of S.pipes || [-1]) K.push(s * M.w2 * .60, e[1] + .045, e[2] + .035, Math.PI / 2).cyl(.036, .036, .12, 12, 0, -.10).pop();
    if (S.fin !== 0) paint().push(0, Y(0, S.zC + .05) - .008, S.zC + .06).quad([.022, 0, .10], [.022, 0, -.06], [.004, .075, -.06], [.004, .06, -.02]).quad([-.022, 0, -.06], [-.022, 0, .10], [-.004, .06, -.02], [-.004, .075, -.06]).quad([.022, 0, -.06], [-.022, 0, -.06], [-.004, .075, -.06], [.004, .075, -.06]).pop();
    for (const z of S.handles || []) for (const s of [1, -1]) { const y = lerp(sill, ys(z), S.hv ?? .83), x = M.surf(z, y); (S.lux ? K.paint(0xc6cacd, .16, 1) : paint()).box(.020, .024, .17, s * (x + .012), y, z).box(.022, .020, .02, s * (x + .004), y + .002, z + .07).box(.022, .020, .02, s * (x + .004), y + .002, z - .07); }
  } else K.paint(0x0c0d0f, .9).box(M.w2 * 1.6, .5, S.zA - S.zD - .7, 0, sill + .25, (S.zA + S.zD) / 2);
  const face = (h, end) => side(st[end ? st.length - 1 : 0], h);
  return { K, GL, S, M, w2: M.w2, zf, zr, layer, face, yb, ySh: ys, belt: ys, gx: (z) => M.surf(z, S.H * .7), sx: (z, f) => { const y = lerp(yb(z), ys(z), f); return [M.surf(z, y) + .003, y]; } };
}

// ---- the drawing
const INK = '#070809', GLASS = '#0000ff', LED = '#bfdcff', RED = '#e0170c', DEEP = '#4d0503', AMBER = '#ff8c1a', CHROME = '#cccccc';
export function brush() {
  const mk = () => { const c = document.createElement('canvas'); c.width = AW; c.height = AH; return c.getContext('2d', { willReadFrequently: true }); }, g = mk(), m = mk(); for (const q of [g, m]) { q.fillStyle = '#fff'; q.fillRect(0, 0, AW, AH); q.lineJoin = q.lineCap = 'round'; }
  /** Solid parts replace the paint; shade only darkens it. */
  const poly = (q, P, open) => { q.beginPath(); P.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); if (!open) q.closePath(); };
  const round = (q, P, rad) => { const n = P.length; q.beginPath(); for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], l = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]), R = Math.min(rad, l(a, b) * .45, l(b, c) * .45), p = [lerp(b[0], a[0], R / l(a, b)), lerp(b[1], a[1], R / l(a, b))], e = [lerp(b[0], c[0], R / l(b, c)), lerp(b[1], c[1], R / l(b, c))]; i ? q.lineTo(...p) : q.moveTo(...p); q.quadraticCurveTo(...b, ...e); } q.closePath(); };
  const part = (P, fill, rad = .02) => { for (const q of [g, m]) { round(q, P, rad); q.fillStyle = q === g ? fill : '#000'; q.fill(); } }, wire = (P, col, w) => { for (const q of [g, m]) { poly(q, P, true); q.strokeStyle = q === g ? col : '#000'; q.lineWidth = w; q.stroke(); } }, hoop = (P, col, w, rad = .02) => { for (const q of [g, m]) { round(q, P, rad); q.strokeStyle = q === g ? col : '#000'; q.lineWidth = w; q.stroke(); } };
  const disc = (x, y, R, col) => { for (const q of [g, m]) { q.beginPath(); q.arc(x, y, R, 0, 7); q.fillStyle = q === g ? col : '#000'; q.fill(); } }, seam = (P, w = .007, col = '#121212') => { poly(g, P, true); g.strokeStyle = 'rgba(0,0,0,.20)'; g.lineWidth = w * 3; g.stroke(); poly(g, P, true); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }, inside = (P, rad, f) => { for (const q of [g, m]) { q.save(); round(q, P, rad); q.clip(); } f(); g.restore(); m.restore(); };
  const box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
  const lamp = (P, o) => { part(P, '#101317', o.rad ?? .03); inside(P, o.rad ?? .03, () => { const x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1])); g.fillStyle = 'rgba(150,155,160,.34)'; for (let i = 0; i < 5; i++) g.fillRect(x0, lerp(y0, y1, .12 + i * .17), x1 - x0, (y1 - y0) * .05); for (const [x, y, R] of o.eyes || []) { disc(x, y, R * 1.32, '#6e7479'); disc(x, y, R * 1.14, '#15181b'); disc(x, y, R, '#8f979e'); disc(x, y, R * .82, LED); disc(x + R * .2, y + R * .25, R * .22, '#ffffff'); } if (o.amber) part(o.amber, AMBER, .008); }); for (const D of o.drl || []) wire(D, LED, o.dw ?? .013); hoop(P, '#0a0c0e', .006, o.rad ?? .03); };
  const rearLamp = (P, o) => { part(P, DEEP, o.rad ?? .03); inside(P, o.rad ?? .03, () => { const x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1])); g.fillStyle = 'rgba(224,23,12,.45)'; for (let i = 0; i < 40; i++) g.fillRect(lerp(x0, x1, i / 40), y0, (x1 - x0) / 90, y1 - y0); if (o.white) part(o.white, '#aeb3b7', .008); if (o.amber) part(o.amber, AMBER, .008); }); for (const D of o.led || []) wire(D, RED, o.lw ?? .018); hoop(P, '#1a0303', .006, o.rad ?? .03); };
  const mesh = (P, o = {}) => { part(P, INK, o.rad ?? .04); inside(P, o.rad ?? .04, () => { const x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1])); g.strokeStyle = o.col || '#2c3034'; g.lineWidth = o.w ?? .010; if (o.bars) for (let i = 1; i <= o.bars; i++) { const y = lerp(y0, y1, i / (o.bars + 1)); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); } else for (let k = -30; k < 60; k++) { g.beginPath(); g.moveTo(x0 + k * .034, y0); g.lineTo(x0 + k * .034 + (y1 - y0), y1); g.moveTo(x0 + k * .034, y1); g.lineTo(x0 + k * .034 + (y1 - y0), y0); g.stroke(); } }); if (o.frame) hoop(P, o.frame, o.fw ?? .012, o.rad ?? .04); };

  const done = () => { const A = g.getImageData(0, 0, AW, AH).data, B = m.getImageData(0, 0, AW, AH).data; for (let i = 0; i < A.length; i += 4) A[i + 3] = B[i]; return A; };
  return { g, m, done, tools: { poly, round, part, wire, hoop, disc, seam, inside, box, lamp, rearLamp, mesh } };
}
export function art(S) {
  const M = plan(S), { Ut, Ug, Hg, U, V, zw, ra, r, sill, zf, zr, ys, uF } = M, T = brush(), { g, m } = T;
  const { poly, part, wire, hoop, disc, seam, inside, box, lamp, rearLamp, mesh } = T.tools; const area = (y0, y1, tf, f) => { for (const q of [g, m]) { q.save(); q.beginPath(); q.rect(0, y0, AW, y1 - y0); q.clip(); q.setTransform(...tf); } f(); g.restore(); m.restore(); };

  area(0, Y0, [AW / Ut, 0, 0, -Y0 / HB, 0, Y0], () => {
    const q = g.createLinearGradient(0, sill - .02, 0, sill + .30); q.addColorStop(0, 'rgba(0,0,0,.62)'); q.addColorStop(.4, 'rgba(0,0,0,.22)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, Ut, sill + .30);
    const A = U.s(zw[0] - ra), B = zw.length > 1 ? U.s(zw[1] + ra) : Ut, C = zw.map((z) => U.s(z));
    if (S.clad) { const k = '#17191b'; part(box(A - .05, 0, B + .05, sill + S.clad), k, .02); for (const c of C) disc(c, r, ra + .055, k); part(box(0, 0, C[0] - ra + .02, sill + S.clad * 1.05), k, .02); if (C.length > 1) part(box(C[1] + ra - .02, 0, Ut, sill + S.clad * 1.05), k, .02); } else { part(box(A - .02, 0, B + .02, sill + .045), '#0d0e0f', .01); for (const c of C) { g.beginPath(); g.arc(c, r, ra + .008, 0, 7); g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = .018; g.stroke(); } }
    for (const c of C) { const e = g.createRadialGradient(c, r, ra, c, r, ra + .16); e.addColorStop(0, 'rgba(0,0,0,.34)'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(c - .7, 0, 1.4, 1.1); }
    // doors: up the leading edge, along the sill, up the trailing edge
    for (const [z0, z1, cut] of S.doorsAt) { const a = U.s(z0), b = U.s(z1), y0 = sill + .075, t = 1.3; seam(cut ? [[a, t], [a, y0 + .03], [a + .03, y0], [b - ra * .9, y0], [b - .06, y0 + .20], [b, y0 + .44], [b, t]] : [[a, t], [a, y0 + .03], [a + .03, y0], [b - .03, y0], [b, y0 + .03], [b, t]]); }
    for (const z of S.handles || []) { const u = U.s(z), y = lerp(sill, ys(z), S.hv ?? .83) + .012; g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.ellipse(u, y, .085, .026, 0, 0, 7); g.fill(); }
    if (S.fuel) { const u = U.s(S.fuel[0]), y = S.fuel[1]; g.beginPath(); g.arc(u, y, .078, 0, 7); g.strokeStyle = '#1a1a1a'; g.lineWidth = .005; g.stroke(); }
    S.face(M, { part, wire, hoop, disc, seam, lamp, rearLamp, mesh, box, g, U, Ut, uF, INK, LED, RED, AMBER, CHROME, DEEP });
  });
  area(Y0, Y1, [AW / Ug, 0, 0, -160 / Hg, 0, Y1], () => { // window outlines
    const h = Hg, { vF, vS, vR } = M, wsh = vF * (S.wsK ?? .885), t0 = .035, t1 = h - .055; part([[-.2, t0 - .02], [wsh, t0 - .02], [wsh, t1 + .02], [-.2, t1 + .02]], INK, .05); part([[-.2, t0], [wsh - .035, t0], [wsh - .035, t1 - .005], [-.2, t1 - .005]], GLASS, .05);
    const a0 = vF + (S.dloF ?? .03), b0 = V.s(S.dloR[0]), b1 = V.t(S.dloR[1]), y0 = .030, y1 = h - .070, D = [[a0, y0], [b0, y0], [b1, y1], [a0 + .015, y1]]; if (S.trim) hoop(D, S.trim, .022, .05); part(D, INK, .05); const I = [[a0 + .018, y0 + .016], [b0 - .022, y0 + .016], [b1 - .020, y1 - .016], [a0 + .030, y1 - .016]]; part(I, GLASS, .045);
    for (const [z, w] of S.posts || []) part([[V.s(z) - w / 2, y0 - .01], [V.s(z) + w / 2, y0 - .01], [V.t(z) + w / 2, y1 + .01], [V.t(z) - w / 2, y1 + .01]], INK, .004); if (S.blank) part([[V.s(S.blank), -.1], [Ug + .1, -.1], [Ug + .1, h + .1], [V.t(S.blank), h + .1]], '#fff', .001); if (S.blank) { m.fillStyle = '#fff'; poly(m, [[V.s(S.blank), -.1], [Ug + .1, -.1], [Ug + .1, h + .1], [V.t(S.blank), h + .1]]); m.fill(); }
    if (S.rw) { const w = vR * S.rw, P = [[Ug - w, S.rwY ?? .055], [Ug + .2, S.rwY ?? .055], [Ug + .2, h - .075], [Ug - w + .02, h - .075]]; part(P, INK, .05); part([[Ug - w + .035, (S.rwY ?? .055) + .03], [Ug + .2, (S.rwY ?? .055) + .03], [Ug + .2, h - .10], [Ug - w + .05, h - .10]], GLASS, .04); part([[Ug - .22, h - .15], [Ug + .2, h - .15], [Ug + .2, h - .075], [Ug - .20, h - .075]], INK, .02); part([[Ug - .15, h - .112], [Ug + .2, h - .112], [Ug + .2, h - .092], [Ug - .15, h - .092]], '#a01008', .004); }
    for (const z of S.gaps || []) seam([[V.s(z), -.1], [V.t(z), h]], .006);
  });
  area(Y1, AH, [ZS, 0, 0, XS, AW / 2, Y1 + 160], () => { // from above
    const w = M.w2, c = S.zA + M.bA - .02; for (const s of [1, -1]) { seam([[M.g.a0 + .14, s * w * .86], [lerp(M.g.a0, zf, .5), s * w * .835], [zf - (S.hood ?? .40), s * w * (S.hoodW ?? .80)], [zf - (S.hood ?? .40) + .10, s * w * (S.hoodW ?? .80)]], .007); if (!S.tall) seam([[M.g.d0 - .10, s * w * .80], [zr + .16, s * w * .72], [zr - .1, s * w * .70]], .008); }
    part([...M.foot, ...M.foot.slice().reverse().map(([z, x]) => [z, -x])], '#0b0c0d', .0005); // dash and parcel shelf, seen through the glass
    { const a = S.zB - .10, b = S.zC + .10, e = M.Xt; for (const q of [g, m]) { q.fillStyle = '#fff'; q.fillRect(S.zC - .25, -e - .03, S.zB - S.zC + .42, e * 2 + .06); } for (const s of [1, -1]) seam([[S.zB + .02, s * e * .86], [S.zC - .02, s * e * .86]], .010, '#101010'); if (S.sunroof) { part([[a - .12, -.40], [a - .12, .40], [a - .72, .40], [a - .72, -.40]], '#090c0f', .04); } }
  });
  return T.done();
}
