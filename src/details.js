// The small stuff that makes a street look lived in: lawn rails, park benches and lamps, leaves in the gutter, crates outside
// the greengrocer, tags on the shutters. Each square is looked over once when it arrives, one step per frame, and what was
// found is kept with its other street furniture (e.props) as rows of eight: x y z yaw a b c d. Local +z points at the street.
import * as THREE from 'three';
import { hash, clamp } from './core.js';
import { Kit, Pool } from './build.js';
import { lit } from './light.js';
import { picture } from './art.js';
import { P as STYLES } from './facade.js';

const N = 8, TAU = Math.PI * 2, pick = (L, h) => L[Math.min(L.length - 1, h * L.length | 0)];
export const RAIL = .58;

// ---------------------------------------------------------------- looking a square over
/** Kerb faces: foot x y z, direction along, length, and the way to the road. */
function kerbs(a, ox, oz, q, off) {
  const I = a.g_idx, S = a.g_sur, P = a.g_pos, M = a.g_nrm, out = []; if (!I) return out;
  for (let j = 0; j + 5 < I.length; j += 3) {
    const o = I[j], i = o * 4; if (S[i] !== 12 || Math.abs(M[i + 1]) > 64 || I[j + 1] !== o + 1 || I[j + 2] !== o + 2) continue;
    const x0 = P[i] * q - off + ox, y0 = P[i + 1] * q - off, z0 = P[i + 2] * q - off + oz, x1 = P[i + 4] * q - off + ox, y1 = P[i + 5] * q - off, z1 = P[i + 6] * q - off + oz, L = Math.hypot(x1 - x0, z1 - z0), m = Math.hypot(M[i], M[i + 2]) || 1;
    if (L > .4 && P[i + 9] * q - off - y1 < .5) out.push([x0, y0, z0, (x1 - x0) / L, (z1 - z0) / L, L, M[i] / m, M[i + 2] / m, (y1 - y0) / L]);
  }
  return out;
}
/** The outline of every lawn: from, to, and the way out of it. */
function lawns(a, ox, oz, q, off, T) {
  const I = a.g_idx, S = a.g_sur, P = a.g_pos, E = new Map(), out = []; if (!I) return out;
  for (let j = 0; j < I.length; j += 3) if (S[I[j] * 4] === 3) for (let e = 0; e < 3; e++) {
    const u = I[j + e] * 4, v = I[j + (e + 1) % 3] * 4, w = I[j + (e + 2) % 3] * 4, A = P[u] * 65536 + P[u + 2], B = P[v] * 65536 + P[v + 2], k = A < B ? A + '_' + B : B + '_' + A, o = E.get(k); if (o) o[0]++; else E.set(k, [1, u, v, w]);
  }
  const lo = off + .03, hi = off + T - .03;
  for (const [n, u, v, w] of E.values()) {
    if (n > 1) continue; const x0 = P[u] * q, z0 = P[u + 2] * q, x1 = P[v] * q, z1 = P[v + 2] * q; if ((x0 < lo && x1 < lo) || (x0 > hi && x1 > hi) || (z0 < lo && z1 < lo) || (z0 > hi && z1 > hi)) continue;
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < .25) continue; let nx = (z1 - z0) / L, nz = -(x1 - x0) / L; if ((P[w] * q - x0) * nx + (P[w + 2] * q - z0) * nz > 0) { nx = -nx; nz = -nz; }
    out.push([x0 - off + ox, P[u + 1] * q - off, z0 - off + oz, x1 - off + ox, P[v + 1] * q - off, z1 - off + oz, L, nx, nz]);
  }
  return out;
}
/** Windowless side walls that show: foot x y z, along, length, top, lowest visible height. */
function blanks(a, ox, oz, q, off) {
  const S = a.b_sty, F = a.b_fac, P = a.b_pos, M = a.b_nrm, I = a.b_idx, out = []; if (!I) return out;
  for (let j = 0; j + 5 < I.length;) {
    const o = I[j]; if (I[j + 1] !== o + 1 || I[j + 2] !== o + 2 || I[j + 3] !== o || I[j + 4] !== o + 2 || I[j + 5] !== o + 3) { j += 3; continue; } j += 6;
    const i = o * 4, fl = S[i + 2]; if (!(fl & 2) || fl & 4 || S[i] > 12 || [4, 7, 8].includes(S[i])) continue; let b = 0, v0 = 1e9; for (let k = 0; k < 4; k++) { if (F[i + k * 4] < F[i + b * 4]) b = k; v0 = Math.min(v0, F[i + k * 4 + 1] * .02 - 10); }
    const L = F[i + 2] * .02, top = F[i + 3] * .02 - 10; if (L < 6 || top - v0 < 4) continue;
    const u = F[i + b * 4] * .02, v = F[i + b * 4 + 1] * .02 - 10, l = Math.hypot(M[i], M[i + 2]) || 1, tx = M[i + 2] / l, tz = -M[i] / l; out.push([P[i + b * 4] * q - off + ox - tx * u, P[i + b * 4 + 1] * q - off - v, P[i + b * 4 + 2] * q - off + oz - tz * u, tx, tz, L, top, v0]);
  }
  return out;
}

const OLD = new Set([0, 1, 2, 5, 6, 11, 12, 16]);
export class Survey {
  constructor(street) { this.s = street; this.c = street.c; this.q = []; }
  add(e, a) { this.q.push([e, a, 0]); }
  /** One step of one square per frame. */
  work() { const t = this.q[0]; if (!t) return; const [e, a, i] = t; if (e.state !== 'live') { this.q.shift(); return; } this[['_kerb', '_lawn', '_shops', '_walls'][i]](e, a); if (++t[2] > 3) { this.q.shift(); this.s.fresh = true; } }
  finish() { while (this.q.length) this.work(); }
  _put(e, k, L) { if (L.length) e.props[k] = { n: N, a: new Float32Array(L) }; }
  _solid(e, x, z, r, h, kind, y) { const L = this.s.solid.get(e.k); if (L) L.push([x, z, r, h, kind, y]); }
  _org(e) { const { q, qoff } = this.c.meta, T = this.c.T; return [e.t.R.x0 + e.t[0] * T, e.t.R.z0 + e.t[1] * T, q, qoff, T]; }

  _kerb(e, a) {
    const D = [], L = [], G = [], C = [], B = [], K = [], M = [], tr = e.props.p_tree?.a || [], near = (x, z, r) => { for (let i = 0; i < tr.length; i += 6) if ((tr[i] - x) ** 2 + (tr[i + 2] - z) ** 2 < r * r) return true; return false; }, last = { d: [], b: [], k: [], c: [] }, apart = (l, x, z, r) => { for (const p of l) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < r * r) return false; l.push([x, z]); return true; };
    for (const [x, y, z, tx, tz, len, nx, nz, sl] of kerbs(a, ...this._org(e))) {
      const n = Math.max(1, Math.round(len / 3)), yaw = Math.atan2(nx, nz);
      for (let i = 0; i < n; i++) {
        const u = (i + .5) / n * len, px = x + tx * u, pz = z + tz * u, py = this.c.terrain(px + nx * .3, pz + nz * .3) + .004, h = hash(px, pz), g = hash(px, pz, 3), o = (d) => [px + nx * d, pz + nz * d], put = (A, d, h_, ...r) => { const [a_, b_] = o(d); A.push(a_, py + h_, b_, yaw, ...r); };
        if (this.c.surface(...o(1)) !== 1) continue; const leafy = near(px, pz, 9);
        if (h < (leafy ? .72 : .16)) put(D, .02, .006, len / n / 3 * 1.15, (leafy ? .75 : .45) + .5 * g, g, 0);
        if (g < .30) put(L, .12, .01, .8 + h * .5, h * 6.99 | 0, 0, 0);
        if (h > .955 && apart(last.d, px, pz, 34)) put(G, .02, .008, 1, 0, 0, 0);
        const w = this.c.surface(...o(-1)) === 2, wide = w && this.c.surface(...o(-3.4)) === 2;
        if (w && g > .993 && apart(last.b, px, pz, 90)) { const [bx, bz] = o(1.05); put(B, 1.05, 0, 1, 0, 0, 0); for (const s of [-1.7, 1.75]) C.push(bx + tx * s, py, bz + tz * s, g * 6, 1, 0, 0, 0); this._solid(e, bx, bz, .5, 1, 'barrier', py); }
        else if (w && g > .987 && apart(last.c, px, pz, 40)) put(C, .35, 0, 1, 0, 0, 0);
        if (wide && h > .93 && h < .945 && apart(last.k, px, pz, 130)) { const [kx, kz] = o(-.75); K.push(kx, py + .15, kz, yaw + Math.PI / 2, 1, hash(kx) * 3.99 | 0, 0, 0); this._solid(e, kx, kz, .32, 2.9, 'kiosk', py); }
        else if (wide && h > .905 && h <= .93 && apart(last.k, px, pz, 45)) { const [kx, kz] = o(-.5); M.push(kx, py + .15, kz, yaw + Math.PI, 1, 0, 0, 0); this._solid(e, kx, kz, .15, 1.6, 'meter', py); }
      }
    }
    this._put(e, 'd_drift', D); this._put(e, 'd_litter', L); this._put(e, 'd_drain', G); this._put(e, 'd_cone', C); this._put(e, 'd_barrier', B); this._put(e, 'd_kiosk', K); this._put(e, 'd_meter', M);
  }

  _lawn(e, a) {
    const R = [], B = [], L = [], S = [], W = [], c = this.c, far = (A, x, z, r) => { for (let i = 0; i < A.length; i += N) if ((A[i] - x) ** 2 + (A[i + 2] - z) ** 2 < r * r) return false; return true; };
    for (const [x0, y0, z0, x1, y1, z1, len, nx, nz] of lawns(a, ...this._org(e))) {
      const tx = (x1 - x0) / len, tz = (z1 - z0) / len, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, out = c.surface(mx + nx, mz + nz), out2 = c.surface(mx + nx * 2.6, mz + nz * 2.6), yaw = Math.atan2(nx, nz); if (out === 3 || out === 7 || out === 0) continue;
      const n = Math.max(1, Math.ceil(len / 2.3)); for (let i = 0; i < n; i++) { const t = (i + .5) / n, px = x0 + (x1 - x0) * t - nx * .10, pz = z0 + (z1 - z0) * t - nz * .10; R.push(px, y0 + (y1 - y0) * t, pz, yaw, len / n, 0, 0, 0); }
      const park = out > 3 && out2 > 3 && out2 !== 7, m = Math.max(1, Math.floor(len / 2.05));
      for (let i = 0; i < m; i++) { const t = (i + .5) / m, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t, py = y0 + (y1 - y0) * t, run = hash(Math.floor(px / 13), Math.floor(pz / 13));
        if (park) { const bx = px + nx * .52, bz = pz + nz * .52;
          if (far(L, px, pz, 17)) { L.push(px + nx * .22, py, pz + nz * .22, yaw, 1, 0, 0, 0); this._solid(e, px + nx * .22, pz + nz * .22, .13, 4, 'lamp', py); }
          else if (far(W, px, pz, 24)) { W.push(px + nx * .45, py, pz + nz * .45, yaw, 1, 0, 0, 0); this._solid(e, px + nx * .45, pz + nz * .45, .3, .9, 'bin', py); }
          else if (len > 1.1 && run < .56 && far(B, bx, bz, 1.98) && far(L, bx, bz, 1.2) && far(W, bx, bz, 1.4)) { B.push(bx, py, bz, yaw, 1, 0, 0, 0); for (const s of [-.55, .55]) this._solid(e, bx + tx * s, bz + tz * s, .3, .8, 'bench', py); } }
        if (run > .38 && hash(px, pz, 5) < .62) { const d = .75 + .5 * hash(px, pz, 6), sx = px - nx * d, sz = pz - nz * d; if (c.surface(sx - nx * .5, sz - nz * .5) === 3) S.push(sx, py, sz, hash(px, pz, 7) * TAU, .75 + .6 * hash(px, pz, 8), run * 9 % 1, 0, 0); } }
    }
    this._put(e, 'd_rail', R); this._put(e, 'd_bench', B); this._put(e, 'd_plamp', L); this._put(e, 'd_shrub', S); this._put(e, 'd_pbin', W);
  }

  _shops(e) {
    const p = e.props.shops, cats = this.c.meta.cats, O = [[], [], [], [], [], [], [], []], T = []; if (!p) return;
    for (let i = 0; i < p.a.length; i += p.n) {
      const [x, y, z, yaw, W, cat, seed, H] = p.a.subarray(i, i + p.n), n = cats[cat], s = Math.sin(yaw), c = Math.cos(yaw), h = hash(seed, 41), g = hash(seed, 42), posh = seed >= 1; if (!(cat >= 0) || W < 3 || ['lobby', 'garage', 'bank', 'office', 'theatre', 'hotel'].includes(n)) continue;
      const at = (u, d) => [x + c * u + s * d, z - s * u + c * d], room = [2.6, 3.6].map((d) => this.c.surface(...at(0, d)) === 2), put = (k, u, d, turn = 0, r = 0, v = 0) => { const [px, pz] = at(u, d), py = this.c.ground(px, pz); O[k].push(px, py, pz, yaw + turn, 1, v, 0, 0); if (r) this._solid(e, px, pz, r, 1, 'ware', py); }, side = (g < .5 ? -1 : 1), end = side * (W / 2 - 1.15);
      if (shut(seed, cat, n)) { T.push(x + s * .12, y + 1.62, z + c * .12, yaw, Math.min(W - .9, 4.2), Math.min(1.9, (W - .9) / 2), hash(seed, 43) * 3.99 | 0, hash(seed, 44)); if (room[0] && g > .45) put(5, end, .55, 0, .5); continue; }
      if (!room[0]) continue;
      if (['market', 'deli'].includes(n) && h < (n === 'market' ? .9 : .5)) { put(0, end, .52, 0, .55); if (W > 5.6) put(0, end - side * 2.1, .52, 0, .55); }
      else if (n === 'florist') { put(1, end, .5, 0, .5); if (W > 5) put(1, -end, .5, 0, .5); }
      else if (n === 'hardware') put(5, end, .6, 0, .5); else if (['gifts', 'phones'].includes(n) || (['fashion', 'clothes', 'shoes'].includes(n) && !posh && h < .3)) put(g < .6 ? 2 : 3, end, .6, 0, .5, h * 5.99 | 0);
      else if (room[1] && ['cafe', 'restaurant', 'bar', 'bakery', 'mexican', 'asian', 'pizza'].includes(n) && h < .34) { for (let u = -W / 2 + 1; u < W / 2 - .9; u += 1.75) if (Math.abs(u) > .8) put(4, u, .72, 0, .42, g * 3.99 | 0); }
      if (room[1] && h > .72 && h < .88) put(6, -end, 1.25, Math.PI / 2 + (g - .5) * .5, .3, seed * 97 % 1 * 5.99 | 0);
      if (room[1] && !posh && h > .42 && h < .62) put(7, -end * .8, .95);
    }
    'fruit flower rack luggage table boxes board hatch'.split(' ').forEach((n, i) => this._put(e, 'd_' + n, O[i])); this.T = T;
  }

  _walls(e, a) {
    const T = this.T || [], S = [], D = [], M = [], shops = e.props.shops, c = this.c, clear = (x, z) => { if (shops) for (let i = 0; i < shops.a.length; i += shops.n) { const q = shops.a, dx = x - q[i], dz = z - q[i + 2]; if (Math.abs(dx) + Math.abs(dz) < 14 && Math.abs(dx * Math.cos(q[i + 3]) - dz * Math.sin(q[i + 3])) < q[i + 4] / 2 + .5 && Math.abs(dx * Math.sin(q[i + 3]) + dz * Math.cos(q[i + 3])) < 1.5) return false; } return true; };
    const W = e.walls; if (W) for (let i = 0; i < W.length; i += 13) {
      const [x, y, z, tx, tz, L, , st, sd, , , , v0] = W.subarray(i, i + 13); if (!OLD.has(st) || v0 > .6) continue; const yaw = Math.atan2(-tz, tx), nb = Math.max(1, Math.floor(L / STYLES[st][0] + .5)), bw = L / nb, gap = bw - Math.min(STYLES[st][2], bw * .8), at = (u, o) => [x + tx * u - tz * o, z + tz * u + tx * o];
      for (let q = 1; q < nb; q++) { const h = hash(x + q, z, 51); if (h > (st === 11 || st === 16 ? .34 : st === 0 ? .05 : .17)) continue; const [px, pz] = at(q * bw, .02); if (!clear(px, pz)) continue; const w = clamp(gap - .1, .5, 1.5) * (.75 + .25 * hash(px, 1)), k = hash(px, pz, 52); T.push(px, y + 1.05 + .6 * k, pz, yaw, w, w * .5, k > .72 && gap > 1.3 ? 8 + (k * 40 | 0) % 2 : 4 + (k * 37 | 0) % 4, hash(px, pz, 53)); }
      const h = hash(sd, x, z), [sx, sz] = at(clamp(L * .5 + (h - .5) * L * .7, .6, L - .6), .02); if (L > 7 && h < .34 && clear(sx, sz)) S.push(sx, c.ground(sx - tz * .4, sz + tx * .4) + .62, sz, yaw, 1, h < .17 ? 1 : 0, 0, 0);
      if (st <= 2 && h > .55) M.push(...((p) => [p[0], y + 5.4 + 3 * hash(sd, 3), p[1]])(at(L * hash(sd, 4), .02)), yaw, .8 + .3 * h, 0, 0, 0);
    }
    for (const [x, y, z, tx, tz, L, top, v0] of blanks(a, ...this._org(e))) {
      const yaw = Math.atan2(-tz, tx), h = hash(x, z, 61), g = hash(x, z, 62), at = (u, o) => [x + tx * u - tz * o, z + tz * u + tx * o], H = top - v0;
      if (H > 8 && L > 8 && h < .34) { const w = Math.min(L - 2, (H - 2.5) * 1.7, 15) * .92, [px, pz] = at(L / 2, .03); D.push(px, y + v0 + Math.max(H - w * .5 - 2, 1) - 0 + w * .25, pz, yaw, w, w * .5, 10 + (g * 5.99 | 0), g); }
      if (v0 < .5) for (let u = 1.8; u < L - 1.6; u += 3.4) { const k = hash(x + u, z, 63); if (k > .5) continue; const [px, pz] = at(u, .025), w = 1.5 + 1.8 * hash(px, pz); T.push(px, y + 1.1 + .35 * hash(pz), pz, yaw, w, w * .5, k < .3 ? k * 13.3 | 0 : k < .42 ? 4 + (k * 60 | 0) % 4 : 8 + (k * 60 | 0) % 2, hash(px, pz, 64)); }
    }
    this.T = null; this._put(e, 'd_tag', T); this._put(e, 'd_ad', D); this._put(e, 'd_pipe', S); this._put(e, 'd_dish', M);
  }
}
/** Shops that stay behind their shutter all day. */
export const shut = (seed, cat, n) => cat >= 0 && seed < 1 && !['lobby', 'garage', 'bank', 'office', 'theatre', 'hotel', 'deli'].includes(n) && hash(seed, 21) < (n === 'vacant' ? .8 : .10);

// ---------------------------------------------------------------- the things themselves
const SKIN = {
  rail() { const k = new Kit().paint(0x0d100f, .45, .4); k.box(1, .022, .03, 0, .09, 0, 'lrdb').box(1, .03, .04, 0, RAIL - .03, 0, 'lrd'); for (let i = 0; i < 10; i++) k.box(.007, RAIL - .12, .016, -.45 + i * .1, .1, 0, 'td'); k.box(.018, RAIL + .05, .045, -.5, 0, 0, 'd'); return k; },
  bench() { const k = new Kit().paint(0x15181a, .5, .5); for (const x of [-.9, 0, .9]) { k.box(.05, .42, .05, x, 0, -.18, 'd').box(.05, .42, .05, x, 0, .2, 'd').box(.05, .05, .46, x, .38, .01); k.push(x, .42, -.2, -.22, 0, 0).box(.05, .46, .04).pop(); k.tube([[x, .42, .22], [x, .64, .2], [x, .66, .0], [x, .66, -.24]], .018, 5); } k.paint(0x4c3a26, .75); for (let i = 0; i < 5; i++) k.box(1.94, .03, .075, 0, .43, .22 - i * .092); for (let i = 0; i < 4; i++) k.push(0, .5 + i * .108, -.215 - i * .024, -.22, 0, 0).box(1.94, .085, .028).pop(); return k; },
  plamp() { const k = new Kit().paint(0x121614, .45, .5); k.lathe([[.17, 0], [.17, .10], [.12, .16], [.13, .52], [.075, .62], [.05, .8], [.042, 2.95], [.07, 3.0], [.05, 3.08], [.09, 3.2], [.12, 3.24], [0, 3.25]], 10); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; k.bar(Math.cos(a) * .11, 3.24, Math.sin(a) * .11, Math.cos(a) * .17, 3.62, Math.sin(a) * .17, .008, 3); } k.lathe([[.19, 3.62], [.2, 3.66], [.12, 3.78], [.03, 3.84], [.03, 3.94], [0, 3.96]], 10); k.paint(0xfff0d0, .3, 0, -6).lathe([[.10, 3.25], [.155, 3.44], [.165, 3.62]], 10); return k; },
  pbin() { const k = new Kit().paint(0x14201a, .5, .4); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; k.push(0, 0, 0, 0, -a, 0).box(.012, .78, .032, .29, .05, 0, 'td').pop(); } k.lathe([[.27, .04], [.30, .05], [.30, .1]], 14).lathe([[.31, .8], [.325, .84], [.31, .88], [.24, .88]], 14); k.paint(0x090a0b, .6).lathe([[.25, .06], [.26, .84]], 12).lathe([[.26, .84], [.18, .74], [0, .7]], 12); return k; },
  shrub() { const k = new Kit(); k.paint(0x1d2a12, .95).sphere(.27, 0, .16, 0, 7, 5, .7); for (let i = 0; i < 118; i++) { const a = hash(i, 1) * TAU, u = hash(i, 2) * 1.35 + .1, r = .30 + .22 * hash(i, 3), x = Math.cos(a) * Math.sin(u) * r * 1.35, z = Math.sin(a) * Math.sin(u) * r * 1.35, y = .06 + Math.cos(u) * r * .95, s = .075 + .05 * hash(i, 4), t = hash(i, 5) * TAU, c = Math.cos(t) * s, d = Math.sin(t) * s, l = .03 + .08 * hash(i, 6); k.paint(pick([0x33491f, 0x3f5a28, 0x26391a, 0x4c6330], hash(i, 7)), .75); const o = k.p.length / 3, nx = x / r, ny = .55 + y, nz = z / r, m = Math.hypot(nx, ny, nz); for (const [e, f, g] of [[-c, 0, -d], [c * .1 - d * .5, l * .3, d * .1 + c * .5], [c, l, d], [c * .1 + d * .5, l * .3, d * .1 - c * .5]]) k.vert(x + e, y + f, z + g, nx / m, ny / m, nz / m); k.i.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 2, o + 1, o, o + 3, o + 2); } return k; },
  tuft() { const k = new Kit(); for (let i = 0; i < 60; i++) { const a = hash(i, 11) * TAU, r = Math.sqrt(hash(i, 12)) * .78, x = Math.cos(a) * r, z = Math.sin(a) * r, t = hash(i, 13) * TAU, w = .006 + .005 * hash(i, 14), h = .025 + .065 * hash(i, 15), b = .05 * hash(i, 16), c = Math.cos(t), s = Math.sin(t), v = .55 + .7 * hash(i, 17); k.mat = [.9, 0, 0, 1]; const o = k.p.length / 3; k.col = [v * .8, v * .8, v * .7]; k.vert(x - c * w, 0, z - s * w, 0, 1, 0); k.vert(x + c * w, 0, z + s * w, 0, 1, 0); k.col = [v * 1.3, v * 1.3, v * 1.2]; k.vert(x + s * b, h, z - c * b, 0, 1, 0); k.i.push(o, o + 1, o + 2, o, o + 2, o + 1); } return k; },
  drift() { const k = new Kit(); for (let i = 0; i < 120; i++) { const q = Math.pow(hash(i, 21), 2.1), x = (hash(i, 22) - .5) * 3.1, z = .03 + q * .95, s = .026 + .028 * hash(i, 23), a = hash(i, 24) * TAU, c = Math.cos(a) * s, d = Math.sin(a) * s, y = .004 + (1 - q) * .055 * hash(i, 25), t = .022 * hash(i, 26), v = .45 + .8 * hash(i, 27), r = hash(i, 28); k.paint(0xffffff, .85, 0, 0, 1); k.col = r < .2 ? [v * .55, v * .5, v * .6] : [v, v * (r < .45 ? 1.3 : 1), v]; k.quad([x - c * 1.3, y, z - d * 1.3], [x - d * .8, y + t, z + c * .8], [x + c * 1.3, y + t * .4, z + d * 1.3], [x + d * .8, y + t, z - c * .8]); } return k; },
  litter() { const k = new Kit(), flat = (x, z, w, d, a, c) => { const e = Math.cos(a), f = Math.sin(a), q = (u, v, y) => [x + e * u - f * v, y, z + f * u + e * v]; k.paint(c, .8).quad(q(-w, d, .006), q(w, d, .02), q(w * .9, -d, .008), q(-w, -d, .016)); }; flat(-.5, .1, .10, .07, .5, 0xd8d4c8); flat(.35, .3, .06, .045, 1.9, 0xb23a2c); flat(.62, .04, .045, .03, .3, 0x3d6fb0); flat(-.1, .22, .03, .02, 2.2, 0xe8e4d6); k.push(.05, .035, .08, 0, .7, 1.5).paint(0xe9e5da, .6).lathe([[.027, 0], [.036, .10]], 9).paint(0x2a2a2a, .5).lathe([[.038, .10], [.036, .115], [0, .117]], 9).pop(); k.push(-.28, .034, .06, 0, -.4, 1.55).paint(0x7fa7a0, .25).cyl(.031, .031, .17, 8).pop(); k.paint(0x16181a, .5).sphere(.10, .95, .05, .1, 7, 4, .5); for (let i = 0; i < 6; i++) flat(-.8 + i * .31, .03 + .3 * hash(i, 4), .012, .006, i, 0xcfc6b0); return k; },
  drain() { const k = new Kit(); k.paint(0x070707, .9).quad([-.48, .001, .55], [.48, .001, .55], [.48, .001, .02], [-.48, .001, .02]); k.paint(0x2f2b28, .6, .6).box(1.04, .012, .05, 0, 0, .56, 'd').box(1.04, .012, .05, 0, 0, .02, 'd').box(.05, .012, .56, -.5, 0, .29, 'd').box(.05, .012, .56, .5, 0, .29, 'd'); for (let i = 0; i < 11; i++) k.box(.035, .010, .52, -.42 + i * .084, 0, .29, 'dfb'); k.box(.96, .008, .03, 0, 0, .29, 'd'); k.paint(0x060606, .9).quad([-.46, .02, .012], [.46, .02, .012], [.46, .11, .012], [-.46, .11, .012]); k.paint(0x3a3430, .6, .5).box(1.1, .035, .02, 0, .11, .0).box(.05, .13, .02, -.5, 0, 0).box(.05, .13, .02, .5, 0, 0); return k; },
  cone() { const k = new Kit().paint(0x17181a, .8).box(.36, .035, .36); k.paint(0xd2430d, .55).lathe([[.135, .035], [.105, .24]], 12); k.paint(0xd9d7d0, .35).lathe([[.105, .24], [.083, .38]], 12); k.paint(0xd2430d, .55).lathe([[.083, .38], [.072, .46]], 12); k.paint(0xd9d7d0, .35).lathe([[.072, .46], [.058, .54]], 12); k.paint(0xc83f0c, .55).lathe([[.058, .54], [.03, .71], [0, .71]], 12); return k; },
  barrier() { const k = new Kit(); for (const z of [-.24, .24]) for (const x of [-.62, .62]) k.push(x, 0, z, z > 0 ? -.2 : .2, 0, 0).paint(0xb9b5a8, .7).box(.045, 1.1, .045).pop(); for (const [y, z] of [[.86, .07], [.5, .14], [.86, -.07], [.5, -.14]]) { const f = Math.sign(z); k.push(0, y, z, -.2 * f, 0, 0); for (let i = 0; i < 8; i++) { const a = -.72 + i * .18, b = a + .18, o = .06; k.paint(i % 2 ? 0xd9540f : 0xdedbd2, .45); const q = [[a, 0, .013 * f], [b, 0, .013 * f], [Math.min(b + o, .72), .2, .013 * f], [Math.min(a + o, .72), .2, .013 * f]]; k.quad(...(f > 0 ? q : q.reverse())); } k.paint(0x9d998c, .7).box(1.44, .2, .02).pop(); } k.paint(0xe09a18, .3, 0, -5).cyl(.07, .07, .05, 10, .55, 1.12, 0); return k; },
  kiosk() { const k = new Kit().paint(0x2c3033, .35, .7).box(.86, 2.85, .27, 0, .05); k.paint(0x0c0d0e, .3).box(.9, .08, .3); k.paint(0xffffff, .2, .0, 0, 1); for (const s of [1, -1]) { const z = .137 * s, Q = (x0, y0, x1, y1, m) => { const q = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]; k.mat = [.25, 0, m, 1]; k.quad(...(s > 0 ? q : q.reverse())); }; k.col = [.55, .55, .55]; Q(-.38, .98, .38, 2.72, .9); k.col = [.1, .1, .1]; Q(-.38, 1.3, .38, 1.52, .9); } k.paint(0xe9ebec, .3, 0, .6); for (const s of [1, -1]) { const z = .139 * s; for (const [y, w, h] of [[2.35, .28, .09], [2.2, .22, .05], [1.39, .24, .05]]) { const q = [[-w, y, z], [w, y, z], [w, y + h, z], [-w, y + h, z]]; k.quad(...(s > 0 ? q : q.reverse())); } } k.paint(0x7f8a90, .3, .7).box(.02, .5, .2, .435, .85, 0); return k; },
  meter() { const k = new Kit().paint(0x4d5557, .4, .6).box(.26, 1.42, .22); k.paint(0x1f5b46, .45, .2).box(.29, .22, .25, 0, 1.42); k.paint(0x0b0d10, .2).box(.17, .11, .01, 0, 1.22, .112); k.paint(0x9aa3a6, .3, .7).box(.17, .22, .012, 0, .94, .112); k.paint(0x2a5fa8, .4, .1).box(.05, .05, .02, .05, 1.1, .115); k.paint(0x4d5557, .4, .6).bar(0, 1.6, 0, 0, 2.25, 0, .02, 6).paint(0x1f5b46, .5).box(.3, .38, .02, 0, 2.0, .02); k.paint(0xe6e8e4, .5).box(.13, .2, .006, 0, 2.09, .032); return k; },
  fruit() { const k = new Kit(); k.paint(0x5a4632, .8).box(1.95, .06, .8, 0, .42, 0); for (const x of [-.9, .9]) for (const z of [-.3, .32]) k.box(.05, .44, .05, x, 0, z); const C = [0xc22a18, 0xd9791a, 0xd2b41e, 0x5f8c22, 0x8a1f2a, 0xdb8f2c, 0x3f6d25, 0xe0c840]; for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const x = -.72 + i * .48, z = .2 - r * .4, y = .5 + r * .2; k.push(x, y, z, .32, 0, 0).paint([0x8f7147, 0x2f5a3a, 0x9c7d50][(i + r) % 3], .85).box(.45, .13, .37, 0, 0, 0, 't'); const c = C[(i * 3 + r * 5) % 8]; for (let j = 0; j < 15; j++) { k.paint(c, .45); const v = .8 + .35 * hash(j, i, r); k.col = k.col.map((u) => u * v); k.sphere(.047, -.17 + (j % 5) * .085, .13 + .015 * hash(j, 3), -.12 + (j / 5 | 0) * .12, 5, 4); } k.paint(0xf0ead4, .7).box(.12, .09, .004, 0, .16, .185).pop(); } return k; },
  flower() { const k = new Kit(), C = [0xd9283a, 0xe8b01c, 0xe67fa6, 0xf0eee4, 0x8a4fb0, 0xe4632a]; for (let i = 0; i < 8; i++) { const x = -.75 + (i % 4) * .5, z = i < 4 ? .22 : -.18, y = i < 4 ? 0 : .28; if (y) k.paint(0x6d6254, .8).box(.42, .28, .34, x, 0, z); k.paint(0x33383a, .4, .4).lathe([[.11, y], [.14, y + .27]], 10); for (let j = 0; j < 16; j++) { const a = hash(j, i, 1) * TAU, r = .17 * Math.sqrt(hash(j, i, 2)), h = y + .42 + .16 * hash(j, i, 3), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (j % 2) k.paint(0x35551f, .8).quad([px - .05, h - .22, pz], [px + .05, h - .2, pz], [px + .03, h, pz + .03], [px - .02, h - .02, pz], true); k.paint(C[i % 6], .6).sphere(.036, px, h, pz, 5, 3, .8); } } return k; },
  rack() { const k = new Kit().paint(0x9a9da0, .3, .8); for (const x of [-.8, .8]) k.bar(x, .08, 0, x, 1.55, 0, .016, 5).bar(x, .08, -.26, x, .08, .26, .016, 5); k.bar(-.8, 1.55, 0, .8, 1.55, 0, .016, 5); const C = [0x20303f, 0xb8322c, 0xd8d3c6, 0x2f6a4a, 0xd9a13a, 0x1a1b1d, 0x7c4a86, 0x4a78b5]; for (let i = 0; i < 17; i++) { const x = -.72 + i * .09, h = .62 + .16 * hash(i, 1), w = .19 + .03 * hash(i, 2); k.paint(C[hash(i, 3) * 7.99 | 0], .85).quad([x, 1.5 - h, w], [x, 1.5 - h, -w], [x + .015, 1.42, -w], [x + .015, 1.42, w], true).quad([x + .015, 1.42, w], [x + .015, 1.42, -w], [x, 1.5, -.04], [x, 1.5, .04], true); } return k; },
  luggage() { const k = new Kit(), C = [0x1d3f7a, 0xb3261f, 0x202326, 0x5b8fa8, 0x3a5c3c, 0x6b6f73]; for (let i = 0; i < 6; i++) { const x = -.92 + i * .36, h = .5 + .22 * hash(i, 1), z = .08 * hash(i, 2); k.paint(C[i], .4, .05).box(.31, h, .22, x, .05, z); k.paint(0x0c0d0e, .6); for (let j = 0; j < 4; j++) k.box(.012, h - .06, .006, x - .1 + j * .067, .08, z + .112); for (const s of [-.1, .1]) k.cyl(.025, .025, .05, 6, x + s, 0, z); k.paint(0x9ea2a4, .3, .8).bar(x - .07, h, z - .06, x - .07, h + .28, z - .06, .008, 4).bar(x + .07, h, z - .06, x + .07, h + .28, z - .06, .008, 4).box(.17, .03, .03, x, h + .27, z - .06); } return k; },
  table() { const k = new Kit().paint(0x3a3d3f, .4, .6).cyl(.2, .2, .02, 12).cyl(.022, .022, .72, 6, 0, .02, 0, false); k.paint(0xffffff, .45, .1, 0, 1); k.col = [.5, .48, .45]; k.cyl(.33, .33, .03, 16, 0, .72); for (const s of [-1, 1]) { const x = s * .56; k.paint(0xffffff, .6, 0, 0, 1); k.col = [.62, .6, .56]; k.cyl(.19, .19, .025, 12, x, .45); k.push(x + s * .17, .47, 0, 0, 0, -s * .16).box(.02, .2, .32, 0, .18, 0).pop(); k.paint(0x2a2d2f, .45, .6); for (const [a, b] of [[-.13, -.13], [.13, -.13], [-.13, .13], [.13, .13]]) k.bar(x + a * 1.15, 0, b * 1.15, x + a * .8, .46, b * .8, .010, 4); for (const b of [-.13, .13]) k.bar(x + s * .15, .45, b, x + s * .21, .84, b, .010, 4); } k.paint(0xf2efe6, .4).cyl(.03, .036, .08, 8, .1, .75, .08).cyl(.03, .036, .08, 8, -.12, .75, -.06); return k; },
  boxes() { const k = new Kit(), B = [[-.62, 0, 0, .5, .36, .42, .1], [-.1, 0, .06, .44, .5, .38, -.15], [-.56, .36, .02, .38, .28, .34, .4], [.36, 0, -.02, .34, .26, .4, .2], [.34, .26, 0, .32, .1, .5, -.3]]; for (const [x, y, z, w, h, d, a] of B) { k.push(x, y, z, 0, a, 0).paint(pick([0x8f6d45, 0xa07c50, 0x7d5f3d], hash(x, 1)), .9).box(w, h, d); k.paint(0xb79a6a, .6).box(.05, .002, d + .004, 0, h, 0, 'd').box(.05, h * .4, .002, 0, h * .6, d / 2, 'b'); if (h > .3) { k.paint(0x6a5134, .95).push(-w / 2, h, 0, 0, 0, -.7).box(.002, .16, d, 0, 0, 0).pop(); } k.pop(); } k.paint(0x0e0f10, .38); k.sphere(.27, .82, .2, .05, 9, 6, .8).sphere(.05, .84, .44, .05, 6, 4); k.push(-1.15, 0, .0).paint(0x35383a, .55).lathe([[.21, 0], [.255, .62], [.27, .64], [.265, .68]], 12).paint(0x2b2e30, .5).lathe([[.28, .68], [.2, .78], [0, .8]], 12).pop(); return k; },
  board() { const k = new Kit(); for (const s of [1, -1]) { k.push(0, .02, s * .2, -s * .19, s < 0 ? Math.PI : 0, 0); if (s < 0) { k.pop(); k.push(0, .02, -.2, -.19, Math.PI, 0); } k.paint(0x4b3521, .7).box(.58, 1.0, .025); k.paint(0xffffff, .8, 0, 0, 1); k.col = [.05, .05, .052]; k.box(.5, .82, .004, 0, .12, .0135, 'b'); k.paint(0xeae6da, .8); for (let i = 0; i < 7; i++) { const w = i === 0 ? .34 : .16 + .2 * hash(i, 5), y = .82 - i * .098; k.box(w, i === 0 ? .055 : .022, .002, i === 0 ? 0 : -.2 + w / 2, y, .0165, 'b'); if (i) k.box(.045, .022, .002, .2, y, .0165, 'b'); } k.pop(); } return k; },
  hatch() { const k = new Kit().paint(0x5a5c5b, .45, .6).box(1.36, .025, 1.5, 0, 0, 0, 'd'); for (const s of [-1, 1]) { k.paint(0x74777a, .38, .75).box(.63, .012, 1.4, s * .32, .025, 0, 'd'); k.paint(0x55585a, .5, .6); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) k.push(s * .32 - .22 + j * .147, .0385, -.6 + i * .15, 0, (i + j) % 2 ? .78 : -.78, 0).quad([-.035, 0, .006], [.035, 0, .006], [.035, 0, -.006], [-.035, 0, -.006]).pop(); k.paint(0x2a2c2d, .5, .6).box(.1, .015, .03, s * .1, .037, .55); } return k; },
  pipe() { const k = new Kit(); k.push(0, 0, .02); k.paint(0x8c1c14, .4, .3).lathe([[.05, 0]], 8); k.push(0, 0, 0, Math.PI / 2, 0, 0).cyl(.055, .055, .14, 10).pop(); for (const s of [-1, 1]) { k.push(s * .02, 0, .13, Math.PI / 2 - .35, s * .7, 0).cyl(.045, .05, .15, 10).paint(0xb08a3a, .3, .9).cyl(.062, .062, .05, 10, 0, .15).paint(0x8c1c14, .4, .3).pop(); } k.paint(0x9c9a92, .4, .7).push(0, 0, 0, Math.PI / 2, 0, 0).cyl(.13, .13, .015, 14).pop(); k.paint(0xb9241a, .5).box(.3, .15, .008, 0, .3, 0); k.paint(0xeceae2, .5).box(.22, .03, .004, 0, .37, .006).box(.16, .025, .004, 0, .33, .006); return k.pop(); },
  dish() { const k = new Kit().paint(0x6f7274, .5, .5).bar(0, 0, 0, 0, .05, .25, .018, 5).bar(0, .05, .25, 0, .32, .3, .018, 5); k.push(0, .36, .34, .95, .5, 0).paint(0xb9bab6, .5, .1).lathe([[0, 0], [.14, .015], [.26, .06], [.33, .11]], 14).lathe([[.33, .11], [.26, .05], [.14, .005], [0, -.01]], 14).paint(0x55585a, .5, .5).bar(0, .0, .28, 0, .3, .03, .008, 4).cyl(.03, .03, .06, 6, 0, .3, .02).pop(); return k; },
};

// ---------------------------------------------------------------- paint on walls
const F = '"Arial Rounded MT Bold", "Arial Black", Arial, sans-serif';
/** Four by four cells, 512 by 256 each: throw-ups, tags, posters and stickers, then old painted advertisements and murals. All invented. */
function wallArt() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const cell = (i, f) => { g.save(); g.beginPath(); g.rect(i % 4 * 512, (i >> 2) * 256, 512, 256); g.clip(); g.translate(i % 4 * 512, (i >> 2) * 256); f(); g.restore(); }, drip = (x, y, l, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + l); g.stroke(); };
  ['KRESK', 'MOTHO', 'ZEEB', 'OVAL9'].forEach((w, i) => cell(i, () => { const n = w.length, st = 430 / n; for (const pass of [0, 1, 2]) [...w].forEach((ch, j) => { g.save(); g.translate(256 + (j - (n - 1) / 2) * st, 132 + (j % 2 ? 14 : -10)); g.rotate((hash(i, j) - .5) * .34); g.scale(1.12, 1.25); g.font = `900 ${150 - n * 4}px ${F}`; if (pass === 0) { g.strokeStyle = i % 2 ? '#fff' : '#0a0a0c'; g.lineWidth = 34; g.strokeText(ch, 0, 0); } else if (pass === 1) { g.strokeStyle = i % 2 ? '#101014' : '#fff'; g.lineWidth = 20; g.strokeText(ch, 0, 0); g.fillStyle = i % 2 ? '#cfcfcf' : '#fff'; g.fillText(ch, 0, 0); } else { g.strokeStyle = i % 2 ? '#fff' : '#0a0a0c'; g.lineWidth = 5; g.strokeText(ch, 0, 0); } g.restore(); }); for (let j = 0; j < 9; j++) drip(50 + hash(i, j, 3) * 410, 190, 20 + hash(i, j, 4) * 40, 3, i % 2 ? '#fff' : '#101012'); }));
  ['Nixx', 'rust!', 'sly*4', 'WOE'].forEach((w, i) => cell(4 + i, () => { g.translate(256, 120); g.rotate((hash(i, 9) - .5) * .25); g.transform(1, 0, -.22, 1, 0, 0); g.fillStyle = '#fff'; g.font = `${i % 2 ? 'italic ' : ''}700 ${i === 2 ? 130 : 160}px "Marker Felt", "Comic Sans MS", cursive`; g.fillText(w, 0, 0); g.strokeStyle = '#fff'; g.lineWidth = 11; g.beginPath(); g.moveTo(-190, 78); g.quadraticCurveTo(0, 46 + i * 12, 200, 74); g.lineTo(160, 96); g.stroke(); for (let j = 0; j < 6; j++) drip(-150 + hash(i, j, 5) * 300, 40, 40 + hash(i, j, 6) * 60, 4, '#fff'); }));
  const BILL = [['#d8c21a', '#111', 'LOW TIDE', 'FRI 11PM'], ['#b3201b', '#f3ead8', 'ROACH OPERA', 'ONE NIGHT'], ['#e9e4d6', '#1a1a1a', 'WE BUY CABS', 'CASH TODAY'], ['#16284c', '#e8d9a8', 'NIGHT BUS', 'THE ALBUM'], ['#e56a1e', '#111', 'MOLD', '+ GUESTS'], ['#efeee8', '#8a1510', 'LOST CAT', 'ANSWERS TO "SIR"'], ['#2c6b4f', '#f2ecd8', 'NO MORE', 'RATS'], ['#f0a7b8', '#2b1020', 'HEAVY PETAL', 'SAT + SUN']];
  for (let i = 0; i < 2; i++) cell(8 + i, () => { for (let j = 0; j < 4; j++) { const [b, f, t, s] = BILL[i * 4 + j]; g.save(); g.translate(70 + j * 124, 128); g.rotate((hash(i, j, 7) - .5) * .06); g.fillStyle = b; g.fillRect(-58, -112, 116, 224); g.fillStyle = f; g.beginPath(); if (j % 2) g.arc(0, 22, 36, 0, 7); else { g.moveTo(-40, 60); g.lineTo(0, -18); g.lineTo(40, 60); } g.fill(); g.font = `900 ${t.length > 8 ? 17 : 24}px "Arial Black", Arial`; g.fillText(t, 0, -78, 108); g.font = '700 13px Arial'; g.fillText(s, 0, 88, 106); g.fillStyle = 'rgba(40,34,26,.25)'; for (let e = 0; e < 5; e++) g.fillRect(-58 + hash(i, j, e) * 100, -112, 2 + hash(e, j) * 6, 224); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (let e = 0; e < 3; e++) { const X = hash(e, i, j) < .5 ? -58 : 58, Y = -112 + 224 * hash(j, e, i), S = 10 + 26 * hash(e, j, 8); g.beginPath(); g.moveTo(X - S * .4, Y - S); g.lineTo(X + S * .9 * -Math.sign(X), Y); g.lineTo(X - S * .3, Y + S); g.lineTo(X + S * Math.sign(X), Y); g.fill(); } g.restore(); } });
  const AD = [['#1e2b45', '#d9cfae', 'HARLAN & SONS', 'FINE HATS', 'EST. 1911'], ['#6d1f18', '#e2d3a6', "DUNMORE'S", 'COFFEE', 'GOOD TO THE GROUNDS'], ['#d8cfb4', '#23211d', 'EAGLE LANE', 'STORAGE', 'MOVING · PACKING'], ['#22382c', '#d8c98f', 'BIXBY', 'PIANOS', 'BOUGHT · SOLD · TUNED']];
  AD.forEach(([b, f, a, m, z], i) => cell(10 + i, () => { g.fillStyle = b; g.fillRect(10, 10, 492, 236); g.strokeStyle = f; g.lineWidth = 6; g.strokeRect(24, 24, 464, 208); g.fillStyle = f; g.font = '700 48px Georgia, serif'; g.fillText(a, 256, 66, 430); g.font = '900 84px "Arial Black", Arial'; g.fillText(m, 256, 134, 440); g.font = '700 28px Georgia, serif'; g.fillText(z, 256, 202, 430); }));
  cell(14, () => { const C = ['#e8b32a', '#d9512a', '#9c2350', '#40205c', '#17355f']; C.forEach((k, i) => { g.fillStyle = k; g.beginPath(); g.arc(256, 256, 330 - i * 62, 0, 7); g.fill(); }); g.fillStyle = '#0e1626'; for (let i = 0; i < 17; i++) { const h = 30 + 90 * hash(i, 77); g.fillRect(i * 31, 256 - h, 29, h); } g.fillStyle = '#f5ecd0'; g.beginPath(); g.arc(256, 104, 30, 0, 7); g.fill(); });
  cell(15, () => { g.fillStyle = '#1c7f86'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 26; i++) { g.strokeStyle = ['#135e66', '#2fa3a4', '#e7dcc0'][i % 3]; g.lineWidth = 3 + i % 4; g.beginPath(); g.moveTo(0, i * 12); g.bezierCurveTo(150, i * 12 - 40, 330, i * 12 + 46, 512, i * 11); g.stroke(); } for (const [x, y, s, k, d] of [[170, 120, 1, '#e4572e', 1], [360, 150, .8, '#f2efe6', -1]]) { g.save(); g.translate(x, y); g.scale(s * d, s); g.rotate(.2); g.fillStyle = k; g.beginPath(); g.ellipse(0, 0, 90, 34, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(74, 0); g.quadraticCurveTo(130, -50, 150, -40); g.quadraticCurveTo(120, 0, 150, 44); g.quadraticCurveTo(120, 46, 74, 0); g.fill(); g.fillStyle = '#17181a'; g.beginPath(); g.arc(-62, -8, 6, 0, 7); g.fill(); g.strokeStyle = '#17181a55'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(-30 + i * 18, 0, 16, -1.2, 1.2); g.stroke(); } g.restore(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t;
}
function paintGeometry() { const g = new THREE.PlaneGeometry(1, 1); return g; }
function paintMaterial(noise) {
  return lit(new THREE.MeshStandardMaterial({ map: picture('walls', wallArt), transparent: true, depthWrite: false, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }), (s) => {
    s.uniforms.tN = { value: noise }; s.vertexShader = 'attribute vec4 aTint; varying vec4 vT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aTint;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vT; uniform sampler2D tN;').replace('#include <map_fragment>', `
      { float k = floor(vT.w); vec2 u = vec2(clamp(vMapUv.x, 0.004, 0.996), 1.0 - clamp(vMapUv.y, 0.006, 0.994)); vec4 t = texture2D(map, (vec2(mod(k, 4.0), floor(k / 4.0)) + u) / 4.0); vec2 wq = vec2(vWPos.x + vWPos.z, vWPos.y);
        vec4 n = texture2D(tN, wq * 0.37), m = texture2D(tN, wq * vec2(0.09, 0.05)); float old = step(9.5, k) * step(k, 13.5), rows = step(0.12, fract(vWPos.y / 0.075)), worn = mix(0.92, mix(0.24, 0.72, smoothstep(0.30, 0.72, m.b * 0.6 + n.g * 0.4)) * (0.78 + 0.22 * rows), old);   // the oldest signs have half gone back to brick
        if (k > 13.5) worn = 0.86 * (0.85 + 0.15 * rows); diffuseColor.rgb = t.rgb / max(t.a, 0.05) * (k < 7.5 ? vT.rgb : vec3(0.80)) * (0.78 + 0.35 * n.b); diffuseColor.a = t.a * worn; if (diffuseColor.a < 0.02) discard; }`);
  }, 'wallpaint');
}
const SPRAY = [[.62, .03, .06], [.02, .02, .024], [.04, .12, .50], [.70, .70, .68], [.55, .08, .38], [.03, .30, .16], [.70, .33, .02], [.18, .06, .34]];

/** Pools, and the once-in-a-while jobs that fill them. */
export function detailPools(root, noise, M, P) {
  const cap = { rail: 1500, bench: 200, plamp: 120, pbin: 60, shrub: 420, tuft: 1700, drift: 260, litter: 160, drain: 60, cone: 60, barrier: 16, kiosk: 24, meter: 60, fruit: 40, flower: 24, rack: 40, luggage: 30, table: 90, boxes: 50, board: 50, hatch: 60, pipe: 70, dish: 60 }, flat = new Set(['rail', 'tuft', 'drift', 'litter', 'drain', 'hatch', 'pipe']);
  for (const n in cap) P['d_' + n] = new Pool(root, SKIN[n]().geometry(), M, cap[n], { cull: true, shadow: !flat.has(n) });
  P.d_paint = new Pool(root, paintGeometry(), paintMaterial(noise), 420, { cull: true, order: 12 });
}
const FALL = [[.42, .26, .03], [.30, .15, .035], [.24, .085, .025], [.36, .21, .05]], CLOTH = [[1, 1, 1], [.9, .3, .25], [.35, .5, .8], [.4, .7, .5]], AD = [[.05, .25, .8], [.9, .35, .1], [.1, .6, .4], [.7, .1, .4]];
export function detailJobs(S) {
  const P = S.pools, simple = (n, R, tint) => (k) => { const p = P['d_' + n]; p.begin(); S.each('d_' + n, R * k, (a, i) => { const t = tint && tint(a[i + 5], a[i]); t ? p.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 4], a[i + 4], ...t) : p.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]); }); p.end(); }, all = (...J) => (k) => { for (const j of J) j(k); };
  return [
    (k) => { const p = P.d_rail, L = S.rails = []; p.begin(); S.each('d_rail', 88 * k, (a, i) => { if (a[i + 4] <= 0) return; p.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], 1, 1); L.push(a, i); }); p.end(); },
    all(simple('bench', 120), simple('plamp', 150), simple('pbin', 90), simple('shrub', 85)),
    (k) => { const p = P.d_tuft, c = S.c, R = 25 * k, g = 1.12, X = S.at.x, Z = S.at.z; p.begin(); for (let i = Math.floor((X - R) / g); i < (X + R) / g; i++) for (let j = Math.floor((Z - R) / g); j < (Z + R) / g; j++) { const h = hash(i, j), x = (i + h) * g, z = (j + hash(j, i)) * g; if ((x - X) ** 2 + (z - Z) ** 2 > R * R || c.surface(x, z, 0) !== 3) continue; const v = .8 + .4 * hash(i, j, 2), d = hash(i, j, 3) < .12 ? 1 : 0; p.add(x, c.terrain(x, z) + c.raised(x, z) * .15 - .004, z, h * TAU, 1, .7 + .7 * hash(i, j, 4), 1, (.135 + d * .13) * v, (.205 + d * .02) * v, .055 * v); } p.end(); },
    all((k) => { const p = P.d_drift; p.begin(); S.each('d_drift', 62 * k, (a, i) => p.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], 1, a[i + 5], ...FALL[a[i + 6] * 3.99 | 0])); p.end(); }, simple('litter', 40), simple('drain', 60)),
    all(simple('cone', 110), simple('barrier', 140), simple('kiosk', 150, (v) => AD[v | 0]), simple('meter', 90), simple('pipe', 60), simple('dish', 110)),
    all(simple('fruit', 95), simple('flower', 90), simple('rack', 90), simple('luggage', 90), simple('table', 90, (v) => CLOTH[v | 0]), simple('boxes', 90), simple('board', 80), simple('hatch', 60)),
    (k) => { const p = P.d_paint, L = []; p.begin(); S.each('d_ad', 240 * k, (a, i) => p.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5], 1, 1, 1, 1, a[i + 6] + .1)); S.each('d_tag', 85 * k, (a, i, d) => L.push([d, a, i])); L.sort((a, b) => a[0] - b[0]); for (const [, a, i] of L) p.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5], 1, ...SPRAY[a[i + 7] * 7.99 | 0], a[i + 6] + .1); p.end(); },
  ];
}
/** The lawn rail just ahead of someone walking, if there is one: they step over it. */
export function railAhead(S, x, z, dx, dz) {
  const L = S.rails; if (!L) return false; for (let k = 0; k < L.length; k += 2) { const a = L[k], i = L[k + 1], ex = x - a[i], ez = z - a[i + 2]; if (ex * ex + ez * ez > 3.2 || a[i + 4] <= 0) continue; const s = Math.sin(a[i + 3]), c = Math.cos(a[i + 3]), n = ex * s + ez * c, v = dx * s + dz * c; if (Math.abs(ex * c - ez * s) < a[i + 4] / 2 + .1 && n * v < 0 && Math.abs(n) < .62 && Math.abs(v) > .3) return true; } return false;
}
/** A car goes straight through them. Returns what it flattened. */
export function mow(S, x, z, r) { const L = S.rails, out = []; if (!L) return out; for (let k = 0; k < L.length; k += 2) { const a = L[k], i = L[k + 1]; if (a[i + 4] > 0 && (a[i] - x) ** 2 + (a[i + 2] - z) ** 2 < r * r) { out.push([a[i], a[i + 1], a[i + 2]]); a[i + 4] = 0; } } if (out.length) { S.dirty = true; S.step = 0; } return out; }
