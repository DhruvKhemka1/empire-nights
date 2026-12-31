// What stands out of the buildings: sills, lintels, belt courses, air conditioners, flower boxes, flags and hanging signs.
// The positions come from the same sums the wall shader uses to draw its windows, so everything lands where it should.
import { picture } from './art.js';
import * as THREE from 'three';
import { lit, U } from './light.js';
import { Kit } from './build.js';
import { hash, clamp } from './core.js';
import { P as STYLES, AC, hi, stoneOf, trimOf, clay } from './facade.js';

export const WN = 13; // numbers per wall: x y z (foot, left end), tx tz (along), length, top, style, seed, r g b, lowest v
/** The street-facing walls of one square. */
export function wallsOf(a, ox, oz, q, qoff) {
  const S = a.b_sty, F = a.b_fac, P = a.b_pos, N = a.b_nrm, C = a.b_col, I = a.b_idx, out = []; if (!I) return new Float32Array(0);
  for (let j = 0; j + 5 < I.length;) {
    const o = I[j]; if (I[j + 1] !== o + 1 || I[j + 2] !== o + 2 || I[j + 3] !== o || I[j + 4] !== o + 2 || I[j + 5] !== o + 3) { j += 3; continue; } j += 6;
    const i = o * 4, st = S[i], fl = S[i + 2]; if (st === 12 || st === 13 || st === 14 || st > 15 || !(fl & 1) || fl & 4) continue;
    let b = 0, v0 = 1e9; for (let k = 0; k < 4; k++) { if (F[i + k * 4] < F[i + b * 4]) b = k; v0 = Math.min(v0, F[i + k * 4 + 1] * .02 - 10); }
    const L = F[i + 2] * .02, top = F[i + 3] * .02 - 10; if (L < STYLES[st][0] * .72 || top < 6) continue;
    const u = F[i + b * 4] * .02, v = F[i + b * 4 + 1] * .02 - 10, l = Math.hypot(N[i], N[i + 2]) || 1, tx = N[i + 2] / l, tz = -N[i] / l, sh = .88 + .24 * S[i + 1] / 255;
    out.push(P[i + b * 4] * q - qoff + ox - tx * u, P[i + b * 4 + 1] * q - qoff - v, P[i + b * 4 + 2] * q - qoff + oz - tz * u, tx, tz, L, top, st, S[i + 1], ...clay(S[i + 1], Math.pow(C[i] / 255, 2.2) * sh, Math.pow(C[i + 1] / 255, 2.2) * sh, Math.pow(C[i + 2] / 255, 2.2) * sh), v0);
  }
  return new Float32Array(out);
}

export const unitBox = () => { const g = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, .5), i = Array.from(g.index.array); i.splice(30, 6); g.setIndex(i); return g; };   // no back: it is in the wall
/** Cut stone, weathered: pale faces, sooty tops. */
export function trimMaterial(noise) {
  return lit(new THREE.MeshStandardMaterial({ roughness: .86 }), (s) => {
    s.uniforms.tN = { value: noise }; s.vertexShader = 'attribute vec4 aTint; varying vec4 vT; varying float vUp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aTint; vUp = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vT; varying float vUp; uniform sampler2D tN;').replace('#include <color_fragment>', 'vec4 n_ = texture2D(tN, vec2(vWPos.x + vWPos.z, vWPos.y * 1.7) * 0.31), m_ = texture2D(tN, vWPos.xz * 0.043 + vWPos.y * 0.03); diffuseColor.rgb = vT.rgb * (0.74 + 0.40 * n_.b) * (0.82 + 0.30 * m_.a) * (vUp > 0.5 ? 0.70 : 1.0);');
  }, 'trim');
}

export function acModel() { // a window unit, seen from the street; +z is out
  const k = new Kit(), W = .60, H = .39, D = .36; k.push(0, .015, -.02, .05, 0, 0).paint(0xffffff, .55, .15, 0, 1); k.col = [.62, .60, .55]; k.box(W, H, D, 0, 0, D / 2, 'b');
  k.paint(0xffffff, .7, .2, 0, 1); k.col = [.25, .25, .24]; k.box(W - .08, H - .09, .006, 0, .045, D + .001, 'b'); k.col = [.40, .395, .37]; for (let i = 0; i < 5; i++) k.box(W - .08, .030, .010, 0, .062 + i * .056, D + .005, 'b'); k.col = [.52, .51, .47]; k.box(.16, H - .09, .012, W / 2 - .13, .045, D + .006, 'b');
  k.paint(0x1a1c1e, .7, .3); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box(.006, .022, D * .55, s * (W / 2 + .001), .10 + i * .055, D * .55); k.pop(); k.paint(0x3a3b3b, .6, .5); for (const s of [-1, 1]) k.bar(s * .2, -.16, .0, s * .2, .02, .26, .009, 4); return k;
}
export function flowerModel() {
  const k = new Kit(); k.paint(0x2c2f2b, .7).box(.86, .15, .19, 0, 0, .12, 'b'); for (let i = 0; i < 26; i++) { const x = -.4 + .8 * hash(i, 1), z = .05 + .16 * hash(i, 2), h = .10 + .20 * hash(i, 3), a = hash(i, 4) * 6.28, w = .055, c = Math.cos(a) * w, s = Math.sin(a) * w, lean = (hash(i, 5) - .3) * .14; k.paint([0x2c4a1e, 0x3b5f28, 0x22391a][i % 3], .85).quad([x - c, .13, z - s], [x + c, .13, z + s], [x + c * .5, .13 + h, z + s * .5 + lean], [x - c * .5, .13 + h, z - s * .5 + lean], true); if (i % 2) { k.paint(0xffffff, .7, 0, 0, 1); k.sphere(.030 + .018 * hash(i, 6), x, .13 + h, z + lean, 5, 3, .8); } }
  for (let i = 0; i < 9; i++) { const x = -.38 + i * .095, l = .10 + .16 * hash(i, 8); k.paint(0x39602a, .85).quad([x - .04, .14, .215], [x + .04, .14, .215], [x + .02, .14 - l, .24], [x - .02, .14 - l, .24], true); } return k;
}
export function poleModel() { return new Kit().paint(0xb9b4a4, .35, .8).tube([[0, 0, 0], [0, 1.45, 1.75]], .026, 6).paint(0xc9a44a, .3, .9).sphere(.055, 0, 1.48, 1.79, 8, 5).paint(0x3b3c3d, .5, .6).box(.16, .3, .08, 0, -.14, 0); }
/** Cloth on the pole, blown along the street. Tint.w: 0 the Stars and Stripes, 1 the city's own colours. */
export function flagGeometry() {
  const p = [], uv = [], id = [], A = 8, B = 14; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const t = .22 + .74 * i / A; p.push(0, 1.45 * t, 1.75 * t); uv.push(j / B, i / A); }
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = i * (B + 1) + j, b = a + B + 1; id.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).map((_, i) => i % 3 === 1 ? .77 : i % 3 === 2 ? -.64 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); return g;
}
export function flagMaterial() {
  const one = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); one.needsUpdate = true;   // only there to make three.js pass the coordinates on
  return lit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8, map: one }), (s) => {
    s.vertexShader = 'attribute vec4 aTint; varying vec4 vT; uniform float uTime;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `
      vec3 objectNormal = vec3(normal); float fb = uv.x, ph = uTime * (2.3 + 0.6 * sin(instanceMatrix[3].x)) + instanceMatrix[3].z, dy = -fb * fb * 0.62 - 0.10 * fb, w = sin(fb * 7.0 - ph) * 0.13 * fb + sin(fb * 13.0 - ph * 1.7 + uv.y * 3.0) * 0.045 * fb, dw = (cos(fb * 7.0 - ph) * 0.91 + cos(fb * 13.0 - ph * 1.7 + uv.y * 3.0) * 0.58) * fb * 0.6; objectNormal = normalize(vec3(-dw * 0.8, normal.y, normal.z) + vec3(0.0, 0.45 * fb, 0.0));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position + vec3(fb * 1.75 * (1.0 - 0.10 * fb), dy, 0.0) + normal * w; vT = aTint;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vT;').replace('#include <map_fragment>', `
      vec2 f = vec2(vMapUv.x, vMapUv.y); vec3 red = vec3(0.42, 0.012, 0.030), blue = vec3(0.018, 0.032, 0.120), white = vec3(0.74, 0.73, 0.70), c;
      if (vT.w < 0.5) { c = mod(floor((1.0 - f.y) * 13.0), 2.0) < 0.5 ? red : white; if (f.x < 0.40 && f.y > 0.4615) { vec2 q = vec2(f.x / 0.40, (f.y - 0.4615) / 0.5385) * vec2(6.0, 5.0); vec2 a = fract(q) - 0.5, b = fract(q + 0.5) - 0.5; bool in_ = q.x > 0.5 && q.x < 5.5 && q.y > 0.5 && q.y < 4.5; float d = min(length(a), in_ ? length(b) : 1.0); c = mix(white, blue, smoothstep(0.13, 0.20, d)); } }
      else c = f.x < 0.333 ? vec3(0.02, 0.07, 0.30) : f.x < 0.667 ? white : vec3(0.62, 0.17, 0.015);
      diffuseColor.rgb = c;`);
  }, 'flag');
}

const WORDS = { pizza: 'PIZZA', deli: 'DELI', restaurant: 'GRILL', cafe: 'COFFEE', bar: 'BAR', pharmacy: 'DRUGS', beauty: 'NAILS', jewelry: 'GOLD', market: 'FRESH', liquor: 'LIQUOR', laundry: 'LAUNDRY', hotel: 'HOTEL', theatre: 'TONIGHT', gym: 'GYM', phones: 'REPAIR', gifts: 'GIFTS', books: 'BOOKS', garage: 'PARK', asian: 'NOODLES', mexican: 'TACOS', burger: 'BURGERS', florist: 'FLOWERS', bakery: 'BAGELS', clinic: 'DENTIST' };
const NEON = [[1, .10, .07], [1, .16, .42], [.10, .72, 1], [.12, 1, .42], [1, .50, .06], [.35, .30, 1], [1, .82, .55]], BOARD = [[.045, .012, .012], [.012, .025, .06], [.010, .045, .030], [.020, .020, .022], [.10, .012, .015], [.22, .19, .13], [.012, .05, .07]];
/** Upright signs that hang over the pavement. Red: the tube. Green: its glow. */
export class Blades {
  constructor(cats) {
    this.of = cats.map((c) => Object.keys(WORDS).indexOf(c)); this.tex = picture('blades', () => this._draw());
  }
  _draw() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1536; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
    Object.values(WORDS).forEach((w, i) => { const x = i % 8 * 128, y = (i >> 3) * 512, n = w.length, h = Math.min(92, 430 / n), top = 256 - (n - 1) * h / 2; for (const pass of [0, 1]) { g.save(); g.beginPath(); g.rect(x, y, 128, 512); g.clip(); g.globalCompositeOperation = 'lighter'; const col = pass ? '#f00' : '#0f0'; g.strokeStyle = g.fillStyle = col; g.shadowColor = pass ? 'transparent' : col; g.shadowBlur = pass ? 0 : 20; for (let r = 0; r < (pass ? 1 : 2); r++) { g.lineWidth = pass ? 5 : 9; g.strokeRect(x + 14, y + 14, 100, 484); g.font = `900 ${h * 1.02 | 0}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; [...w].forEach((ch, j) => { g.save(); g.translate(x + 64, y + top + j * h + 3); g.scale(Math.min(1.15, 78 / g.measureText(ch).width), 1); g.fillText(ch, 0, 0); g.restore(); }); } g.restore(); } });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.flipY = false; return t;
  }
  geometry() { // thin box standing out from the wall: x across, z out, y up; the two broad faces carry the sign
    const p = [], n = [], uv = [], id = [], q = (V, N, t) => { const o = p.length / 3; V.forEach((v, i) => { p.push(...v); n.push(...N); uv.push(...(t ? t[i] : [-1, -1])); }); id.push(o, o + 1, o + 2, o, o + 2, o + 3); }, X = .08, a = .16, b = .84, H = 2.7, T = [[0, 1], [1, 1], [1, 0], [0, 0]];
    q([[X, 0, b], [X, 0, a], [X, H, a], [X, H, b]], [1, 0, 0], T); q([[-X, 0, a], [-X, 0, b], [-X, H, b], [-X, H, a]], [-1, 0, 0], T); q([[-X, 0, b], [X, 0, b], [X, H, b], [-X, H, b]], [0, 0, 1]); q([[-X, H, b], [X, H, b], [X, H, a], [-X, H, a]], [0, 1, 0]); q([[-X, 0, a], [X, 0, a], [X, 0, b], [-X, 0, b]], [0, -1, 0]);
    for (const y of [.35, H - .35]) { q([[.02, y, 0], [.02, y + .05, 0], [.02, y + .05, a], [.02, y, a]], [1, 0, 0]); q([[-.02, y, a], [-.02, y + .05, a], [-.02, y + .05, 0], [-.02, y, 0]], [-1, 0, 0]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); return g;
  }
  material() {
    const pal = (A) => A.map((c) => `vec3(${c.map((v) => v.toFixed(3)).join(',')})`).join(',');
    return lit(new THREE.MeshStandardMaterial({ roughness: .4, map: this.tex }), (s) => {
      s.vertexShader = 'attribute vec4 aTint; varying vec4 vT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aTint;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec4 vT; const vec3 NE[7] = vec3[7](${pal(NEON)}); const vec3 BO[7] = vec3[7](${pal(BOARD)});`)
        .replace('#include <map_fragment>', `vec3 sG = vec3(0.0), ne = NE[int(vT.y + 0.5)]; diffuseColor.rgb = BO[int(vT.z + 0.5)];
          if (vMapUv.x > -0.5) { vec2 k = texture2D(map, (vec2(mod(vT.x, 8.0), floor(vT.x / 8.0)) + clamp(vMapUv, 0.004, 0.996)) / vec2(8.0, 3.0)).rg; float fl = vT.w < 0.12 ? 0.25 + 0.75 * step(0.25, fract(uTime * 2.7 + sin(uTime * 11.0) + vT.w * 30.0)) : 1.0, on = mix(0.10, 1.0, uNight) * fl; diffuseColor.rgb = mix(diffuseColor.rgb, mix(ne, vec3(0.8), 0.55), k.r); sG = (mix(ne, vec3(1.0), 0.45) * k.r * 1.5 + ne * k.g * k.g * 0.55) * on; }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += sG;');
    }, 'blade');
  }
}

/** Refill everything on the walls within reach of (X, Z). */
export function dress(squares, P, X, Z, k) {
  const R = 92 * k, list = []; for (const n of ['trim', 'ac', 'flower', 'pole', 'flag']) P[n].begin();
  for (const e of squares) { const W = e.walls; if (!W) continue; for (let i = 0; i < W.length; i += WN) { const tx = W[i + 3], tz = W[i + 4], dx = X - W[i], dz = Z - W[i + 2]; if (dx * -tz + dz * tx < -15) continue; const s = clamp(dx * tx + dz * tz, 0, W[i + 5]), a = dx - tx * s, b = dz - tz * s, d = a * a + b * b; if (d < R * R) list.push([d, W, i, dx * tx + dz * tz, Math.sqrt(R * R - (dx * -tz + dz * tx) ** 2)]); } }
  list.sort((a, b) => a[0] - b[0]);
  for (const [d, W, i, s0, reach] of list) {
    const [x, y, z, tx, tz, L, top, st, sd, r, g, b, v0] = W.subarray(i, i + WN), S = STYLES[st], curtain = st === 7 || st === 8 || st === 4; if (curtain) continue;
    const nb = Math.max(1, Math.floor(L / S[0] + .5)), bw = L / nb, par = top > 9 ? 1.15 : .7, gf = Math.min(S[5], top * .55), nf = Math.max(1, Math.floor((top - gf - par) / S[1] + .5)), fh = Math.max((top - gf - par) / nf, 2.4), sill = S[4], wh = Math.min(S[3], fh - sill - .25), ww = Math.min(S[2], bw * .8);
    const trimmed = st <= 2 || st === 5 || st === 10 || st === 6, c = trimOf(sd, [r, g, b]), stone = stoneOf(sd), yaw = Math.atan2(-tz, tx), put = (p, u, v, w, h, q, C, o = 0) => p.add(x + tx * u - tz * o, y + v, z + tz * u + tx * o, yaw, w, h, q, C[0], C[1], C[2]);
    if (trimmed && v0 < gf - 1) put(P.trim, L / 2, gf - .21, L, .32, .12, stone);
    if (trimmed && L > 12 && v0 < 4 && top > 14 && hi(sd, st, 0, 31) < (st === 10 ? .8 : st === 5 ? .34 : .12)) { const n = st === 10 || L > 34 ? 3 : 1; for (let f = 0; f < n; f++) { const u = L * (f + 1) / (n + 1), v = Math.max(gf + .5, 5.6), px = x + tx * u, pz = z + tz * u, side = tx * .8 + tz * .6 > 0 ? 1 : -1; P.pole.add(px, y + v, pz, yaw); P.flag.add(px, y + v, pz, yaw, side, 1, 1, 1, 1, 1, f === 1 || (n === 1 && sd % 4 === 0) ? 1 : 0); } }
    if (trimmed && st !== 6 && L > 5 && v0 < 1 && d < 80 * 80 && hi(sd, st, 3, 41) < .6) { const pc = hi(sd, 1, 2, 42) < .5 ? [.045, .05, .05] : hi(sd, 1, 2, 42) < .75 ? [.09, .20, .16] : [.16, .13, .11], u = hi(sd, 4, 1, 43) < .5 ? .16 : L - .16; put(P.trim, u, .1, .10, top - 1.1, .10, pc); for (let v = 2.6; v < Math.min(top - 2, 30); v += 3.6) put(P.trim, u, v, .17, .06, .13, pc); }   // a downpipe and its brackets
    if (trimmed && d < 45 * 45 && L > 6 && hi(sd, st, 5, 44) < .35) { const u = L * (.2 + .6 * hi(sd, 6, 1, 45)), h = 3 + 6 * hi(sd, 7, 1, 46); put(P.trim, u, gf + .4, .022, Math.min(h, top - gf - 1.5), .022, [.02, .02, .022]); put(P.trim, u - .6, gf + .4, 1.2, .022, .022, [.02, .02, .022]); }   // and a cable somebody ran up the front
    const f1 = Math.min(nf, Math.ceil((44 - gf) / fh)), b0 = clamp(Math.floor((s0 - reach) / bw), 0, nb), b1 = clamp(Math.ceil((s0 + reach) / bw), 0, nb), near = d < 75 * 75;
    if (st === 6 && r < g * 1.22) for (let f = 0; f < f1; f++) { const v = gf + (f + 1) * fh; if (v > top - par * .5 || v < v0 + 1) continue; put(P.trim, L / 2, v - .30, L, .24, .20, [r, g, b]); if (d < 60 * 60) for (let q = b0; q <= b1; q++) put(P.trim, clamp(q * bw, .16, L - .16), v - fh + .02, .20, fh - .34, .13, [r, g, b]); }   // iron columns and the moulding they carry
    for (let f = 0; f < f1; f++) { const v = gf + f * fh + sill; if (v < v0 + .3 || v + wh > top - par * .86) continue;
      for (let q = b0; q < b1; q++) { const u = (q + .5) * bw;
        if (trimmed) { put(P.trim, u, v - .12, ww + .18, .12, .10, c); put(P.trim, u, v + wh, ww + .28, .26, .05, c); } else if (st === 16) put(P.trim, u, v - .10, ww + .30, .10, .10, c); else if (st !== 15) put(P.trim, u, v - .06, ww + .08, .06, .05, st === 3 ? [.36, .35, .33] : stone);
        if (near && hi(q, f, sd, 5) < AC[st]) { const t = hi(q, f, sd, 6); P.ac.add(x + tx * u, y + v, z + tz * u, yaw, 1, 1, 1, 1 - .25 * t, 1 - .28 * t, 1 - .36 * t); } else if (near && st < 2 && f < 4 && hi(q, f, sd, 9) < (st ? .035 : .12)) P.flower.add(x + tx * u, y + v, z + tz * u, yaw, 1, 1, 1, ...[[.75, .06, .05], [.80, .30, .45], [.85, .70, .12], [.80, .78, .75], [.45, .12, .50]][hi(sd, 1, 1, 9) * 4.99 | 0]); } }
  }
  for (const n of ['trim', 'ac', 'flower', 'pole', 'flag']) P[n].end();
}
