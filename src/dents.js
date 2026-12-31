// What a crash does to a car: metal folds where it was hit, paint scrapes off, lamps go out, windows craze.
// Six numbers per car (front, side and rear, left and right) travel to the graphics chip packed into one.
import * as THREE from 'three';

const AT = [[.6, 1], [-.6, 1], [1, 0], [-1, 0], [.6, -1], [-.6, -1]];

/** Things that break for good, one bit each. */
export const PART = { bumperF: 1, bumperR: 2, hangF: 4, hangR: 8, bonnet: 16, boot: 32, screen: 64, screen2: 128, bonnetOff: 256 };
const has = (c, b) => ((c.parts || 0) & b) !== 0;
/** The unbreakable car cheat covers every car Danny has driven. */
export const tough = (c) => !!(c.ghost || c.F?.tank && c.drove);
/** Fold a car's metal at world point (x, z); how hard runs from 0 to 1. Returns the parts that let go this time. */
export function dent(c, x, z, hard) {
  if (tough(c)) return null;
  const D = c.dn || (c.dn = new Float32Array(6)), dx = x - c.x, dz = z - c.z, u = (dx * c.fx + dz * c.fz - c.off) / c.hl, s = (dx * c.fz - dz * c.fx) / c.hw;
  AT.forEach(([a, b], i) => { const q = (s - a) ** 2 * (i === 2 || i === 3 ? 1.6 : .7) + (u - b) ** 2 * 1.5; D[i] = Math.min(1, D[i] + hard * Math.exp(-q * 1.7) * (1 - D[i] * .45)); }); const off = shed(c, u, s, hard); pack(c); return off;
}
/** What comes loose: first a bumper hangs, then it goes; the bonnet buckles up; the windscreen stars; a door no longer shuts. */
function shed(c, u, s, hard) {
  if (hard < .10) return null; const D = c.dn, L = [], f = Math.max(D[0], D[1]), r = Math.max(D[4], D[5]), set = (b, n) => { if (!has(c, b)) { c.parts = (c.parts || 0) | b; if (n) L.push(n); return true; } return false; };
  if (u > .55) { if (has(c, PART.hangF) && hard > .20) set(PART.bumperF, 'bumperF'); else if (f > .42) set(PART.hangF); if (f > .55) set(PART.bonnet); if (f > .93 && has(c, PART.bonnet) && hard > .5) set(PART.bonnetOff, 'bonnet'); if (f > .36 && hard > .16) set(has(c, PART.screen) && f > .72 ? PART.screen2 : PART.screen, 'crack'); }
  if (u < -.55) { if (has(c, PART.hangR) && hard > .20) set(PART.bumperR, 'bumperR'); else if (r > .42) set(PART.hangR); if (r > .55) set(PART.boot); }
  if (Math.abs(s) > .7 && Math.abs(u) < .7) { const k = (s > 0 ? 0 : 1) + (u > .05 ? 0 : 2), d = D[s > 0 ? 2 : 3]; if (d > .5) (c.jar || (c.jar = [0, 0, 0, 0]))[k] = Math.max(c.jar[k], .07 + (d - .5) * .34); }
  if (hard > .34) { const k = (s > 0 ? 0 : 1) + (u > 0 ? 0 : 2), d = D[[0, 1, 4, 5][k]]; if (Math.abs(s) > .45 && d > .8) flat(c, k); }
  return L.length ? L : null;
}
/** A tyre lets go. */
export function flat(c, k) { if (tough(c)) return false; const F = c.flat || (c.flat = [0, 0, 0, 0]); if (F[k]) return false; F[k] = 1; return true; }
/** A bullet hole at world point (x, y, z), remembered in the car's own space. The four newest show. */
export function pierce(c, x, y, z) { if (tough(c)) return; const dx = x - c.x, dz = z - c.z, q = (v, m, n) => Math.max(0, Math.min(n, Math.round(v * m))), a = q((dx * c.fz - dz * c.fx) + 1.5, 80, 255), b = q(y - c.y, 48, 127), e = q(dx * c.fx + dz * c.fz + 6.4, 40, 511), H = c.holes || (c.holes = new Float32Array(4)), i = c.holeI = ((c.holeI ?? -1) + 1) % 4; H[i] = 1 + a + b * 256 + e * 32768; }
export function wreck(c) { (c.dn || (c.dn = new Float32Array(6))).fill(1); c.parts = 511 - PART.bonnetOff - PART.screen; pack(c); }
export function mend(c) { c.dn = null; c.dents = 0; c.parts = 0; c.jar = c.flat = c.holes = null; }
function pack(c) { let k = 0; for (let i = 5; i >= 0; i--) k = k * 8 + Math.min(7, Math.round(c.dn[i] * 7)); c.dents = k ? k + Math.min(31, Math.round(c.hl / .25)) * 262144 : 0; }
/** One of the six numbers, out of the packed one. */
export const dentAt = (k, i) => (Math.floor(k / 8 ** i) % 8) / 7;

/** Where each model's bonnet and boot lid are, filled in when the cars are built: [z of the hinge, z of the lip, half width, height of the bumper's top edge]. */
export const PANELS = { bonnet: [], boot: [] };
const v4 = (L) => `vec4[${L.length}](${L.map((v) => `vec4(${v.map((q) => q.toFixed(3)).join(', ')})`).join(', ')})`;
const NOISE = `float h3_(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3_(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3_(i), h3_(i + vec3(1, 0, 0)), f.x), mix(h3_(i + vec3(0, 1, 0)), h3_(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3_(i + vec3(0, 0, 1)), h3_(i + vec3(1, 0, 1)), f.x), mix(h3_(i + vec3(0, 1, 1)), h3_(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fold_(vec3 q, float s) { q += s * vec3(0.37, 0.11, 0.23) + 20.0; q += (n3_(q * 1.7 + 9.0) - 0.5) * 0.35; float a = 1.0 - abs(2.0 * n3_(q * 3.1) - 1.0), b = 1.0 - abs(2.0 * n3_(q * 7.3 + 4.0) - 1.0); return a * a * 0.68 + b * 0.32; }
  bool bit_(float f, float b) { return mod(floor(f / b), 2.0) > 0.5; }\n`;
export const CRUSH = {
  get pars() { return 'varying float vD; varying vec3 vG; flat varying float vP; float rg_ = 0.0; bool on_(float r) { return abs(rg_ - r) < 0.5; } float dn_(float k, float m) { return mod(floor(k / m), 8.0) / 7.0; }\n' + NOISE + `const vec4 BON[${PANELS.bonnet.length}] = ${v4(PANELS.bonnet)}, BOO[${PANELS.boot.length}] = ${v4(PANELS.boot)};
  /** st: steering, dents, broken parts, model. Returns the folded point; g.x marks torn gaps, g.y bare structure where a bumper was, g.z an opened lid. */
  vec3 crush_(vec3 p, vec4 st, float sd, out vec3 g, out float dv) {
    g = vec3(0.0); dv = 0.0; float K = mod(st.y, 262144.0); if (K < 0.5) return p; vec3 o = p; float L = floor(st.y / 262144.0) * 0.25, u = p.z / L, a = abs(u), s = smoothstep(-0.6, 0.6, p.x); int m = int(st.w + 0.5); vec4 B = BON[m], T = BOO[m];
    float E = u > 0.0 ? mix(dn_(K, 8.0), dn_(K, 1.0), s) : mix(dn_(K, 32768.0), dn_(K, 4096.0), s), S = p.x > 0.0 ? dn_(K, 64.0) : dn_(K, 512.0), f = fold_(p, sd), hard = E * E;
    float e = smoothstep(0.42, 1.0, a), w = E * e * e * mix(1.0, 0.30, smoothstep(1.05, 1.70, p.y)), side = smoothstep(0.60, 0.84, abs(p.x)), d = S * (1.0 - smoothstep(0.42, 0.88, a)) * side * mix(1.0, 0.22, smoothstep(0.95, 1.35, p.y)), low = smoothstep(1.02, 0.70, p.y);
    // the ends shorten and fold, more on the side that was hit; the sides cave in between the wheels
    p.z -= sign(u) * w * (0.12 + 0.40 * f * (0.55 + 0.45 * E)); p.y -= w * low * (0.02 + 0.07 * f); p.x *= 1.0 - w * 0.05; p.x -= sign(p.x) * w * side * 0.10 * f; p.x -= sign(p.x) * d * (0.07 + 0.13 * f); p.y += d * (f - 0.5) * 0.04;
    // the bonnet: buckles along a line across its middle, then stands open
    { float t = (o.z - B.x) / max(B.y - B.x, 0.01), in_ = on_(3.0) ? 1.0 : 0.0, h = clamp(t, 0.0, 1.0); if (B.y > B.x) { float up = bit_(st.z, 16.0) ? 1.0 : 0.0; p.y += in_ * (E * 0.05 * f * sin(3.1416 * h) + up * (sin(3.1416 * pow(h, 0.8)) * 0.17 * (0.6 + 0.6 * E) + h * (0.03 + 0.09 * E))); p.z -= in_ * up * h * 0.07; g.z = max(g.z, in_ * up); if (bit_(st.z, 256.0)) { p.y -= in_ * (0.10 + up * sin(3.1416 * pow(h, 0.8)) * 0.17 * (0.6 + 0.6 * E) + up * h * (0.03 + 0.09 * E)); g.y = max(g.y, in_); } } }
    { float t = (o.z - T.x) / min(T.y - T.x, -0.01), in_ = on_(4.0) ? 1.0 : 0.0; if (T.y < T.x && bit_(st.z, 32.0)) { p.y += in_ * t * (0.06 + 0.30 * E); p.z += in_ * t * t * 0.05; g.z = max(g.z, in_); } }
    // bumpers: one end drops, then the whole thing is gone and the beam behind it shows
    { bool fr = u > 0.0; float in_ = on_(fr ? 1.0 : 2.0) ? 1.0 : 0.0; if (bit_(st.z, fr ? 1.0 : 2.0)) { p.z -= sign(u) * in_ * 0.085; p.y += in_ * smoothstep(0.34, 0.20, o.y) * 0.12; g.y = max(g.y, in_); } else if (bit_(st.z, fr ? 4.0 : 8.0)) { float k = smoothstep(-0.85, 0.85, o.x * (fract(sd * 0.37) > 0.5 ? 1.0 : -1.0)); p.y -= in_ * k * (0.12 + 0.06 * E); p.z += sign(u) * in_ * k * 0.07; g.x = max(g.x, in_); } }
    dv = clamp(max(w * 1.25, d * 1.1) + g.z * 0.35, 0.0, 1.0); return p;
  }\n`; },
  /** The same for a surface's direction, by asking where two neighbours went. */
  normal: ' if (mod(aSt.y, 262144.0) > 0.5 && dot(objectNormal, objectNormal) > 0.1) { vec3 n_ = normalize(objectNormal), t_ = normalize(abs(n_.y) < 0.9 ? cross(n_, vec3(0.0, 1.0, 0.0)) : cross(n_, vec3(1.0, 0.0, 0.0))), b_ = cross(n_, t_), g_; float q_, s_ = floor(aTintW_), e_ = 0.045; vec3 A_ = crush_(position + t_ * e_, aSt, s_, g_, q_) - crush_(position - t_ * e_, aSt, s_, g_, q_), B_ = crush_(position + b_ * e_, aSt, s_, g_, q_) - crush_(position - b_ * e_, aSt, s_, g_, q_); vec3 N_ = cross(A_, B_); if (dot(N_, N_) > 1e-9) objectNormal = normalize(N_); }\n',
  frag: 'varying float vD; varying vec3 vG; flat varying float vP;\n' + NOISE + `vec3 bent_(vec3 n, vec3 v, float h, float face) { vec3 X = dFdx(-v), Y = dFdy(-v), A = cross(Y, n), B = cross(n, X); float d = dot(X, A) * face; return normalize(abs(d) * n - sign(d) * (dFdx(h) * A + dFdy(h) * B)); }\n`,
  /** Scratched lacquer, then primer, then bare steel, worst where the metal is folded most; road dirt in the creases. */
  paint: `if (vD > 0.01) { float px2_ = length(fwidth(vO)); vec2 p_ = vec2(abs(vO.x) > 0.70 ? vO.z : vO.x, vO.y + vO.z * 0.15); float n_ = texture2D(tN, p_ * vec2(0.17, 27.0) + seed * vec2(0.11, 0.07)).b, m_ = n3_(vO * 5.0 + seed), q_ = n3_(vO * 26.0 + seed) * smoothstep(0.03, 0.01, px2_) + 0.5 * smoothstep(0.01, 0.03, px2_), g_ = texture2D(tN, p_ * vec2(1.3, 23.0) + 0.37).b, f_ = fold_(vO, seed), on = smoothstep(0.08, 0.40, vD);
      float sc = smoothstep(0.58, 0.68, n_ + 0.10 * vD) * smoothstep(0.50, 0.66, m_ + 0.16 * vD) * on, edge = m_ * 0.42 + q_ * 0.34 + f_ * 0.40 + vD * 0.30, prim = smoothstep(0.93, 0.97, edge) * on, bare = smoothstep(1.00, 1.05, edge) * on; sc *= t.a; prim *= t.a; bare *= t.a;
      cc = mix(cc, mix(cc * 0.45 + 0.02, vec3(0.30, 0.30, 0.31), smoothstep(0.45, 0.75, g_)), sc * 0.8); cc = mix(cc, vec3(0.105, 0.108, 0.112), prim); cc = mix(cc, vec3(0.36, 0.35, 0.34) * (0.7 + 0.6 * g_), bare); cc = mix(cc, vec3(0.16, 0.065, 0.028), bare * smoothstep(0.62, 0.80, q_) * 0.5);
      cR = mix(cR, 0.62, max(sc * 0.6, prim)); cR = mix(cR, 0.56, bare); cM = mix(cM * (1.0 - prim), 0.70, bare); coatK *= 1.0 - max(max(sc, prim), vD * 0.35); flake *= 1.0 - max(sc, prim); cc *= 1.0 - 0.30 * smoothstep(0.30, 0.05, f_) * vD; }
    if (vG.y > 0.5) { float be_ = vO.y > 0.60 ? step(0.72, n3_(vO * vec3(9.0, 5.0, 11.0))) * 0.7 : smoothstep(0.36, 0.37, vO.y) * smoothstep(0.48, 0.47, vO.y) * step(fract(vO.x * 4.0 + 0.5), 0.93); cc = mix(vec3(0.012, 0.012, 0.013) * (0.6 + n3_(vO * 14.0)), vec3(0.23, 0.225, 0.22) * (0.7 + 0.5 * n3_(vO * 30.0)), be_); cR = mix(0.85, 0.42, be_); cM = 0.8 * be_; coatK = flake = 0.0; }`,
  /** Up to four bullet holes: a black centre, a bright torn lip, chipped paint. */
  holes: `for (int i_ = 0; i_ < 4; i_++) { float h_ = vH[i_]; if (h_ < 1.0) continue; h_ -= 1.0; vec3 c_ = vec3(mod(h_, 256.0) / 80.0 - 1.5, mod(floor(h_ / 256.0), 128.0) / 48.0, floor(h_ / 32768.0) / 40.0 - 6.4); float r_ = length(vO - c_); if (r_ > 0.08) continue; r_ *= 0.85 + 0.35 * n3_(vO * 60.0); if (r_ < 0.042) { cc = mix(vec3(0.42), cc, smoothstep(0.026, 0.040, r_)); cM = mix(0.9, cM, smoothstep(0.026, 0.040, r_)); cR = 0.4; coatK = 0.0; } if (r_ < 0.016) { cc = vec3(0.002); cM = 0.0; cR = 1.0; } }`,
  burnt: 'if (dmg > 0.965) { vec2 p_ = vec2(vO.z + vO.x * 0.6, vO.y * 1.3 + vO.x * 0.5); vec4 a_ = texture2D(tN, p_ * 0.31 + 0.13), b_ = texture2D(tN, p_ * 1.15 + 0.4); float n_ = a_.r * 0.65 + b_.r * 0.35, g_ = a_.g * 0.55 + b_.g * 0.45, f_ = texture2D(tN, p_ * 5.3).g; cc = mix(vec3(0.016, 0.015, 0.0145), vec3(0.092, 0.043, 0.021), smoothstep(0.46, 0.66, n_)); cc = mix(cc, vec3(0.150, 0.143, 0.133), smoothstep(0.50, 0.70, g_) * 0.75); cc *= 0.72 + 0.56 * f_; cR = 0.95; cM = 0.0; coatK = 0.0; flake = 0.0; cE = vec3(0.0); }',
  /** Windows craze, then fall out. x: distance to the nearest crack, y: a number for the piece. */
  glass: `vec2 craze_(vec2 x) { vec2 n = floor(x), f = fract(x); float a = 9.0, b = 9.0, id = 0.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), h = fract(sin(vec2(dot(n + g, vec2(127.1, 311.7)), dot(n + g, vec2(269.5, 183.3)))) * 43758.5453), r = g + h - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = fract(h.x * 7.3 + h.y); } else if (d < b) b = d; } return vec2(sqrt(b) - sqrt(a), id); }
  /** A windscreen star: long wandering spokes and broken rings round the point of impact. */
  float star_(vec2 p, float sd) { float r = length(p), a = atan(p.y, p.x) / 6.2832 + 0.5, n = 13.0, k = floor(a * n), j = fract(sin(k * 91.7 + sd) * 4375.5), w = (fract(a * n) - 0.5 + (j - 0.5) * 0.6 + sin(r * 21.0 + k * 3.0) * 0.05) * 6.2832 * r / n, len = 0.22 + 0.55 * fract(j * 7.1), sp = smoothstep(0.0055, 0.0012, abs(w)) * smoothstep(len, len * 0.6, r), q = r * 15.0 + j * 1.7, ring = smoothstep(0.10, 0.03, abs(fract(q) - 0.5)) * step(0.35, fract(j * 13.0 + floor(q) * 0.37)) * smoothstep(0.30, 0.10, r); return clamp(max(sp, ring * 0.8) + smoothstep(0.055, 0.015, r), 0.0, 1.0); }\n`,
};

/** Cut a car's skin along its bonnet, boot lid and bumpers, so each can move on its own. The part number rides on the tag: 1 front bumper, 2 rear, 3 bonnet, 4 boot. */
export function panels(g, k) {
  const names = Object.keys(g.attributes), A = names.map((n) => g.attributes[n]), at = []; let w = 0; for (const a of A) { at.push(w); w += a.itemSize; } const pz = at[names.indexOf('position')], pm = at[names.indexOf('aM')], I = g.index.array, B = PANELS.bonnet[k], T = PANELS.boot[k], N = g.attributes.position; g.computeBoundingBox(); const z1 = g.boundingBox.max.z, z0 = g.boundingBox.min.z;
  const X = (p) => p[pz], Y = (p) => p[pz + 1], Z = (p) => p[pz + 2], R = [[1, [(p) => Z(p) - z1 + .34, (p) => B[3] - Y(p)]], [2, [(p) => z0 + .34 - Z(p), (p) => T[3] - Y(p)]]]; if (B[1] > B[0]) R.push([3, [(p) => Z(p) - B[0], (p) => B[1] - Z(p), (p) => B[2] - X(p), (p) => B[2] + X(p), (p) => Y(p) - B[3] - .05]]); if (T[1] < T[0]) R.push([4, [(p) => T[0] - Z(p), (p) => Z(p) - T[1], (p) => T[2] - X(p), (p) => T[2] + X(p), (p) => Y(p) - T[3] - .05]]);
  const out = names.map(() => []), idx = [], seen = new Map(); let n = 0; const get = (i) => { const v = []; A.forEach((a) => { for (let e = 0; e < a.itemSize; e++) v.push(a.array[i * a.itemSize + e]); }); v.key = String(i); return v; };
  const cut = (P, f) => { const a = [], b = [], d = P.map((p) => { const v = f(p); return Math.abs(v) < 1e-5 ? 0 : v; }); for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, p = d[i], q = d[j]; if (p >= 0) a.push(P[i]); if (p <= 0) b.push(P[i]); if (p * q < 0) { const t = p / (p - q), v = P[i].map((x, e) => x + (P[j][e] - x) * t); v.key = v.slice(pz, pz + 3).map((x) => x.toFixed(4)).join() + '|' + v.slice(pm, pm + 2).map((x) => x.toFixed(4)).join(); a.push(v); b.push(v); } } return [a.length > 2 && d.some((v) => v > 0) ? a : null, b.length > 2 && d.some((v) => v < 0) ? b : null]; };
  const emit = (P, r) => { const q = P.map((v) => { const key = r + ':' + v.key; let i = seen.get(key); if (i === undefined) { i = n++; seen.set(key, i); A.forEach((a, k_) => { for (let e = 0; e < a.itemSize; e++) out[k_].push(v[at[k_] + e] + (at[k_] === pm && e === 3 ? r * 32 : 0)); }); } return i; }); for (let i = 1; i + 1 < q.length; i++) idx.push(q[0], q[i], q[i + 1]); };
  for (let t = 0; t < I.length; t += 3) { let L = [[get(I[t]), get(I[t + 1]), get(I[t + 2])]]; for (const [r, F] of R) { const rest = []; for (let P of L) { if (F.some((f) => P.every((p) => f(p) <= 0))) { rest.push(P); continue; } for (const f of F) { const [a, b] = cut(P, f); if (b) rest.push(b); P = a; if (!P) break; } if (P) emit(P, r); } L = rest; } for (const P of L) emit(P, 0); } void N;
  const h = new THREE.BufferGeometry(); A.forEach((a, i) => h.setAttribute(names[i], new THREE.Float32BufferAttribute(out[i], a.itemSize))); h.setIndex(idx); return h;
}

/** Cut long triangles down so a panel, its trim and its lettering all fold along the same lines. */
export function split(g, long = .17, test = () => true) {
  const names = Object.keys(g.attributes), A = names.map((n) => ({ n, k: g.attributes[n].itemSize, a: Array.from(g.attributes[n].array) })), P = A[names.indexOf('position')].a, N = A[names.indexOf('normal')]; let T = Array.from(g.index.array), count = P.length / 3;
  const far = (i, j) => (P[i * 3] - P[j * 3]) ** 2 + (P[i * 3 + 1] - P[j * 3 + 1]) ** 2 + (P[i * 3 + 2] - P[j * 3 + 2]) ** 2 > long * long;
  for (let pass = 0; pass < 6; pass++) {
    const M = new Map(), out = []; let cut = 0; const mid = (i, j) => { const key = i < j ? i * 4194304 + j : j * 4194304 + i; let m = M.get(key); if (m === undefined) { m = count++; M.set(key, m); for (const q of A) for (let e = 0; e < q.k; e++) q.a.push((q.a[i * q.k + e] + q.a[j * q.k + e]) / 2); const o = m * 3, l = Math.hypot(N.a[o], N.a[o + 1], N.a[o + 2]) || 1; N.a[o] /= l; N.a[o + 1] /= l; N.a[o + 2] /= l; } return m; };
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2]; if (!test(P, a, b, c)) { out.push(a, b, c); continue; } const x = far(a, b), y = far(b, c), z = far(c, a), n = x + y + z; if (!n) { out.push(a, b, c); continue; } cut++;
      if (n === 3) { const p = mid(a, b), q = mid(b, c), r = mid(c, a); out.push(a, p, r, p, b, q, r, q, c, p, q, r); } else { const [i, j, k, two] = n === 1 ? x ? [a, b, c, 0] : y ? [b, c, a, 0] : [c, a, b, 0] : !z ? [a, b, c, 1] : !x ? [b, c, a, 1] : [c, a, b, 1]; const p = mid(i, j); if (!two) out.push(i, p, k, p, j, k); else { const q = mid(j, k); out.push(p, j, q, i, p, q, i, q, k); } }
    } T = out; if (!cut) break;
  }
  const h = new THREE.BufferGeometry(); for (const q of A) h.setAttribute(q.n, new THREE.Float32BufferAttribute(q.a, q.k)); h.setIndex(T); h.computeBoundingSphere(); h.computeBoundingBox(); return h;
}
