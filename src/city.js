// The streamed city. Three rings around the player:
//   near  - full detail (walls, kerbs, markings, furniture, shops, collisions), about the area of the minimap
//   far   - the same squares as light shells, out to the view distance
//   sky   - towers and the other boroughs, always resident and tiny
// Squares load off the main thread as you approach and are dropped from GPU and system memory once you are well past.
import * as THREE from 'three';
import { unpack, bus, clamp } from './core.js';
import { U, lit } from './light.js';
import { blocks } from './build.js';
import { lean, picture, stored } from './art.js';
import { facadeMaterial } from './facade.js';
import { wallsOf } from './walls.js';
import { amend } from './landmarks.js';
import { groundMaterial, paintMaterial, waterMaterial } from './groundmat.js';
import { Decks } from './decks.js';

export const SURF = { WATER: 0, ROAD: 1, WALK: 2, GRASS: 3, LOT: 4, PATH: 5, PIER: 6, BUILDING: 7 };
const NEAR_IN = 250, NEAR_OUT = 370, FAR_PAD = 260, CELL = 16;

async function textureArray(url, astc, flat) {
  if (!astc) { const t = new THREE.DataArrayTexture(new Uint8Array(flat.flat()), 1, 1, flat.length); t.needsUpdate = true; return t; }
  const p = await unpack(url), { w, h, layers, mips, srgb } = p.meta;
  const t = new THREE.CompressedArrayTexture(mips.map(([a, b], i) => ({ data: p['m' + i], width: a, height: b })), w, h, layers, THREE.RGBA_ASTC_4x4_Format, THREE.UnsignedByteType);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return lean(t);
}

const free = function () { this.array = null; };   // once a buffer is on the GPU the copy in system memory can go
function geo(a, pre, attrs) {
  const g = new THREE.BufferGeometry();
  for (const [name, key, size, norm] of attrs) { const b = new THREE.BufferAttribute(a[pre + key], size, norm); b.onUpload(free); g.setAttribute(name, b); }
  const i = new THREE.BufferAttribute(a[pre + 'idx'], 1); i.onUpload(free); g.setIndex(i);
  return g;
}
const WALLS = [['position', 'pos', 4, false], ['normal', 'nrm', 4, true], ['aFac', 'fac', 4, false], ['aSty', 'sty', 4, false], ['aCol', 'col', 4, true]];
const GROUND = [['position', 'pos', 4, false], ['normal', 'nrm', 4, true], ['aSur', 'sur', 4, false]];
const PAINT = [['position', 'pos', 4, false], ['aMk', 'mk', 4, false]];

/** The land side of the map ends at a hoarding (limits.js): it stands LINE metres inside the edge and is TALL metres high; nothing gets closer to it than GAP. */
export const LINE = 3.2, TALL = 2.44, GAP = 1.4;

/** One map with its own grid of squares: 0 is Manhattan and Brooklyn, 1 is the airport. `off` keeps their keys apart. */
export const ROOF = 62, WORLD = [-5600, 12400, -7800, 9800];   // from this height you may leave the map and fly over the rest of New York; and how far
const REGIONS = [{ dir: 'data/city', off: 0 }, { dir: 'data/lga', off: 100000 }], SPLIT = 5400;

export class City {
  constructor(view) { this.regions = []; this.region = null; this.decks = null; this.view = view; this.near = new Map(); this.far = new Map(); this.queue = []; this.busy = 0; this.stats = { loaded: 0, dropped: 0 }; this.stamp = 0; this.blocks = []; this.blockAt = new Map(); }

  async load(say) {
    say(.05, 'Reading the street grid');
    const v = this.view, [base, light, sky, base2, light2, spans, ga, gn, fc] = await Promise.all([unpack('data/city/base.bin'), unpack('data/city/light.bin'), unpack('data/city/skyline.bin'), unpack('data/lga/base.bin'), unpack('data/lga/light.bin'), fetch('data/city/bridges.json').then((r) => r.json()),
      textureArray('assets/city/ground_a.bin', v.astc, [[74, 74, 77, 220], [74, 74, 77, 220], [150, 148, 143, 210], [140, 133, 126, 210], [70, 90, 45, 240], [110, 110, 112, 200], [120, 114, 106, 210]]),
      textureArray('assets/city/ground_n.bin', v.astc, Array(7).fill([128, 128, 128, 255])), textureArray('assets/city/facade.bin', v.astc, Array(3).fill([128, 128, 128, 225]))]);
    this.decks = new Decks(spans); this.spans = spans; await Promise.all(REGIONS.map(async (R) => { R.edges = await fetch(R.dir + '/edges.json').then((r) => r.json()); })); this.tiles = new Map();
    for (const [i, [bs, lg]] of [[base, light], [base2, light2]].entries()) { const m = bs.meta, R = this.regions[i] = { ...REGIONS[i], i, meta: m, h: bs.height, x0: m.x0, z0: m.z0, T: m.tile, ntx: m.ntx, ntz: m.ntz, x1: m.x0 + m.ntx * m.tile, z1: m.z0 + m.ntz * m.tile, lightM: lg.meta };
      { const a = lg.light, k = R.lightA = new Uint8Array(a.length / 4); for (let j = 0; j < k.length; j++) k[j] = a[j * 4]; } for (const t of m.tiles) { t.R = R; this.tiles.set(R.off + t[1] * m.ntx + t[0], t); }
      const L = lg.meta, lt = R.tex = new THREE.DataTexture(lg.light, L.w, L.h); lt.minFilter = lt.magFilter = THREE.LinearFilter; lt.needsUpdate = true; lt.onUpdate = () => { lt.image.data = null; }; }
    const m = this.meta = base.meta; Object.assign(this, { x0: m.x0, z0: m.z0, T: m.tile, ntx: m.ntx, ntz: m.ntz, x1: this.regions[0].x1, z1: this.regions[0].z1 }); this._enter(this.regions[0]);
    const N = v.noise; this.mWall = facadeMaterial(fc, N); this.mGround = groundMaterial(ga, gn, N); this.mPaint = paintMaterial(ga, N); this.mWater = waterMaterial(N);
    this.root = new THREE.Group(); v.scene.add(this.root);
    // which squares are resident, so the always-loaded skyline can hide its stand-ins for them
    this.mask = new THREE.DataTexture(new Uint8Array(m.ntx * m.ntz * 4), m.ntx, m.ntz); this.mask.needsUpdate = true;
    say(.3, 'Raising the skyline'); this._skyline(sky, fc, N); await this._distance();
  }

  _skyline(s, fc, N) {
    const mat = facadeMaterial(fc, N), prev = mat.onBeforeCompile; mat.customProgramCacheKey = () => 'facadeSky';
    mat.onBeforeCompile = (sh) => {
      prev(sh); sh.uniforms.tMask = { value: this.mask }; sh.uniforms.uN = { value: this.ntx };
      sh.vertexShader = 'attribute float aTile; uniform sampler2D tMask; uniform float uN;\n' + sh.vertexShader.replace(/}\s*$/, `
        if (aTile > 0.5) { float t = aTile - 1.0; if (texelFetch(tMask, ivec2(int(mod(t, uN) + 0.5), int(floor(t / uN + 0.001))), 0).r > 0.5) gl_Position = vec4(0.0, 0.0, -9.0, 1.0); }\n}`);
    };
    const g = new THREE.BufferGeometry(), A = (n, a, k, z) => g.setAttribute(n, new THREE.BufferAttribute(a, k, z));
    A('position', s.pos, 3); A('normal', s.nrm, 4, true); A('aFac', s.fac, 4); A('aSty', s.sty, 4); A('aCol', s.col, 4, true); A('aTile', s.tile, 1); g.setIndex(new THREE.BufferAttribute(s.idx, 1));
    this.skyMesh = blocks(g, 512, (q) => { const m = new THREE.Mesh(q, mat); m.renderOrder = 6; m.layers.enable(2); return m; }); this.root.add(this.skyMesh);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(s.land, 3)); lg.setIndex(new THREE.BufferAttribute(s.landi, 1)); lg.computeVertexNormals();
    const land = new THREE.Mesh(lg, lit(new THREE.MeshStandardMaterial({ color: 0x4d4b46, roughness: 1 }))); land.renderOrder = 7; land.layers.enable(2); this.root.add(land);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000, 24, 24).rotateX(-Math.PI / 2), this.mWater); w.renderOrder = 8; w.layers.enable(2); this.root.add(w);
  }

  /** Over the part of town that is only scenery? */
  outside(x, z) { const R = this.at(x); return x < R.x0 || x > R.x1 || z < R.z0 || z > R.z1; }
  /** The map this point belongs to. */
  at(x) { return x > SPLIT ? this.regions[1] : this.regions[0]; }
  _enter(R) { this.region = R; const L = R.lightM; U.tCity.value = R.tex; U.uCity.value.set(L.x0, L.z0, 1 / (L.w * L.res), 1 / (L.h * L.res)); }

  async _distance() { for (const R of this.regions) await this._sheet(R); }
  async _sheet(R) { // a coarse terrain sheet with a picture of the streets, just under the real ground, for everything far away
    const t = await new THREE.TextureLoader().loadAsync(R.dir + '/ground.webp'); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
    const { hnx, hnz, hg } = R.meta, k = 2, nx = Math.floor((hnx - 1) / k), nz = Math.floor((hnz - 1) / k), p = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2), id = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const o = j * (nx + 1) + i, x = i * k * hg, z = j * k * hg; p[o * 3] = R.x0 + x; p[o * 3 + 1] = R.h[j * k * hnx + i * k] / 100 - .55; p[o * 3 + 2] = R.z0 + z; uv[o * 2] = x / (R.ntx * R.T); uv[o * 2 + 1] = z / (R.ntz * R.T); if (i < nx && j < nz) id.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals();
    const mt = lit(new THREE.MeshStandardMaterial({ map: t, roughness: .95, alphaTest: .5 }), (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y -= 5.0 * (1.0 - smoothstep(110.0, 190.0, distance(cameraPosition.xz, position.xz)));'); }, 'dist'); this.root.add(blocks(g, 512, (q) => { const m = new THREE.Mesh(q, mt); m.renderOrder = 7; m.layers.enable(2); return m; }));
  }

  key(x, z) { const R = this.at(x), a = Math.floor((x - R.x0) / R.T), b = Math.floor((z - R.z0) / R.T); return a < 0 || b < 0 || a >= R.ntx || b >= R.ntz ? -1 : R.off + b * R.ntx + a; }
  _gap(t, x, z) { const a = t.R.x0 + t[0] * this.T, b = t.R.z0 + t[1] * this.T, dx = Math.max(a - x, 0, x - a - this.T), dz = Math.max(b - z, 0, z - b - this.T); return Math.sqrt(dx * dx + dz * dz); }

  /** Decide what should be resident. `vx,vz` lets a fast car pull in the squares it is about to reach. */
  /** The covered stretch of street this point is under, or null. */
  cover(x, z, y = -99) { if (this.room) return this.room.cover(); for (const c of this.meta.cover || []) { const a = x - c[0], b = z - c[1], s = a * c[2] + b * c[3]; if (Math.abs(s) < c[4] && Math.abs(b * c[2] - a * c[3]) < c[5] && y < c[6] + c[7] * s) return c; } return null; }
  /** Everything else asks this class about walls and floors; while you are in a building the room answers. */
  enterRoom(R) { this.room = R; this.last = 0; if (R) { U.uCovA.value.set(R.mid[0], R.mid[1], 1, 0); U.uCovB.value.set(400, 400, R.y + 60, 0); } }
  _cover(x, z) {
    let best = null, d = 420; for (const c of this.meta.cover || []) { const q = Math.hypot(x - c[0], z - c[1]) - c[4]; if (q < d) { d = q; best = c; } }
    if (best) { U.uCovA.value.set(best[0], best[1], best[2], best[3]); U.uCovB.value.set(best[4], best[5], best[6], best[7]); } else U.uCovB.value.set(0, 0, 0, 0);
  }
  update(x, z, vx = 0, vz = 0) {
    if (this.room) return;
    this._cover(x, z); { const R = this.at(x); if (R !== this.region) this._enter(R); }
    if (this.view.lost) return; const now = performance.now(); if (now - (this.last || 0) < 180) return; this.last = now;
    const ax = x + vx * 2.6, az = z + vz * 2.6, view = this.view.q.view; let changed = false;
    this.queue.length = 0;
    for (const [k, t] of this.tiles) {
      const d = this._gap(t, x, z), e = Math.min(d, this._gap(t, ax, az));
      const n = this.near.get(k), f = this.far.get(k);
      if (n) { if (d > NEAR_OUT && e > NEAR_OUT) { this._drop(k, true); changed = true; } } else if (e < NEAR_IN) this.queue.push([e - 400, k, true]);
      if (t[3]) { if (f) { if (d > view + FAR_PAD) { this._drop(k, false); changed = true; } } else if (d < view) this.queue.push([d, k, false]); }
    }
    this.queue.sort((a, b) => a[0] - b[0]);
    if (changed) this._mask();
    this._pump();
  }
  _pump() {
    while (this.busy < 5 && this.queue.length) {
      const [, k, near] = this.queue.shift(), M = near ? this.near : this.far; if (M.has(k)) continue;
      const t = this.tiles.get(k), e = { k, t, state: 'loading' }; M.set(k, e); this.busy++;
      unpack(`${t.R.dir}/${near ? 'near' : 'far'}/${t[0]}_${t[1]}.bin`).then((a) => { e.a = a; if (e.state === 'loading') e.state = 'ready'; }, () => { M.delete(k); }).finally(() => { this.busy--; });
    }
  }
  /** Called every frame: at most one full square, or a few light ones, is handed to the GPU. */
  integrate() {
    if (this.room) return;
    let budget = 4;
    for (const e of this.near.values()) if (e.state === 'ready') { this._build(e); this._mask(); return; }
    for (const e of this.far.values()) if (e.state === 'ready') { e.state = 'live'; amend(e.a, e.t.R.x0 + e.t[0] * this.T, e.t.R.z0 + e.t[1] * this.T, this.T, this.meta.q, this.meta.qoff); e.b = this._mesh(geo(e.a, 'b_', WALLS), this.mWall, e.t, 4, true); e.b.castShadow = true; e.b.layers.enable(1); e.a = null; this._mask(); if (--budget <= 0) return; }
  }
  _mesh(g, mat, t, order, tall) {
    const { q, qoff } = this.meta, m = new THREE.Mesh(g, mat), h = tall ? t[2] + 6 : 60;
    m.scale.setScalar(q); m.position.set(t.R.x0 + t[0] * this.T - qoff, -qoff, t.R.z0 + t[1] * this.T - qoff); m.updateMatrix(); m.matrixAutoUpdate = false; m.matrixWorldNeedsUpdate = true;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((qoff + this.T / 2) / q, (qoff + h / 2) / q, (qoff + this.T / 2) / q), (Math.hypot(this.T * .72, h / 2) + (tall ? 45 : 4)) / q);
    m.renderOrder = order; m.layers.enable(2); this.root.add(m);
    m.frustumCulled = false; requestAnimationFrame(() => { m.frustumCulled = true; });   // first draw uploads the buffers right away, while the square is still far off
    return m;
  }
  _build(e) {
    const a = e.a, t = e.t; amend(a, t.R.x0 + t[0] * this.T, t.R.z0 + t[1] * this.T, this.T, this.meta.q, this.meta.qoff); e.state = 'live'; e.parts = []; e.walls = wallsOf(a, t.R.x0 + t[0] * this.T, t.R.z0 + t[1] * this.T, this.meta.q, this.meta.qoff);
    if (a.b_idx) { const m = this._mesh(geo(a, 'b_', WALLS), this.mWall, t, 1, true); m.castShadow = true; m.layers.enable(1); e.parts.push(m); }
    if (a.g_idx) e.parts.push(this._mesh(geo(a, 'g_', GROUND), this.mGround, t, 3, false));
    if (a.m_idx) { const m = this._mesh(geo(a, 'm_', PAINT), this.mPaint, t, 5, false); e.parts.push(m); }
    e.surface = a.surface.slice();
    if (a.c_xy) e.col = this._grid(a, t);
    e.props = {}; for (const k in a.meta.cols) e.props[k] = { n: a.meta.cols[k], a: a[k].slice() };
    e.a = null; this.stats.loaded++; bus.emit('square+', e, a);
  }
  _grid(a, t) {
    const ox = t.R.x0 + t[0] * this.T, oz = t.R.z0 + t[1] * this.T, n = a.c_off.length - 1, xy = new Float32Array(a.c_xy.length), N = this.T / CELL, cells = Array.from({ length: N * N }, () => []);
    for (let i = 0; i < xy.length; i += 2) { xy[i] = a.c_xy[i] / 20 + ox; xy[i + 1] = a.c_xy[i + 1] / 20 + oz; }
    for (let i = 0; i < n; i++) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let j = a.c_off[i] * 2; j < a.c_off[i + 1] * 2; j += 2) { x0 = Math.min(x0, xy[j]); x1 = Math.max(x1, xy[j]); z0 = Math.min(z0, xy[j + 1]); z1 = Math.max(z1, xy[j + 1]); }
      for (let c = clamp(Math.floor((z0 - 1 - oz) / CELL), 0, N - 1); c <= clamp(Math.floor((z1 + 1 - oz) / CELL), 0, N - 1); c++) for (let b = clamp(Math.floor((x0 - 1 - ox) / CELL), 0, N - 1); b <= clamp(Math.floor((x1 + 1 - ox) / CELL), 0, N - 1); b++) cells[c * N + b].push(i);
    }
    return { xy, off: a.c_off.slice(), id: a.c_id.slice(), top: a.c_top.slice(), base: a.c_base.slice(), cells, N, ox, oz, mark: new Uint32Array(n) };
  }
  _drop(k, near) {
    const M = near ? this.near : this.far, e = M.get(k); if (!e) return; e.state = 'gone'; M.delete(k);
    if (near && e.parts) bus.emit('square-', e);
    for (const m of e.parts || (e.b ? [e.b] : [])) { this.root.remove(m); m.geometry.dispose(); }
    e.parts = e.props = e.surface = e.col = e.walls = e.a = null; this.stats.dropped++;
  }
  _mask() { // light shells step aside where full squares stand; skyline stand-ins step aside for both
    const d = this.mask.image.data; d.fill(0);
    for (const [k, e] of this.far) if (e.state === 'live') { const n = this.near.get(k); e.b.visible = !(n && n.state === 'live'); if (k < 100000) d[k * 4] = 255; }
    for (const [k, e] of this.near) if (e.state === 'live' && k < 100000) d[k * 4] = 255;
    this.mask.needsUpdate = true;
  }
  /** True once every full-detail square that should surround this point is in place. */
  ready(x, z) { if (this.room) return true; for (const [k, t] of this.tiles) if (this._gap(t, x, z) < 130) { const e = this.near.get(k); if (!e || e.state !== 'live') return false; } return true; }

  /** How open the sky is here, 0..1. */
  sky(x, z, y) { if (this.room) return 0; if (this.decks.on(x, z, y)) return 1; const R = this.at(x), L = R.lightM, i = clamp(Math.floor((x - L.x0) / L.res), 0, L.w - 1), j = clamp(Math.floor((z - L.z0) / L.res), 0, L.h - 1); return R.lightA[j * L.w + i] / 255; }

  // ------------------------------------------------------------------ physics queries
  // Each of these takes the height y of whoever is asking: up on a bridge the answer is the bridge (see decks.js).
  terrain(x, z, y) {
    if (this.room) return this.room.y; if (this.isle && x < this.regions[0].x0) return this.isle.height(x, z, y); const D = this.decks.on(x, z, y); if (D) return D.y; const R = this.at(x), { hg, hnx, hnz } = R.meta, fx = clamp((x - R.x0) / hg, 0, hnx - 1.001), fz = clamp((z - R.z0) / hg, 0, hnz - 1.001), i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, h = R.h, o = j * hnx + i;
    return ((h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + hnx] * (1 - a) + h[o + hnx + 1] * a) * b) / 100;
  }
  _raw(x, z) { const k = this.key(x, z); if (k < 0) return 0; const e = this.near.get(k); if (!e || !e.surface) return this.tiles.has(k) ? 31 : 0; return e.surface[(((z - e.t.R.z0) % this.T) | 0) * this.T + (((x - e.t.R.x0) % this.T) | 0)]; }
  surface(x, z, y) { if (this.room) return 2; if (this.isle && x < this.regions[0].x0) return this.isle.sur(x, z); return this.decks.on(x, z, y) ? 1 : this._raw(x, z) >> 4; }
  raised(x, z) { if (this.room) return 0; const a = x - .5, b = z - .5, tx = a - Math.floor(a), tz = b - Math.floor(b), r = (i, j) => (this._raw(a + i + .001, b + j + .001) & 15) / 15; return (r(0, 0) * (1 - tx) + r(1, 0) * tx) * (1 - tz) + (r(0, 1) * (1 - tx) + r(1, 1) * tx) * tz; }
  /** Height you stand on: terrain plus the kerb. Water drops away. */
  ground(x, z, y) { if (this.room) return this.room.ground(x, z, y); if (this.isle && x < this.regions[0].x0) return this.isle.height(x, z, y) || -1.4; const D = this.decks.on(x, z, y); if (D) return D.y; return this.surface(x, z) === 0 ? -1.4 : this.terrain(x, z) + this.raised(x, z) * .15; }

  /** The highest thing to stand on here that is no higher than y: the ground or a roof. */
  deck(x, z, y) {
    if (this.room) return this.room.y; let d = this.ground(x, z, y); this._cells(x, z, .1, (c, i) => { const t = c.top[i]; if (t > d && t <= y && City.inside(c.xy, c.off[i] * 2, c.off[i + 1] * 2, x, z)) d = t; });
    const L = this.blockAt.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)); if (L) for (const q of L) { const dx = x - q.x, dz = z - q.z; if (q.top > d && q.top <= y && Math.abs(dx * q.ux + dz * q.uz) < q.a && Math.abs(dx * q.vx + dz * q.vz) < q.b) d = q.top; } return d;
  }

  /** Stand something solid in the city that is not a building: a box with half sizes a (along u) and b (along v), as high as top. */
  block(q) { q.r = Math.hypot(q.a, q.b); this.blocks.push(q); const n = 32, r = q.r + 5; for (let j = Math.floor((q.z - r) / n); j <= Math.floor((q.z + r) / n); j++) for (let i = Math.floor((q.x - r) / n); i <= Math.floor((q.x + r) / n); i++) { const k = i * 4096 + j; let L = this.blockAt.get(k); if (!L) this.blockAt.set(k, L = []); L.push(q); } }
  _pushBlocks(p, r, y) {
    const L = this.blockAt.get(Math.floor(p.x / 32) * 4096 + Math.floor(p.z / 32)); let hit = null; if (!L) return hit;
    for (const q of L) { if (y > q.top) continue; const dx = p.x - q.x, dz = p.z - q.z, s = dx * q.ux + dz * q.uz, t = dx * q.vx + dz * q.vz, cs = clamp(s, -q.a, q.a), ct = clamp(t, -q.b, q.b); let ex = s - cs, et = t - ct, d = Math.hypot(ex, et), out;
      if (d > r) continue; if (d > 1e-5) { ex /= d; et /= d; out = r - d; } else { const a = q.a - Math.abs(s), b = q.b - Math.abs(t); if (a < b) { ex = Math.sign(s) || 1; et = 0; out = a + r; } else { ex = 0; et = Math.sign(t) || 1; out = b + r; } }
      const nx = q.ux * ex + q.vx * et, nz = q.uz * ex + q.vz * et; p.x += nx * out; p.z += nz * out; hit = { x: nx, z: nz }; }
    return hit;
  }
  _rayBlocks(ox, oy, oz, dx, dy, dz, best) {
    for (const q of this.blocks) { const ax = ox - q.x, az = oz - q.z, m = q.r + best; if (ax * ax + az * az > m * m) continue; const s = ax * q.ux + az * q.uz, t = ax * q.vx + az * q.vz, ds = dx * q.ux + dz * q.uz, dt = dx * q.vx + dz * q.vz; let a = 0, b = best;
      for (const [o, d, h] of [[s, ds, q.a], [t, dt, q.b]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) b = -1; continue; } const u = (-h - o) / d, v = (h - o) / d; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }
      if (b > a && a > 0 && a < best && oy + dy * a < q.top) best = a; }
    return best;
  }

  _cells(x, z, r, f) {
    const s = ++this.stamp, R = this.at(x);
    for (let zz = Math.floor((z - r - R.z0) / CELL); zz <= Math.floor((z + r - R.z0) / CELL); zz++) for (let xx = Math.floor((x - r - R.x0) / CELL); xx <= Math.floor((x + r - R.x0) / CELL); xx++) {
      const N = this.T / CELL, e = this.near.get(R.off + Math.floor(zz / N) * R.ntx + Math.floor(xx / N)); if (!e || !e.col) continue;
      const c = e.col; for (const i of c.cells[(zz % N) * N + (xx % N)]) if (c.mark[i] !== s) { c.mark[i] = s; f(c, i); }
    }
  }
  static inside(xy, a, b, x, z) { let c = false; for (let i = a, j = b - 2; i < b; j = i, i += 2) if ((xy[i + 1] > z) !== (xy[j + 1] > z) && x < (xy[j] - xy[i]) * (z - xy[i + 1]) / (xy[j + 1] - xy[i + 1]) + xy[i]) c = !c; return c; }
  /** Push a circle out of buildings. Returns the wall normal if it touched one. */
  push(p, r, y = 0) {
    if (this.room) return this.room.push(p, r, y); if (this.isle && p.x < this.regions[0].x0 - 60) { const q = this.isle.push(p, r, y), R = this.regions[0]; if (p.x < WORLD[0]) p.x = WORLD[0]; const n = y > ROOF ? WORLD[2] : R.z0 + LINE + GAP + r, s = y > ROOF ? WORLD[3] : R.z1 - LINE - GAP - r; if (p.z < n && p.z > n - 60) { p.z = n; return { x: 0, z: 1 }; } if (p.z > s && p.z < s + 60) { p.z = s; return { x: 0, z: -1 }; } return q; }   // the harbour
    { const D = this.decks.on(p.x, p.z, y - .5); if (D && y < D.y + 7) return this.decks.hold(p, r, D); }
    let hit = null; const R = this.at(p.x);
    this._cells(p.x, p.z, r, (c, i) => {
      if (y > c.top[i]) return; const a = c.off[i] * 2, b = c.off[i + 1] * 2, xy = c.xy, ins = City.inside(xy, a, b, p.x, p.z); let best = 1e9, qx = 0, qz = 0;
      for (let k = a, j = b - 2; k < b; j = k, k += 2) { const dx = xy[k] - xy[j], dz = xy[k + 1] - xy[j + 1], t = clamp(((p.x - xy[j]) * dx + (p.z - xy[j + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), x = xy[j] + dx * t, z = xy[j + 1] + dz * t, d = (x - p.x) ** 2 + (z - p.z) ** 2; if (d < best) { best = d; qx = x; qz = z; } }
      if (!ins && best >= r * r) return; const d = Math.sqrt(best) || 1e-4; let nx = (p.x - qx) / d, nz = (p.z - qz) / d; if (ins) { nx = -nx; nz = -nz; }
      p.x = qx + nx * r; p.z = qz + nz * r; hit = { x: nx, z: nz };
    });
    if (this.blocks.length) hit = this._pushBlocks(p, r, y) || hit;
    { const g = LINE + GAP + r, n = R.z0 + g, s = R.z1 - g, e = R.x1 - g, w = R.x0 + g, far = p.z < n - 60 || p.z > s + 60 || p.x > e + 60 || p.x < w - 60 && !(this.isle && R === this.regions[0]); if (far || y > ROOF) { const W = WORLD; if (p.x < W[0]) { p.x = W[0]; hit = { x: 1, z: 0 }; } if (p.x > W[1]) { p.x = W[1]; hit = { x: -1, z: 0 }; } if (p.z < W[2]) { p.z = W[2]; hit = { x: 0, z: 1 }; } if (p.z > W[3]) { p.z = W[3]; hit = { x: 0, z: -1 }; } } else { if (p.z < n) { p.z = n; hit = { x: 0, z: 1 }; } if (p.z > s) { p.z = s; hit = { x: 0, z: -1 }; } if (p.x > e) { p.x = e; hit = { x: -1, z: 0 }; } if (p.x < w && !(this.isle && R === this.regions[0])) { p.x = w; hit = { x: 1, z: 0 }; } } }
    return hit;
  }
  /** Distance along a ray to the first building or the ground. */
  ray(ox, oy, oz, dx, dy, dz, max) {
    if (this.room) return this.room.ray(ox, oy, oz, dx, dy, dz, max);
    let best = max; const s = ++this.stamp, h = Math.hypot(dx, dz), R = this.at(ox);
    if (h > 1e-4) {
      const ux = dx / h, uz = dz / h, N = this.T / CELL; let cx = Math.floor((ox - R.x0) / CELL), cz = Math.floor((oz - R.z0) / CELL); const sx = ux > 0 ? 1 : -1, sz = uz > 0 ? 1 : -1;
      let tx = Math.abs(ux) < 1e-6 ? 1e9 : ((cx + (ux > 0 ? 1 : 0)) * CELL + R.x0 - ox) / ux, tz = Math.abs(uz) < 1e-6 ? 1e9 : ((cz + (uz > 0 ? 1 : 0)) * CELL + R.z0 - oz) / uz; const ex = Math.abs(CELL / (ux || 1e-9)), ez = Math.abs(CELL / (uz || 1e-9));
      for (let n = 0, t0 = 0; n < 90 && t0 < best * h; n++) {
        const e = this.near.get(R.off + Math.floor(cz / N) * R.ntx + Math.floor(cx / N)), c = e && e.col;
        if (c) for (const i of c.cells[((cz % N) + N) % N * N + ((cx % N) + N) % N]) {
          if (c.mark[i] === s) continue; c.mark[i] = s; const xy = c.xy, a = c.off[i] * 2, b = c.off[i + 1] * 2;
          for (let k = a, j = b - 2; k < b; j = k, k += 2) { const ax = xy[j] - ox, az = xy[j + 1] - oz, wx = xy[k] - xy[j], wz = xy[k + 1] - xy[j + 1], den = ux * wz - uz * wx; if (Math.abs(den) < 1e-9) continue; const t = (ax * wz - az * wx) / den, u = (ax * uz - az * ux) / den; if (t > 0 && u >= 0 && u <= 1 && t / h < best && oy + dy * t / h < c.top[i]) best = t / h; }
        }
        if (tx < tz) { t0 = tx; tx += ex; cx += sx; } else { t0 = tz; tz += ez; cz += sz; }
      }
    }
    const up = this.decks.on(ox, oz, oy); if (this.blocks.length && !up) best = this._rayBlocks(ox, oy, oz, dx, dy, dz, best); if (this.isle && ox < R.x0) best = this.isle.ray(ox, oy, oz, dx, dy, dz, best);
    for (const [d, o, at, vert] of [[dz, oz, dz < 0 ? R.z0 + LINE : R.z1 - LINE, true], [dx, ox, dx > 0 ? R.x1 - LINE : R.x0 + LINE, false]]) if (Math.abs(d) > 1e-6 && (vert || dx > 0 || !this.isle || R !== this.regions[0])) { const t = (at - o) / d; if (t > 0 && t < best && oy + dy * t < (vert ? this.terrain(ox + dx * t, at) : this.terrain(at, oz + dz * t)) + TALL) best = t; }
    if (dy < -1e-3) { const m = Math.min(best, 30), g = (this.terrain(ox + dx * m, oz + dz * m, up ? oy : undefined) - oy) / dy; if (g > 0 && g < best) best = g; }
    return best;
  }
  clear(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1; return this.ray(ax, ay, az, dx / d, dy / d, dz / d, d) >= d - .3; }
}
