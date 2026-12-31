// Places the map data gets wrong and everybody knows: Washington Square's arch (in the records it is just another building) and
// the fountain beside it (in the records it is a lawn). amend() takes them out of a square as it arrives; Landmarks builds the real ones.
import * as THREE from 'three';
import { Kit, settle } from './build.js';
import { solidMaterial, arched, face, STONE } from './bridges.js';
import { lit } from './light.js';

const ARCH = { x: -726.2, z: 196.5, ry: -.572, a: 10.6, b: 4.6 }, POOL = { x: -756.1, z: 243.1, r: 12.3 };
const inArch = (x, z, m = 0) => { const dx = x - ARCH.x, dz = z - ARCH.z, c = Math.cos(ARCH.ry), s = Math.sin(ARCH.ry); return Math.abs(dx * c - dz * s) < ARCH.a + m && Math.abs(dx * s + dz * c) < ARCH.b + m; }, inPool = (x, z) => (x - POOL.x) ** 2 + (z - POOL.z) ** 2 < POOL.r * POOL.r;
const touches = (ox, oz, T) => [ARCH, POOL].some((p) => p.x > ox - 14 && p.x < ox + T + 14 && p.z > oz - 14 && p.z < oz + T + 14);

/** Correct the raw data of one square. ox, oz: its corner. */
export function amend(a, ox, oz, T, q, off) {
  if (!touches(ox, oz, T)) return; const at = (P, i) => [P[i * 4] * q - off + ox, P[i * 4 + 2] * q - off + oz];
  if (a.b_idx) { const I = a.b_idx = a.b_idx.slice(); for (let j = 0; j < I.length; j += 3) if ([0, 1, 2].every((k) => inArch(...at(a.b_pos, I[j + k]), .4))) I[j] = I[j + 1] = I[j + 2] = 0; }
  if (a.g_sur) { const S = a.g_sur = a.g_sur.slice(); for (let i = 0; i < S.length / 4; i++) if (S[i * 4] === 3 && inPool(...at(a.g_pos, i))) S[i * 4] = 6; }
  if (a.surface) { const S = a.surface = a.surface.slice(); let nib = 15; const cell = (x, z) => { const i = x - ox | 0, j = z - oz | 0; return i >= 0 && j >= 0 && i < T && j < T ? j * T + i : -1; }; { const c = cell(ARCH.x + 9, ARCH.z + 18); if (c >= 0) nib = S[c] & 15; } for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const x = ox + i + .5, z = oz + j + .5; if (inArch(x, z, .8) || inPool(x, z)) S[j * T + i] = 5 << 4 | nib; } }
  if (a.c_xy) { const C = a.c_xy = a.c_xy.slice(), top = a.c_top = a.c_top.slice(); for (let i = 0; i < top.length; i++) { let X = 0, Z = 0, n = 0; for (let j = a.c_off[i] * 2; j < a.c_off[i + 1] * 2; j += 2) { X += C[j] / 20 + ox; Z += C[j + 1] / 20 + oz; n++; } if (!inArch(X / n, Z / n)) continue; for (let j = a.c_off[i] * 2; j < a.c_off[i + 1] * 2; j++) C[j] = 0; top[i] = -90; } }
  if (a.p_tree) { const n = 6, P = a.p_tree, L = []; for (let i = 0; i < P.length; i += n) if (!inPool(P[i], P[i + 2]) && !inArch(P[i], P[i + 2], 2)) L.push(...P.subarray(i, i + n)); a.p_tree = new Float32Array(L); }
}

function arch(K, g) { // marble, 1892: 17.4 m wide, 23 m high, the opening 9.2 by 14.3
  const hz = 2.85, col = 0xc6bfb0, st = (c = col) => K.paint(c, .8, .55, -(g + .5) / 100, STONE); K.push(ARCH.x, 0, ARCH.z, 0, ARCH.ry); st();
  for (const e of [-1, 1]) {
    arched(K, (s, y, d) => [s * e, y, e * (hz - d)], [0, 0, e], -8.5, 8.5, g, g + 16.4, [{ c: 0, hw: 4.55, rise: 4.55, spring: g + 9.7, n: 22 }], hz); face(K, [e * 8.5, g, -hz], [e * 8.5, g, hz], [e * 8.5, g + 16.4, hz], [e * 8.5, g + 16.4, -hz], [e, 0, 0]);
    K.box(4.7, 1.1, 6.7, e * 6.7, g - .4, 0); K.box(4.45, 1.5, 6.3, e * 6.65, g + .7, 0); K.box(4.6, .3, 6.5, e * 6.65, g + 2.2, 0);                             // stepped foot
    K.box(4.3, .28, 6.1, e * 6.55, g + 9.0, 0); K.box(4.5, .34, 6.35, e * 6.55, g + 9.3, 0);                                                                       // the band the arch springs from
    for (const f of [-1, 1]) { st(0xb9b1a1); K.box(2.7, 4.3, .16, e * 6.5, g + 10.6, f * (hz + .06)); st(); K.box(2.2, 3.7, .2, e * 6.5, g + 10.9, f * (hz + .1)); for (let i = 0; i < 5; i++) K.push(e * 6.5, g + 11.3 + i * .6, f * (hz + .22), 0, 0, (i - 2) * .16 * e).box(1.5 - Math.abs(i - 2) * .25, .34, .14).pop(); K.sphere(.5, e * 6.5, g + 13.2, f * (hz + .2), 9, 6); } }
  for (const f of [-1, 1]) { K.box(1.25, 2.5, .8, 0, g + 14.0, f * (hz + .22)); K.push(0, g + 15.4, f * (hz + .7)).sphere(.42, 0, 0, 0, 8, 6, 1.3).box(2.6, .5, .3, 0, .1, -.15).pop(); for (let i = 0; i < 17; i++) { const t = Math.PI * (i + .5) / 17, r = 4.95; if (i === 8) continue; K.push(-Math.cos(t) * r, g + 9.7 + Math.sin(t) * r, f * (hz + .04), 0, 0, t + Math.PI / 2).box(.74, .8, .16, 0, -.4, 0).pop(); } }
  K.box(17.5, .55, 6.1, 0, g + 16.4, 0); st(0xbdb5a5); K.box(17.1, 1.2, 5.8, 0, g + 16.95, 0); st(); for (let i = 0; i < 13; i++) for (const f of [-1, 1]) K.push(-7.8 + i * 1.3, g + 17.5, f * 2.94).cyl(.34, .34, .06, 10).pop();
  for (let i = 0; i < 34; i++) for (const f of [-1, 1]) K.box(.26, .3, .3, -8.5 + i * .515, g + 18.15, f * 3.0); K.box(18.3, .32, 7.0, 0, g + 18.45, 0); K.box(18.9, .34, 7.6, 0, g + 18.77, 0);
  K.box(16.6, 3.4, 5.4, 0, g + 19.1, 0); st(0xb7af9e); for (const f of [-1, 1]) { for (let r = 0; r < 4; r++) K.box(11.5 - (r % 2) * 1.6, .16, .05, 0, g + 21.5 - r * .5, f * 2.71); for (const e of [-1, 1]) K.push(e * 7.2, g + 20.8, f * 2.72).sphere(.62, 0, 0, 0, 10, 6, 1).pop(); } st(); K.box(17.3, .3, 6.1, 0, g + 22.5, 0); K.box(17.7, .3, 6.5, 0, g + 22.8, 0);
  for (const e of [-1, 1]) { K.push(e * 6.6, g + 2.5, -hz - .75); K.box(1.3, .5, 1.0, 0, 0, 0); K.lathe([[.5, .5], [.42, 1.6], [.5, 2.3], [.62, 3.1], [.34, 3.55], [.14, 3.65], [.14, 3.8]], 10); K.sphere(.27, 0, 4.05, 0, 8, 6, 1.2); for (const s of [-1, 1]) K.bar(s * .55, 3.2, 0, s * .5, 2.1, -.25, .15, 6); K.pop(); }  // the general, twice, on the side that looks up Fifth Avenue
  K.pop();
}
function basin(K, g) {
  K.push(POOL.x, 0, POOL.z); K.paint(0x98958c, .85, .9, 0, STONE); K.lathe([[12.3, g - .1], [12.3, g + .14], [11.7, g + .15], [11.7, g + .52], [11.6, g + .58], [10.75, g + .58], [10.65, g + .52], [10.65, g + .02]], 72);
  K.paint(0x7f7d76, .85, .9, 0, STONE).lathe([[2.6, g + .05], [2.6, g + .42], [2.4, g + .46], [1.2, g + .46], [1.1, g + .9], [.8, g + .95], [0, g + .95]], 28); K.paint(0x3d4442, .5, .5); for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2; K.push(Math.cos(t) * 7.4, g + .1, Math.sin(t) * 7.4).cyl(.09, .05, .42, 8).pop(); } K.pop();
}
export class Landmarks {
  constructor(view, city) {
    const K = new Kit(), g = this.g = city.terrain(ARCH.x, ARCH.z) + .13, p = this.p = city.terrain(POOL.x, POOL.z) + .13; arch(K, g); basin(K, p); const m = new THREE.Mesh(settle(K.geometry()), solidMaterial(view.noise)); m.castShadow = true; m.renderOrder = 7; m.layers.enable(1); m.layers.enable(2); m.matrixAutoUpdate = false; view.scene.add(m);
    const w = new THREE.Mesh(new THREE.CircleGeometry(10.7, 48).rotateX(-Math.PI / 2), lit(new THREE.MeshStandardMaterial({ color: 0x1c2a2a, roughness: .07, metalness: 0 }), (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'vec2 rp = vWPos.xz; normal = normalize(normal + 0.022 * vec3(sin(rp.x * 5.0 + uTime * 2.1) + sin(rp.y * 7.3 - uTime * 1.7 + rp.x * 2.0), 0.0, cos(rp.y * 5.6 + uTime * 1.9) + sin(rp.x * 8.1 + uTime * 2.6)));'); }, 'basin')); w.position.set(POOL.x, p + .34, POOL.z); w.updateMatrix(); w.matrixAutoUpdate = false; w.renderOrder = 8; w.layers.enable(2); view.scene.add(w);
    const c = Math.cos(ARCH.ry), s = Math.sin(ARCH.ry), wall = (x, z, a, b, ry, top) => city.block({ x, z, ux: Math.cos(ry), uz: -Math.sin(ry), vx: Math.sin(ry), vz: Math.cos(ry), a, b, top }); for (const e of [-1, 1]) wall(ARCH.x + c * 6.7 * e, ARCH.z - s * 6.7 * e, 2.4, 3.4, ARCH.ry, g + 23);
    for (let i = 0; i < 24; i++) { const t = (i + .5) / 24 * Math.PI * 2; wall(POOL.x + Math.cos(t) * 11.2, POOL.z + Math.sin(t) * 11.2, .5, 1.5, -t, p + .58); } wall(POOL.x, POOL.z, 1.2, 1.2, 0, p + .95);
  }
  /** The fountain plays while anyone is there to see it. */
  update(dt, at, fx) { const d = Math.hypot(at.x - POOL.x, at.z - POOL.z); if (d > 90) return; this.t = (this.t || 0) + dt; if (this.t < .05) return; this.t = 0; const y = this.p + .95; for (let i = 0; i < (d < 45 ? 5 : 3); i++) fx.put('splash', POOL.x + (Math.random() - .5) * .3, y, POOL.z + (Math.random() - .5) * .3, (Math.random() - .5) * 1.3, 8.6 + Math.random() * 2.2, (Math.random() - .5) * 1.3, 1.5); }
}
