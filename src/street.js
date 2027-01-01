// Fills the streets around you with furniture, trees, signals, signs and shopfronts from the resident city squares.
import * as THREE from 'three';
import { bus, hash, dist2, clamp } from './core.js';
import { Kit, Pool, kitMaterial } from './build.js';
import { MODELS } from './models.js';
import { treeModels, treeMaterial, treeShadow, leafColour, pitModel, fallenLeaves } from './trees.js';
import { stoopModel, fenceModel, STEP } from './stoops.js';
import { shopGeometry, shopMaterial, signAtlas, roomAtlas, awningGeometry, awningMaterial, awningColour } from './shops.js';
import { lit, hazed, U } from './light.js';
import { Screens } from './screens.js';
import { Survey, detailPools, detailJobs, shut } from './details.js';
import { unitBox, trimMaterial, acModel, flowerModel, poleModel, flagGeometry, flagMaterial, Blades, dress } from './walls.js';

const NEWS = [[.55, .06, .05], [.06, .16, .42], [.62, .42, .05], [.08, .30, .16], [.45, .45, .44]], CART = [[.75, .10, .06], [.05, .25, .55], [.80, .55, .05], [.08, .42, .20]];
const BIKE = [[.05, .12, .45], [.45, .05, .05], [.08, .08, .09], [.55, .55, .56], [.10, .35, .30], [.65, .35, .05]];

function bars() { // railing and grating pattern for fire escapes
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; for (let i = 0; i < 16; i++) g.fillRect(i * 16 + 5, 0, 5, 128); g.fillRect(0, 0, 256, 9); g.fillRect(0, 118, 256, 10); g.fillRect(0, 60, 256, 5);
  for (let i = 0; i < 22; i++) g.fillRect(0, 130 + i * 6, 256, 3); for (let i = 0; i < 9; i++) g.fillRect(i * 31, 128, 6, 128); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function escapeGeometry() { // one storey: landing, rails on three sides and the stair up; width is stretched per building
  const p = [], n = [], uv = [], id = []; const q = (a, b, c, d, N, u) => { const k = p.length / 3; [a, b, c, d].forEach((v, i) => { p.push(...v); n.push(...N); uv.push(...u[i]); }); id.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const D = 1.05, r = (w) => [[0, .505], [w, .505], [w, .995], [0, .995]], f = (w) => [[0, .01], [w, .01], [w, .49], [0, .49]];
  q([-.5, 0, 0], [.5, 0, 0], [.5, 0, D], [-.5, 0, D], [0, 1, 0], f(3)); q([-.5, 0, D], [.5, 0, D], [.5, .95, D], [-.5, .95, D], [0, 0, 1], r(3)); q([.5, 0, D], [.5, 0, 0], [.5, .95, 0], [.5, .95, D], [1, 0, 0], r(1)); q([-.5, 0, 0], [-.5, 0, D], [-.5, .95, D], [-.5, .95, 0], [-1, 0, 0], r(1));
  q([-.36, .02, .2], [-.36, .02, .75], [.3, 3.15, .75], [.3, 3.15, .2], [-.6, .8, 0], [[0, .01], [.6, .01], [.6, .49], [0, .49]]); q([-.36, .1, .75], [.3, 3.2, .75], [.3, 3.95, .75], [-.36, .9, .75], [0, 0, 1], [[0, .505], [2.2, .505], [2.2, .995], [0, .995]]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); return g;
}

export class Street {
  constructor(view, city) {
    this.v = view; this.c = city; this.squares = new Set(); this.root = new THREE.Group(); view.scene.add(this.root); this.dirty = true; this.at = new THREE.Vector3(1e9, 0, 0); this.step = 0; this.solid = new Map(); this.survey = new Survey(this);
    bus.on('square+', (e, a) => { this.squares.add(e); this._solids(e); this.survey.add(e, a); this.fresh = true; }); bus.on('square-', (e) => { this.squares.delete(e); this.solid.delete(e.k); this.fresh = true; });
  }
  build() {
    const M = this.mat = kitMaterial(), P = this.pools = {}, mk = (n, kit, cap, o) => { P[n] = new Pool(this.root, kit.geometry(), M, cap, { cull: true, ...o }); };
    mk('lamp', MODELS.lamp(), 700, { shadow: true }); mk('signalPole', MODELS.signalPole(), 260, { shadow: true }); mk('signalArm', MODELS.signalArm(), 260, { shadow: true }); mk('signalHead', MODELS.signalHead(), 620, { shadow: true });
    for (const n of ['hydrant', 'bin', 'mailbox', 'shelter', 'subway', 'cart', 'planter', 'steam', 'watertower', 'shed']) mk(n, MODELS[n](), { bin: 260, watertower: 420, shed: 420, cart: 60, shelter: 60 }[n] || 140, { shadow: n !== 'watertower' });
    mk('stoop0', stoopModel(8), 170, { shadow: true }); mk('stoop1', stoopModel(3), 170, { shadow: true }); mk('fence', fenceModel(), 620, { shadow: true });
    mk('newsbox', MODELS.newsbox(), 260, { shadow: true }); mk('manhole', MODELS.manhole(), 260); mk('rack', MODELS.bikerack(false), 200); mk('bike', MODELS.bikerack(true), 200, { shadow: true });
    for (let i = 0; i < 4; i++) mk('sign' + i, MODELS.signpost(i), 220); for (let i = 0; i < 3; i++) mk('hvac' + i, MODELS.hvac(i), 900);
    const T = treeModels(), tm = treeMaterial(this.v.noise), td = treeShadow(tm); this.tree = T.map((g) => g.map((q, i) => { const p = new Pool(this.root, q, tm, [70, 190, 900][i], { shadow: i < 2, order: 12, cull: i < 2 }); p.mesh.customDepthMaterial = td; return p; }));
    mk('pit0', pitModel(false), 90); mk('pit1', pitModel(true), 90, { shadow: true }); mk('fallen', fallenLeaves(), 90); for (let i = 0; i < 3; i++) mk('bags' + i, MODELS.bags(i), 60, { shadow: true });
    P.trim = new Pool(this.root, unitBox(), trimMaterial(this.v.noise), 5600, { order: 9, cull: true }); mk('ac', acModel(), 700, { shadow: true }); mk('flower', flowerModel(), 120); mk('pole', poleModel(), 90, { shadow: true }); P.flag = new Pool(this.root, flagGeometry(), flagMaterial(), 90, { order: 12, cull: true });
    const bl = this.blades = new Blades(this.c.meta.cats); P.blade = new Pool(this.root, bl.geometry(), bl.material(), 420, { shadow: true, order: 9 }); P.blade.mesh.layers.enable(2);
    this.screens = new Screens(this.root, this.v);
    // signal lamps: three per head, recoloured when the lights change
    this.lampMat = hazed(new THREE.MeshBasicMaterial({ toneMapped: false }), (s) => { s.vertexShader = 'attribute vec4 aTint; varying vec4 vT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aTint;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vT;').replace('#include <color_fragment>', 'diffuseColor.rgb = vT.rgb;'); }, 'lamp');
    P.bulb = new Pool(this.root, new THREE.CircleGeometry(.125, 12).rotateY(Math.PI), this.lampMat, 1900, { order: 11 });
    const at = signAtlas(this.c.meta.cats); this.signs = at; P.shop = new Pool(this.root, shopGeometry(), shopMaterial(this.c.meta.cats, at.t, at.start, roomAtlas(this.c.meta.cats), this.v.noise), 3200, { order: 2 }); P.awning = new Pool(this.root, awningGeometry(), awningMaterial(), 900, { shadow: true, order: 9, cull: true });
    const fm = lit(new THREE.MeshStandardMaterial({ map: bars(), alphaTest: .4, side: THREE.DoubleSide, color: 0x1b1d1e, roughness: .6, metalness: .4 }), null, 'escape'); P.escape = new Pool(this.root, escapeGeometry(), fm, 2600, { shadow: true, order: 9, tint: false, cull: true });
    detailPools(this.root, this.v.noise, M, P); this._nameplates(); this.v.pools = [...Object.values(P), ...this.tree.flat()].filter((p) => p.b); P.shop.mesh.layers.enable(2); for (const t of this.tree) t[2].mesh.layers.enable(2);
  }

  /** Street-name plates for the nearest corners, drawn from the real names. */
  _nameplates() {
    const n = this.nPlate = 24, c = this.plateCanvas = document.createElement('canvas'); c.width = 1024; c.height = n * 64; const t = this.plateTex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
    const p = [], uv = [], nn = [], id = []; const g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) for (const s of [1, -1]) { const k = p.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(0, 0, 0); nn.push(0, 0, 1); uv.push(x * s * .5 + .5, (i + 1 - y) / n); } id.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id);
    const m = lit(new THREE.MeshStandardMaterial({ map: t, roughness: .45, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .06 }), null, 'plate'); const mesh = this.plates = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 11; this.root.add(mesh); this.plateFor = new Array(n).fill(null);
    this.post = new Pool(this.root, new Kit().paint(0x39443d, .55, .5).cyl(.045, .045, 3.7, 7).geometry(), this.mat, 60);
  }
  _plate(i, text, x, y, z, yaw) { // one plate, both faces; reads along the street it names
    if (this.plateFor[i] !== text) { this.plateFor[i] = text; const g = this.plateCanvas.getContext('2d'), Y = i * 64; g.fillStyle = '#0b5c3b'; g.fillRect(0, Y, 1024, 64); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(5, Y + 5, 1014, 54); g.fillStyle = '#fff'; g.font = '700 44px "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(text).width * 1.0; this.plateW = this.plateW || []; this.plateW[i] = clamp(w / 1024 * 2.1 + .22, .7, 1.55); g.save(); g.translate(512, Y + 34); g.scale(this.plateW[i] ? Math.min(1.9, 1024 / (this.plateW[i] / 1.0 * 640)) : 1, 1); g.fillText(text, 0, 0); g.restore(); this.plateTex.needsUpdate = true; }
    const P = this.plates.geometry.attributes.position, N = this.plates.geometry.attributes.normal, w = this.plateW[i] / 2, h = .235, dx = Math.sin(yaw), dz = Math.cos(yaw), nx = dz, nz = -dx; let k = i * 8;
    for (const s of [1, -1]) for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.setXYZ(k, x + dx * w * a * -s + dx * w + nx * .012 * s, y + b * h, z + dz * w * a * -s + dz * w + nz * .012 * s); N.setXYZ(k, nx * s, 0, nz * s); k++; }
  }

  /** Which way the nearest street runs, with -x towards the road; remembered per spot. */
  _along(x, z) { const M = this.ways || (this.ways = new Map()), k = Math.round(x * 4) * 1e6 + Math.round(z * 4); let y = M.get(k); if (y === undefined) { y = 0; const r = this.net && this.net.nearest(x, z); if (r) { const o = this.net.on(r.e, r.s); y = Math.atan2(o.dx, o.dz); if (o.dz * (o.x - x) - o.dx * (o.z - z) > 0) y += Math.PI; } if (M.size > 5000) M.clear(); M.set(k, y); } return y; }

  _solids(e) { // things you can bump into, as circles
    const L = [], p = e.props, add = (k, r, h, kind) => { const q = p[k]; if (q) for (let i = 0; i < q.a.length; i += q.n) L.push([q.a[i], q.a[i + 2], r, h, kind, q.a[i + 1]]); };
    add('p_lamp', .13, 8, 'lamp'); add('p_tree', .2, 5, 'tree'); add('signals', .14, 6, 'signal'); add('p_hydrant', .17, .9, 'hydrant'); add('p_bin', .3, .9, 'bin'); add('p_mailbox', .34, 1.2, 'mailbox'); add('p_newsbox', .28, 1.3, 'newsbox'); add('p_planter', .5, 1, 'planter'); add('p_cart', .9, 2, 'cart'); add('p_steam', .34, 2.7, 'steam'); add('p_signpost', .05, 2.7, 'signpost');
    const S = p.p_subway; if (S) for (let i = 0; i < S.a.length; i += 6) { const c = Math.cos(S.a[i + 3]), s = Math.sin(S.a[i + 3]); for (const sx of [-.95, .95]) for (let k = -2; k <= 2; k += .5) L.push([S.a[i] + c * sx + s * k, S.a[i + 2] - s * sx + c * k, .16, 1.1, 'rail', S.a[i + 1]]); }
    const B = p.p_shelter; if (B) for (let i = 0; i < B.a.length; i += 6) { const c = Math.cos(B.a[i + 3]), s = Math.sin(B.a[i + 3]); for (let k = -2; k <= 2; k += .5) L.push([B.a[i] + c * k - s * .62, B.a[i + 2] - s * k - c * .62, .1, 2.5, 'shelter', B.a[i + 1]]); }
    const T = p.p_stoop; if (T) for (let i = 0; i < T.a.length; i += 6) { const c = Math.cos(T.a[i + 3]), s = Math.sin(T.a[i + 3]), n = T.a[i + 4]; for (const sx of [-.62, .62]) for (let k = .3; k < n * .29 + .5; k += .5) L.push([T.a[i] + c * sx + s * k, T.a[i + 2] - s * sx + c * k, .22, n * .18, 'stoop', T.a[i + 1]]); for (let k = .35; k < n * .29; k += .5) L.push([T.a[i] + s * k, T.a[i + 2] + c * k, .5, n * .18, 'stoop', T.a[i + 1]]); }
    const R = p.p_fence; if (R) for (let i = 0; i < R.a.length; i += 6) { const c = Math.cos(R.a[i + 3]), s = Math.sin(R.a[i + 3]); for (let u = .15 - R.a[i + 4] / 2; u < R.a[i + 4] / 2; u += .4) L.push([R.a[i] + c * u, R.a[i + 2] - s * u, .1, .95, 'fence', R.a[i + 1]]); }
    this.solid.set(e.k, L);
  }
  /** Solid street objects near a point. */
  near(x, z, r, f) { for (const [k, L] of this.solid) { const t = this.c.tiles.get(k), a = this.c.x0 + t[0] * 256, b = this.c.z0 + t[1] * 256; if (x < a - r - 1 || z < b - r - 1 || x > a + 257 + r || z > b + 257 + r) continue; for (const o of L) if (o[4] !== 'gone' && dist2(o[0], o[1], x, z) < (r + o[2]) * (r + o[2])) f(o); } }
  push(p, r) { this.near(p.x, p.z, r, (o) => { const dx = p.x - o[0], dz = p.z - o[1], d = Math.hypot(dx, dz) || .01, m = r + o[2]; if (d < m) { p.x = o[0] + dx / d * m; p.z = o[1] + dz / d * m; } }); }

  each(key, R, f) { const x = this.at.x, z = this.at.z, R2 = R * R; for (const e of this.squares) { const q = e.props && e.props[key]; if (!q) continue; const a = q.a, n = q.n; for (let i = 0; i < a.length; i += n) { const d = (a[i] - x) * (a[i] - x) + (a[i + 2] - z) * (a[i + 2] - z); if (d < R2) f(a, i, d); } } const I = this.iso; if (I && (I.at[0] - x) ** 2 + (I.at[1] - z) ** 2 < (R + 240) ** 2) { const q = I.props[key]; if (q) { const a = q.a, n = q.n; for (let i = 0; i < a.length; i += n) { const d = (a[i] - x) * (a[i] - x) + (a[i + 2] - z) * (a[i + 2] - z); if (d < R2) f(a, i, d); } } } }

  /** One job per frame, so refilling the street is never felt. `time` drives the signals. */
  update(pos, time, signalState) {
    this.screens.update(pos, this.squares, this.fresh); this.survey.work();
    if (this.fresh || dist2(pos.x, pos.z, this.at.x, this.at.z) > 14 * 14) { this.at.copy(pos); this.fresh = false; this.dirty = true; this.step = 0; }
    const k = this.v.q.props; if (this.dirty) { const J = this.jobs || (this.jobs = this._jobs()); J[this.step++](k); if (this.step >= J.length) { this.step = 0; this.dirty = false; } }
    if ((this.sigT = (this.sigT || 0) - 1) <= 0) { this.sigT = 10; this._bulbs(time, signalState); }
  }
  fill(pos, time, state) { this.survey.finish(); this.screens.update(pos, this.squares, true); this.at.copy(pos); this.fresh = this.dirty = false; for (const j of this.jobs || (this.jobs = this._jobs())) j(this.v.q.props); this._bulbs(time, state); }

  _jobs() {
    const P = this.pools, simple = (n, key, R, tint) => (k) => { const p = P[n]; p.begin(); this.each(key, R * k, (a, i) => { const c = tint ? tint(a[i + 5], a[i]) : null; c ? p.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 4], a[i + 4], ...c) : p.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]); }); p.end(); };
    const J = [
      (k) => { for (const t of this.tree) for (const q of t) q.begin(); this.each('p_tree', 340 * k, (a, i, d) => { const h = clamp(a[i + 5] | 0, 0, 3), s = a[i + 4], c = leafColour(h, a[i] + a[i + 2]); let l = d < 34 * 34 ? 0 : d < 100 * 100 ? 1 : 2; const T = this.tree[h]; while (l < 2 && T[l].n >= T[l].cap) l++; T[l].add(a[i], a[i + 1], a[i + 2], a[i + 3], s, s * (.92 + .16 * hash(a[i])), s, ...c); }); for (const t of this.tree) for (const q of t) q.end(); },
      (k) => { const A = P.pit0, B = P.pit1, F = P.fallen; A.begin(); B.begin(); F.begin(); this.each('p_tree', 85 * k, (a, i, d) => { const [x, y, z] = [a[i], a[i + 1], a[i + 2]], c = leafColour(clamp(a[i + 5] | 0, 0, 3), x + z), pal = Math.floor(c[3]), t = c[3] - pal, u = [[.42, .27, .03], [.25, .13, .03], [.28, .07, .02]][pal]; if (this.c.surface(x, z) === 2) { const w = this._along(x, z); (hash(x, z) < .4 ? B : A).add(x + Math.cos(w) * .27, y + .005, z - Math.sin(w) * .27, w); } if (d < 55 * 55 && t > .12) F.add(x, y, z, hash(x) * 6.3, .75 + t * .6, 1, .75 + t * .6, ...u); }); A.end(); B.end(); F.end(); },
      (k) => { const h = U.uHour.value, night = h > 17.5 || h < 8.5; for (let v = 0; v < 3; v++) P['bags' + v].begin(); if (night) this.each('p_lamp', 80 * k, (a, i) => { const q = hash(a[i], a[i + 2]); if (q > .42) return; const w = a[i + 3], o = 1.5 + q, s = q < .2 ? 1 : -1; P['bags' + (q * 71 | 0) % 3].add(a[i] + Math.cos(w) * o * s - Math.sin(w) * .1, a[i + 1], a[i + 2] - Math.sin(w) * o * s - Math.cos(w) * .1, w + (s < 0 ? Math.PI : 0), .9 + q * .5); }); for (let v = 0; v < 3; v++) P['bags' + v].end(); },
      (k) => { const p = P.lamp, L = []; p.begin(); this.each('p_lamp', 330 * Math.max(k, .8), (a, i, d) => { p.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]); if (d < 230 * 230) L.push(a[i] + Math.sin(a[i + 3]) * 2.25 * a[i + 4], a[i + 1] + 8.38 * a[i + 4], a[i + 2] + Math.cos(a[i + 3]) * 2.25 * a[i + 4], 105); }); p.end(); this.each('d_plamp', 150, (a, i) => L.push(a[i], a[i + 1] + 3.5, a[i + 2], 34)); for (const q of this.extra || []) if ((q[0] - this.at.x) ** 2 + (q[2] - this.at.z) ** 2 < 230 * 230) L.push(q[0], q[1], q[2], 70); this.v.lamps(L, this.at.x, this.at.z); },
      (k) => { const a = P.signalPole, b = P.signalArm, c = P.signalHead; a.begin(); b.begin(); c.begin(); this.heads = []; this.each('signals', 230 * k, (q, i) => { const [x, y, z, yaw, arm, e, dir] = q.subarray(i, i + 7); a.add(x, y, z, yaw); b.add(x, y, z, yaw, arm, 1, 1); const cs = Math.cos(yaw), sn = Math.sin(yaw), H = (l, h) => { const hx = x + cs * l, hz = z - sn * l; c.add(hx, y + h, hz, yaw); this.heads.push(hx - sn * .115, y + h, hz - cs * .115, yaw, e, dir); }; H(arm * .97, 5.0); if (arm > 5.2) H(arm * .48, 4.93); H(-.02, 3.3); }); a.end(); b.end(); c.end(); this.sigT = 0; },
      (k) => { const s = P.shop, w = P.awning, cats = this.c.meta.cats; s.begin(); w.begin(); this.each('shops', 235 * k, (a, i, d) => { const [x, y, z, yaw, W, cat, seed, H] = a.subarray(i, i + 8); const sh = shut(seed, cat, cats[cat]); s.add(x, y, z, yaw, 1, 1, 1, W, sh ? cat + 64 : cat, seed, H); if (!sh && d < 170 * 170 && cat >= 0 && W > 3.4) { const n = cats[cat]; if (!['lobby', 'vacant', 'garage', 'bank', 'office', 'theatre'].includes(n) && seed < 1 && hash(seed, 5) < .34) { const c = awningColour(n, seed); w.add(x + Math.sin(yaw) * .1, y + Math.min(H - .12, 4.35) - .95, z + Math.cos(yaw) * .1, yaw, W - .3, 1, 1, c.r, c.g, c.b, hash(seed, 6) < .4 ? 1 : 0); } } }); s.end(); w.end(); },
      (k) => dress(this.squares, P, this.at.x, this.at.z, k),
      (k) => { const p = P.blade; p.begin(); this.each('shops', 190 * k, (a, i) => { const [x, y, z, yaw, W, cat, seed, H] = a.subarray(i, i + 8), w = this.blades.of[cat]; if (!(w >= 0) || W < 3.2 || seed >= 1 || hash(seed, 8) > (['bar', 'hotel', 'liquor', 'garage'].includes(this.c.meta.cats[cat]) ? .7 : .22)) return; const s = (hash(seed, 9) < .5 ? -1 : 1) * (W / 2 - .3); p.add(x + Math.cos(yaw) * s, y + Math.max(H, 4) + .1, z - Math.sin(yaw) * s, yaw, 1, 1, 1, w, hash(seed, 10) * 6.99 | 0, hash(seed, 11) * 6.99 | 0, hash(seed, 12)); }); p.end(); },
      (k) => { const A = P.stoop0, B = P.stoop1; A.begin(); B.begin(); this.each('p_stoop', 165 * k, (a, i) => { const m = Math.floor(a[i + 5]), t = a[i + 5] - m, C = STEP[m === 3 ? 0 : m === 2 ? 1 : 2], f = .82 + .3 * t; (a[i + 4] > 5 ? A : B).add(a[i], a[i + 1], a[i + 2], a[i + 3], 1, 1, 1, C[0] * f, C[1] * f, C[2] * f); }); A.end(); B.end(); },
      (k) => { const F = P.fence; F.begin(); this.each('p_fence', 95 * k, (a, i) => { const w = a[i + 3], c = Math.cos(w), s = Math.sin(w), n = Math.max(1, Math.round(a[i + 4] / 1.2)), q = a[i + 4] / n; for (let j = 0; j < n; j++) { const u = (j + .5) * q - a[i + 4] / 2; F.add(a[i] + c * u, a[i + 1], a[i + 2] - s * u, w, q / 1.2, 1, 1); } }); F.end(); },
      (k) => { const p = P.escape; p.begin(); this.each('p_fireescape', 190 * k, (a, i) => { const n = a[i + 5]; for (let f = 0; f < n; f++) p.add(a[i] + Math.sin(a[i + 3]) * .04, a[i + 1] + 4.25 + f * 3.15, a[i + 2] + Math.cos(a[i + 3]) * .04, a[i + 3], a[i + 4] * (f % 2 ? -1 : 1), 1, 1); }); p.end(); },
      simple('hydrant', 'p_hydrant', 120), simple('bin', 'p_bin', 120), simple('mailbox', 'p_mailbox', 130), simple('newsbox', 'p_newsbox', 100, (v) => NEWS[v | 0]), simple('shelter', 'p_shelter', 200), simple('subway', 'p_subway', 220), simple('cart', 'p_cart', 170, (v) => CART[v | 0]), simple('planter', 'p_planter', 130), simple('steam', 'p_steam', 260), simple('manhole', 'p_manhole', 62), simple('shed', 'p_shed', 260), simple('watertower', 'p_watertower', 420),
      (k) => { const a = P.rack, b = P.bike; a.begin(); b.begin(); this.each('p_bikerack', 95 * k, (q, i) => { const v = q[i + 5] | 0; if (hash(q[i], 4) < .62) b.add(q[i], q[i + 1], q[i + 2], q[i + 3], 1, 1, 1, ...BIKE[v]); else a.add(q[i], q[i + 1], q[i + 2], q[i + 3]); }); a.end(); b.end(); },
      (k) => { for (let v = 0; v < 4; v++) P['sign' + v].begin(); this.each('p_signpost', 95 * k, (q, i) => P['sign' + (q[i + 5] | 0)].add(q[i], q[i + 1], q[i + 2], q[i + 3])); for (let v = 0; v < 4; v++) P['sign' + v].end(); },
      (k) => { for (let v = 0; v < 3; v++) P['hvac' + v].begin(); this.each('p_hvac', 260 * k, (q, i) => P['hvac' + (q[i + 5] | 0)].add(q[i], q[i + 1], q[i + 2], q[i + 3], q[i + 4])); for (let v = 0; v < 3; v++) P['hvac' + v].end(); },
      () => { const L = []; this.each('signs', 75, (a, i, d) => L.push([d, a.subarray(i, i + 7)])); L.sort((a, b) => a[0] - b[0]); const names = this.c.region.meta.names; this.post.begin(); let i = 0; for (const [, s] of L.slice(0, this.nPlate / 2)) { this.post.add(s[0], s[1], s[2], 0); this._plate(i++, names[s[4]], s[0], s[1] + 3.28, s[2], s[3] + Math.PI); this._plate(i++, names[s[6]], s[0], s[1] + 3.02, s[2], s[5] + Math.PI); } const p = this.plates.geometry.attributes.position; for (let k = i * 8; k < p.count; k++) p.setXYZ(k, 0, -99, 0); p.needsUpdate = true; this.plates.geometry.attributes.normal.needsUpdate = true; this.post.end(); },
      ...detailJobs(this),
    ];
    return J;
  }
  _bulbs(time, state) { // state(edge, dir) -> 0 green, 1 amber, 2 red
    const p = this.pools.bulb, H = this.heads; if (!H || !state) return; p.begin(); const on = [[.05, 3.2, 1.3], [4.2, 2.2, .06], [4.6, .12, .05]], off = [[.004, .05, .025], [.07, .04, .004], [.08, .006, .004]];
    for (let i = 0; i < H.length; i += 6) { const s = state(H[i + 4], H[i + 5]); for (let k = 0; k < 3; k++) { const lit_ = (k === 0 && s === 2) || (k === 1 && s === 1) || (k === 2 && s === 0), c = k === 0 ? 2 : k === 1 ? 1 : 0; p.add(H[i], H[i + 1] + (1 - k) * .35, H[i + 2], H[i + 3], 1, 1, 1, ...(lit_ ? on : off)[c]); } } p.end();
  }
}
