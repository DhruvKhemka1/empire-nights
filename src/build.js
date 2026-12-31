// A small modelling kit: everything on the street is assembled from these shapes into single draw calls.
import * as THREE from 'three';
import { lit } from './light.js';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const lin = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.i = []; this.mat = [.8, 0, 0, 0]; this.col = [.5, .5, .5]; this.st = [new THREE.Matrix4()]; }
  /** Paint for the shapes that follow: colour, roughness, metalness, glow. */
  paint(c, rough = .8, metal = 0, glow = 0, tag = 0) { this.col = lin(c); this.mat = [rough, metal, glow, tag]; return this; }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')).clone(), new THREE.Vector3(s, s, s)); this.st.push(this.st[this.st.length - 1].clone().multiply(m)); return this; }
  pop() { this.st.pop(); return this; }
  vert(x, y, z, nx, ny, nz) { const M = this.st[this.st.length - 1]; _v.set(x, y, z).applyMatrix4(M); _n.set(nx, ny, nz).transformDirection(M); this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(...this.col); this.s.push(...this.mat); return this.p.length / 3 - 1; }
  quad(a, b, c, d, two = false) { // corners counter-clockwise from outside
    const e = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) < 1e-6 ? c : d, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [e[0] - a[0], e[1] - a[1], e[2] - a[2]]; let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; n = n.map((k) => k / l);
    const o = this.vert(...a, ...n); this.vert(...b, ...n); this.vert(...c, ...n); this.vert(...d, ...n); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); if (two) this.quad(d, c, b, a); return this;
  }
  box(w, h, d, x = 0, y = 0, z = 0, skip = '') { // y is the bottom
    const X = w / 2, Z = d / 2, a = x - X, b = x + X, c = y, e = y + h, f = z - Z, g = z + Z;
    if (!skip.includes('f')) this.quad([a, c, g], [b, c, g], [b, e, g], [a, e, g]);
    if (!skip.includes('b')) this.quad([b, c, f], [a, c, f], [a, e, f], [b, e, f]);
    if (!skip.includes('r')) this.quad([b, c, g], [b, c, f], [b, e, f], [b, e, g]);
    if (!skip.includes('l')) this.quad([a, c, f], [a, c, g], [a, e, g], [a, e, f]);
    if (!skip.includes('t')) this.quad([a, e, g], [b, e, g], [b, e, f], [a, e, f]);
    if (!skip.includes('d')) this.quad([a, c, f], [b, c, f], [b, c, g], [a, c, g]);
    return this;
  }
  /** Surface of revolution from [radius, height] pairs. */
  lathe(prof, seg = 12, x = 0, y = 0, z = 0) {
    for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, nr = dy / l, ny = -dr / l; const o = this.p.length / 3;
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.vert(x + c * r0, y + y0, z + s * r0, c * nr, ny, s * nr); this.vert(x + c * r1, y + y1, z + s * r1, c * nr, ny, s * nr); }
      for (let i = 0; i < seg; i++) { const a = o + i * 2; this.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    return this;
  }
  cyl(r0, r1, h, seg = 10, x = 0, y = 0, z = 0, cap = true) { return this.lathe(cap ? [[0, 0], [r0, 0], [r0, .0001], [r1, h], [0, h]] : [[r0, 0], [r1, h]], seg, x, y, z); }
  /** Round bar through a list of points. */
  tube(pts, r, seg = 6, r2 = r) {
    const P = pts.map((p) => new THREE.Vector3(...p)), o = this.p.length / 3, n = P.length; let N = null;
    for (let k = 0; k < n; k++) { const t = new THREE.Vector3().subVectors(P[Math.min(n - 1, k + 1)], P[Math.max(0, k - 1)]).normalize(); if (!N) N = Math.abs(t.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); const B = new THREE.Vector3().crossVectors(t, N).normalize(); N = new THREE.Vector3().crossVectors(B, t).normalize(); const R = r + (r2 - r) * k / (n - 1);
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = N.x * c + B.x * s, y = N.y * c + B.y * s, z = N.z * c + B.z * s; this.vert(P[k].x + x * R, P[k].y + y * R, P[k].z + z * R, x, y, z); } }
    for (let k = 0; k < n - 1; k++) for (let i = 0; i < seg; i++) { const a = o + k * (seg + 1) + i, b = a + seg + 1; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
    return this;
  }
  bar(ax, ay, az, bx, by, bz, r, seg = 5) { return this.tube([[ax, ay, az], [bx, by, bz]], r, seg); }
  sphere(r, x = 0, y = 0, z = 0, a = 10, b = 7, sy = 1) { const P = []; for (let k = 0; k <= b; k++) { const t = -Math.PI / 2 + k / b * Math.PI; P.push([Math.cos(t) * r, Math.sin(t) * r * sy]); } const o = this.p.length / 3; for (const [q, h] of P) for (let i = 0; i <= a; i++) { const c = i / a * Math.PI * 2; this.vert(x + Math.cos(c) * q, y + h, z + Math.sin(c) * q, Math.cos(c) * q / r, h / r / sy, Math.sin(c) * q / r); } for (let k = 0; k < b; k++) for (let i = 0; i < a; i++) { const q = o + k * (a + 1) + i, w = q + a + 1; this.i.push(q, w, q + 1, w, w + 1, q + 1); } return this; }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.s, 4)); if (this.h) g.setAttribute('aH', new THREE.Float32BufferAttribute(this.h, 3)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

/** A cast box with flat faces and narrow bevelled edges, centred on (x, y, z). */
export function brick(K, w, h, d, x, y, z, r = .02) {
  const X = w / 2, Y = h / 2, Z = d / 2, V = (a, b, c, i) => [x + a * (i === 0 ? X : X - r), y + b * (i === 1 ? Y : Y - r), z + c * (i === 2 ? Z : Z - r)], out = (q, n) => { const u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], v = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]]; return (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] > 0 ? q : q.reverse(); }, face = (q, n) => K.quad(...out(q, n));
  for (const s of [1, -1]) { face([V(s, -1, -1, 0), V(s, 1, -1, 0), V(s, 1, 1, 0), V(s, -1, 1, 0)], [s, 0, 0]); face([V(-1, s, -1, 1), V(1, s, -1, 1), V(1, s, 1, 1), V(-1, s, 1, 1)], [0, s, 0]); face([V(-1, -1, s, 2), V(1, -1, s, 2), V(1, 1, s, 2), V(-1, 1, s, 2)], [0, 0, s]);
    for (const t of [1, -1]) { face([V(s, t, -1, 0), V(s, t, 1, 0), V(s, t, 1, 1), V(s, t, -1, 1)], [s, t, 0]); face([V(s, -1, t, 0), V(s, 1, t, 0), V(s, 1, t, 2), V(s, -1, t, 2)], [s, 0, t]); face([V(-1, s, t, 1), V(1, s, t, 1), V(1, s, t, 2), V(-1, s, t, 2)], [0, s, t]); for (const u of [1, -1]) { const a = V(s, t, u, 0), b = V(s, t, u, 1), c = V(s, t, u, 2); const q = out([a, b, c], [s, t, u]); K.quad(q[0], q[1], q[2], q[2]); } } } return K;
}
/** A cushion: a box with all its corners rounded over. y is the middle. */
export function pad(K, w, h, d, x, y, z, e = .42, a = 10, b = 6) {
  const f = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p), o = K.p.length / 3; for (let i = 0; i <= b; i++) for (let j = 0; j <= a; j++) { const u = -Math.PI / 2 + Math.PI * i / b, t = j / a * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u), ct = Math.cos(t), st = Math.sin(t); const n = [f(cu, 2 - e) * f(ct, 2 - e) / w, f(su, 2 - e) / h, f(cu, 2 - e) * f(st, 2 - e) / d], l = Math.hypot(...n) || 1; K.vert(x + w / 2 * f(cu, e) * f(ct, e), y + h / 2 * f(su, e), z + d / 2 * f(cu, e) * f(st, e), n[0] / l, n[1] / l, n[2] / l); }
  for (let i = 0; i < b; i++) for (let j = 0; j < a; j++) { const q = o + i * (a + 1) + j, r = q + a + 1; K.i.push(q, r, q + 1, r, r + 1, q + 1); } return K;
}

/** The shared street-furniture material: colour, roughness, metal and glow all come from the model itself. */
export function kitMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: opts.two ? THREE.DoubleSide : THREE.FrontSide });
  return lit(m, (s) => {
    s.vertexShader = 'attribute vec3 aC; attribute vec4 aM; varying vec3 vC; varying vec4 vM; varying vec4 vT;\n#ifdef USE_INSTANCING\nattribute vec4 aTint;\n#endif\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vC = aC; vM = aM; vT = vec4(1.0);\n#ifdef USE_INSTANCING\n vT = aTint;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vC; varying vec4 vM; varying vec4 vT;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vM.w > 0.5 ? vC * vT.rgb : vC;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(vM.x, 0.05) * (1.0 - 0.4 * uWet);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vC * (vM.z < 0.0 ? -vM.z * uNight : vM.z * (0.12 + 0.88 * uNight));');
  }, 'kit' + (opts.two ? 2 : 1));
}

/** Many copies of one model. Slots are refilled as you move; nothing is allocated while playing. */
const LIST = new Int32Array(8192), MARK = new Uint8Array(8192);
/** Many copies of one model. With `cull`, the graphics chip only gets the copies the camera can see, and the shadow pass only those whose shadow can show. */
const gone = function () { this.array = null; };
/** For copies placed all over the city: three.js would otherwise measure every one of them. */
export const EVER = new THREE.Sphere(new THREE.Vector3(), 1e9);
/** Shapes that never change need no copy in system memory once the graphics chip has them. */
export function settle(g) { for (const n in g.attributes) { const a = g.attributes[n]; if (a.usage === THREE.StaticDrawUsage && !a.isInstancedBufferAttribute) a.onUpload(gone); } g.index?.onUpload(gone); return g; }

export class Pool {
  constructor(parent, geometry, material, cap, { shadow = false, order = 10, tint = true, cull = false } = {}) {
    this.cap = cap; const m = this.mesh = new THREE.InstancedMesh(geometry, material, cap); m.frustumCulled = false; m.boundingSphere = EVER; m.castShadow = shadow; m.count = 0; m.renderOrder = order; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.matrixAutoUpdate = false;
    if (tint) { this.tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4).fill(1), 4); this.tint.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute('aTint', this.tint); }
    settle(geometry); this.n = 0; this.a = m.instanceMatrix.array; this.ta = tint ? this.tint.array : null; parent.add(m); if (!cull) return;
    geometry.computeBoundingSphere(); const s = geometry.boundingSphere; this.R = s.radius + Math.hypot(s.center.x, s.center.z); this.Y = s.center.y; this.a = new Float32Array(cap * 16); if (tint) this.ta = new Float32Array(cap * 4).fill(1); this.b = new Float32Array(cap * 4); this.I = new Int32Array(cap); this.all = this.shown = this.cast = 0; this.stale = true;
    if (shadow) { m.onBeforeShadow = () => { m.count = this.cast; }; m.onAfterShadow = () => { m.count = this.shown; }; }
  }
  begin() { this.n = 0; }
  add(x, y, z, yaw, sx = 1, sy = sx, sz = sx, r = 1, g = 1, b = 1, w = 1) {
    if (this.n >= this.cap) return -1; const o = this.n * 16, a = this.a, c = Math.cos(yaw), s = Math.sin(yaw);
    a[o] = c * sx; a[o + 1] = 0; a[o + 2] = -s * sx; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = s * sz; a[o + 9] = 0; a[o + 10] = c * sz; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    const q = this.n * 4, t = this.ta; if (t) { t[q] = r; t[q + 1] = g; t[q + 2] = b; t[q + 3] = w; }
    if (this.b) { const B = this.b; B[q] = x; B[q + 1] = y + this.Y * sy; B[q + 2] = z; B[q + 3] = this.R * Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz)); }
    return this.n++;
  }
  end() { if (this.b) { this.all = this.n; this.stale = true; return; } const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (!this.n) return; const i = m.instanceMatrix; i.clearUpdateRanges(); i.addUpdateRange(0, this.n * 16); i.needsUpdate = true; if (this.tint) { this.tint.clearUpdateRanges(); this.tint.addUpdateRange(0, this.n * 4); this.tint.needsUpdate = true; } }
  /** Once per picture. v knows what the camera sees and where shadows fall. Copies that cast come first, so each pass can stop at its own count. */
  cull(v) {
    const n = this.all, B = this.b, I = this.I, m = this.mesh, sh = m.castShadow, L = LIST; let k = 0; if (!n) { m.visible = false; return; }
    if (sh) for (let i = 0, q = 0; i < n; i++, q += 4) if (MARK[i] = v.casts(B[q], B[q + 1], B[q + 2], B[q + 3]) ? 1 : 0) L[k++] = i; this.cast = k;
    for (let i = 0, q = 0; i < n; i++, q += 4) if (!(sh && MARK[i]) && v.sees(B[q], B[q + 1], B[q + 2], B[q + 3])) L[k++] = i;
    let same = !this.stale && k === this.shown; for (let i = 0; i < k; i++) if (I[i] !== L[i]) { same = false; I[i] = L[i]; } this.stale = false; this.shown = k; m.count = k; m.visible = k > 0; if (same || !k) return;
    const S = this.a, D = m.instanceMatrix.array, T = this.ta, E = T && this.tint.array; for (let i = 0; i < k; i++) { let a = I[i] * 16, d = i * 16; for (let e = 0; e < 16; e++) D[d++] = S[a++]; if (T) { a = I[i] * 4; d = i * 4; E[d] = T[a]; E[d + 1] = T[a + 1]; E[d + 2] = T[a + 2]; E[d + 3] = T[a + 3]; } }
    const M = m.instanceMatrix; M.clearUpdateRanges(); M.addUpdateRange(0, k * 16); M.needsUpdate = true; if (T) { this.tint.clearUpdateRanges(); this.tint.addUpdateRange(0, k * 4); this.tint.needsUpdate = true; }
  }
}

/** Cut one big mesh into blocks that can be skipped one by one when they are out of view. */
export function blocks(geo, size, make) {
  const P = geo.attributes.position, I = geo.index.array, M = new Map(), g3 = new THREE.Group(); g3.matrixAutoUpdate = false;
  for (let t = 0; t < I.length; t += 3) { const v = I[t], k = Math.floor(P.getX(v) / size) * 8192 + Math.floor(P.getZ(v) / size); let L = M.get(k); if (!L) M.set(k, L = []); L.push(v, I[t + 1], I[t + 2]); }
  for (const L of M.values()) { const g = new THREE.BufferGeometry(), b = new THREE.Box3(), p = new THREE.Vector3(); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); g.setIndex(new THREE.BufferAttribute(new Uint32Array(L), 1)); for (const v of L) b.expandByPoint(p.fromBufferAttribute(P, v)); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = make(settle(g)); m.frustumCulled = true; m.matrixAutoUpdate = false; g3.add(m); }
  return g3;
}
