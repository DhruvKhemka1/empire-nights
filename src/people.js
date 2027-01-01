// Everyone on foot: a rolling cast of fifty scanned people, how they walk the real pavements and crossings,
// how they notice things, and how they are drawn.
import { lean } from './art.js';
import * as THREE from 'three';
import { unpack, bus, clamp, damp, dampAngle, lerp, wrap, rand, pick, chance, hash, dist2, TAU, smooth } from './core.js';
import { Rig, Bones, loadRigs, SKIN_PARS, SKIN_N, SKIN_P } from './rig.js';
import { lit } from './light.js';
import { settle, EVER } from './build.js';
import { sway, shove } from './motion.js';
import { hotAt } from './places.js';
import { ride, seated, rise, push } from './boarding.js';
import { G } from './g.js';

/** Faces that also come with a close-up skin; everybody else uses the street one. */
const SHARP = new Set(['Business_Female_01', 'Business_Male_02', 'Business_Male_03', 'Business_Male_04', 'Female_Adult_03', 'Female_Adult_04', 'Female_Adult_05', 'Female_Adult_11', 'Male_Adult_03', 'Male_Adult_07', 'Male_Adult_09', 'Male_Adult_18', 'Police_Male_03']);
export const CAST = { danny: 'Male_Adult_07', lena: 'Female_Adult_04', theo: 'Business_Male_02', hale: 'Business_Male_03', roz: 'Female_Party_02', dolly: 'Business_Female_02', raul: 'Male_Adult_13', grady: 'Male_Adult_14', pauly: 'Male_Adult_02', bash: 'Male_Adult_06', mickey: 'Male_Adult_20', cop: 'Police_Male_03', swat: 'Police_Male_02', detective: 'Police_Male_07', guard: 'Security_Male_01', oskar: 'Male_Adult_03', vince: 'Business_Male_04', mrsliang: 'Female_Adult_05', ana: 'Business_Female_01', chef: 'Chef_Female_01', courier: 'Delivery_Male_01', worker: 'Construction_Male_08', hand: 'Wood_Male_01', kostas: 'Business_Male_07', manager: 'Business_Male_06', bank: 'Business_Female_03' };
const RESERVED = new Set(['Female_Party_02', 'Business_Female_02', 'Male_Adult_13', 'Male_Adult_14', 'Business_Male_07', 'Male_Adult_06', 'Male_Adult_20', 'Male_Adult_07', 'Female_Adult_04', 'Business_Male_02', 'Business_Male_03', 'Police_Male_03', 'Police_Male_02', 'Police_Male_07', 'Security_Male_01', 'Business_Male_04', 'Female_Adult_05', 'Male_Adult_03', 'Business_Female_01']);
export { RESERVED };
const LOD = [11, 30, 66], CAPS = [10, 18, 26, 30], WALKS = ['walk_neutral', 'walk_neutral_02', 'walk_fast_01', 'walk_neutral', 'walk_cool_01', 'walk_stroll_01', 'walk_neutral_02'], IDLES = ['idle_neutral_01', 'idle_neutral_02', 'idle_waiting_01', 'idle_breathe_01', 'idle_look_around_01'];

/** Cloth, skin, hair, eyes and shoes from one drawing: a second sheet says how the surface tilts and what it is made of. */
function skinned(m, tBone, key, flip, det, noise) { // compressed skins are stored bottom row first
  return lit(m, (s) => {
    s.uniforms.tBone = { value: tBone }; s.uniforms.tDet = { value: det }; s.uniforms.tNz = { value: noise };
    s.vertexShader = SKIN_PARS + s.vertexShader.replace('#include <beginnormal_vertex>', SKIN_N).replace('#include <begin_vertex>', SKIN_P + 'vWho.w = position.y * 1e-4;\n');
    s.fragmentShader = '#define FLESH skin_\n#define HAIRY hair_\n#define STRAND strand_\n' + s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vWho; uniform sampler2D tDet, tNz; float skin_, hair_, eye_, gear_, strand_, fine_; vec3 tilt_;').replace('#include <map_fragment>', `#include <map_fragment>
      oid_ = floor(vWho.x + 0.5) + 64.0; { vec3 c = diffuseColor.rgb; float top = ${flip ? '1.0 - vMapUv.y' : 'vMapUv.y'}; bool upper = top < 0.6667, body = upper && vMapUv.x < 0.5; vec2 du = vec2(vMapUv.x, ${flip ? '(vMapUv.y - 0.33333) * 1.5' : 'top * 1.5'});
        vec3 d = texture2D(tDet, du).rgb; tilt_ = upper ? vec3(d.rg * 2.0 - 1.0, 0.0) : vec3(0.0); skin_ = upper ? 1.0 - abs(d.b - 0.5) * 2.0 : 0.0; hair_ = upper ? max(d.b - 0.5, 0.0) * 2.0 : vMapUv.x < 0.5 ? 1.0 : 0.0; gear_ = !upper && vMapUv.x >= 0.5 ? 1.0 : 0.0; eye_ = 0.0;
        if (body && vWho.z > 0.0) { float a = (vWho.y - 0.5) * 1.1 * vWho.z; vec3 k = vec3(0.57735), q = c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cos(a)); q = max(q, 0.0); q = mix(vec3(dot(q, vec3(0.3, 0.6, 0.1))), q, 0.55 + 0.4 * fract(vWho.y * 3.7)) * (0.7 + 0.7 * fract(vWho.y * 7.31)); c = mix(q, c, smoothstep(0.15, 0.6, skin_)); }
        if (upper && !body) { vec2 h = vec2(vMapUv.x * 2.0 - 1.0, top * 1.5); float e = length(h - vec2(0.262, 0.931)); if (e < 0.10) { eye_ = 1.0; skin_ = hair_ = 0.0; tilt_ = vec3(0.0); c *= mix(1.0, 0.42, smoothstep(0.026, 0.062, e)); } else if (h.y > 0.59 && h.x < 0.215) { c *= 0.55; skin_ = 0.6; } }
        vec2 mu = vMapUv * (body ? vec2(3200.0, 2400.0) : vec2(1200.0, 900.0)); float mm = max(length(dFdx(mu)), length(dFdy(mu))), fl = clamp(log2(mm * 4.0), 0.0, 6.0); fine_ = smoothstep(1.5, 0.45, mm) * (1.0 - eye_);       // threads and pores (millimetres), only when close enough to see
        strand_ = (d.r - 0.5) * 0.9; if (fine_ > 0.01) { if (body && skin_ < 0.5) { float a = textureLod(tNz, mu * vec2(0.0313, 0.0040), fl).a - 0.5, b = textureLod(tNz, mu * vec2(0.0040, 0.0313) + 0.37, fl).a - 0.5; tilt_.xy += vec2(a, b) * 0.34 * fine_; c *= 1.0 + (a + b) * 0.26 * fine_; }
          else { vec4 fn = textureLod(tNz, mu * vec2(0.05, hair_ > 0.5 ? 0.006 : 0.05), fl); strand_ += (fn.a - 0.5) * 0.25 * fine_; tilt_.xy += (fn.ba - 0.5) * fine_ * 0.12; c *= 1.0 + (fn.a - 0.5) * fine_ * mix(0.10, 0.34, hair_); } }
        c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.13 * skin_);
        diffuseColor.rgb = c * (1.0 - 0.35 * uWet * (1.0 - skin_)); }`)
      .replace('#include <normal_fragment_maps>', `if (eye_ < 0.5) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 a = dFdx(vMapUv), b = dFdy(vMapUv); ${flip ? '' : 'a.y = -a.y; b.y = -b.y;'} vec3 A = cross(q1, normal), B = cross(normal, q0), T = A * a.x + B * b.x, S = A * a.y + B * b.y; float l = max(dot(T, T), dot(S, S)), k = l > 0.0 ? faceDirection / sqrt(l) : 0.0;
        vec2 t = tilt_.xy * 1.15; normal = normalize(T * (t.x * k) + S * (t.y * k) + normal * sqrt(max(1.0 - dot(t, t), 0.05))); }
        diffuseColor.rgb *= 1.0 + 0.45 * (1.0 - skin_) * (1.0 - gear_) * (1.0 - eye_) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);   // the fuzz on cloth catches light at the edges`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.90, 0.56, smoothstep(0.105, 0.07, vWho.w)), 0.50, skin_); roughnessFactor = mix(roughnessFactor, 0.60, hair_); if (gear_ > 0.5) roughnessFactor = 0.42; if (eye_ > 0.5) roughnessFactor = 0.07; roughnessFactor *= 1.0 - 0.45 * uWet;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= mix(mix(0.80, 0.68, skin_), 0.22, hair_); material.specularF90 = mix(mix(0.45, 0.80, skin_), 0.10, hair_); if (gear_ + eye_ > 0.5) material.specularF90 = 1.0;');
  }, key);
}

class Avatar { // one scanned person: mesh, texture and the pools that draw copies of them
  constructor(P, name) { this.P = P; this.name = name; this.g = P.chars[name] && /Female/.test(name) ? 'f' : 'm'; this.users = 0; this.live = false; this.t = 0; }
  async load(hi) {
    const su = `assets/people/tex_${this.name}.${hi && SHARP.has(this.name) ? 'h' : 'l'}.bin`, du = su.replace('tex_', 'det_'), skin = () => (this.P.view.astc ? unpack(su) : new THREE.TextureLoader().loadAsync(`assets/people/tex_${this.name}.jpg`)), relief = () => (this.P.view.astc ? unpack(du) : null), [c, t, d] = await Promise.all([unpack(`assets/people/char_${this.name}.bin`), skin(), relief()]); if (this.dead) return;
    const n = c.meta.verts, pos = new Int16Array(n * 4), nrm = new Int8Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { pos[i * 4 + k] = c.pos[i * 3 + k]; nrm[i * 4 + k] = c.nrm[i * 3 + k]; } } this.pos = pos; this.meta = c.meta; this.mi = c.mi?.slice(); this.md = c.md?.slice(); this.h = c.meta.h;
    const A = this.attr = { position: new THREE.BufferAttribute(pos, 4), normal: new THREE.BufferAttribute(nrm, 4, true), uv: new THREE.BufferAttribute(t.isTexture ? c.uv.slice() : c.uv.map((v, i) => (i & 1 ? 65535 - v : v)), 2, true), aSi: new THREE.BufferAttribute(c.si.slice(), 4), aSw: new THREE.BufferAttribute(c.sw.slice(), 4, true) }, id = new THREE.BufferAttribute(c.idx.slice(), 1);
    let map; if (t.isTexture) { map = t; map.flipY = false; } else { map = new THREE.CompressedTexture(t.meta.mips.map(([a, b], i) => ({ data: t['m' + i], width: a, height: b })), t.meta.w, t.meta.h, THREE.RGBA_ASTC_4x4_Format); map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = false; lean(map); } map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = hi ? 8 : 4; map.needsUpdate = true; this.map = map;
    let det; if (d) { det = new THREE.CompressedTexture(d.meta.mips.map(([a, b], i) => ({ data: d['m' + i], width: a, height: b })), d.meta.w, d.meta.h, THREE.RGBA_ASTC_4x4_Format); det.minFilter = THREE.LinearMipmapLinearFilter; det.magFilter = THREE.LinearFilter; det.generateMipmaps = false; det.anisotropy = 2; lean(det); } else det = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255, 128, 128, 128, 255]), 2, 1); det.needsUpdate = true; this.det = det;
    const P = this.P; this.mat = skinned(new THREE.MeshStandardMaterial({ map, alphaTest: .45, side: THREE.DoubleSide, roughness: 1, metalness: 0 }), P.bones.t, t.isTexture ? 'person0' : 'person', !t.isTexture, det, P.view.noise); 
    let at = 0; this.pools = c.meta.lods.map((k, i) => { const m = P._mesh(A, id, at, k, this.mat, hi ? Math.min(CAPS[i], 6) : CAPS[i], i < 2); at += k; return m; }); this.id = id; this.lod0 = c.meta.lods[0]; this.live = true;
  }
  /** A private copy of the face that can move: for whoever is talking. */
  face() { if (this.f) return this.f; const p = new THREE.BufferAttribute(this.pos.slice(), 4); p.setUsage(THREE.DynamicDrawUsage); const m = this.P._mesh({ ...this.attr, position: p }, this.id, 0, this.lod0, this.mat, 1, true); return (this.f = { m, p, w: {}, on: false }); }
  drop() { this.dead = true; this.live = false; for (const m of [...(this.pools || []), ...(this.f ? [this.f.m] : [])]) { this.P.root.remove(m); m.geometry.dispose(); m.dispose(); } this.map?.dispose(); this.det?.dispose(); this.mat?.dispose(); this.pools = this.attr = this.pos = null; }
}

export class Person {
  constructor(P, av, o = {}) {
    this.P = P; this.av = av; av.users++; this.rig = P.rigs[av.g]; this.g = av.g; this.x = o.x || 0; this.z = o.z || 0; this.y = P.city.ground(this.x, this.z, this.y); this.h = o.h || 0; this.seed = o.seed ?? Math.random(); this.vx = this.vz = this.vy = 0; this.mx = this.mz = 0; this.speed = 0; this.kind = o.kind || 'crowd'; this.hp = this.max = o.hp || 100; this.scale = o.scale || lerp(.955, 1.035, hash(this.seed, 2)); this.tone = o.tone ?? (this.kind === 'crowd' ? 1 : 0); this.state = 'idle'; this.t = 0; this.pitch = 0; this.limp = 0;
    this.walk = av.g === 'm' ? pick(WALKS) : pick(WALKS.slice(0, 5)); this.rest = pick(IDLES); const C = this.rig.clips; this.pace = clamp(C[this.walk].speed, .9, 1.5) * rand(.95, 1.12); this.a = C[this.rest]; this.at = rand(6); this.b = null; this.fade = 1; this.over = null; this.ow = 0; this.owT = 0; this.ot = 0; this.hx = this.hy = 0; this.row = -1; this.d = 1e9; this.vis = false; this.name = o.name;
  }
  clip(n, fade = .28) { const c = this.rig.clips[n]; if (!c || c === this.a) return; const lo = c.loop && this.a.loop; if (lo && this.fade < 1 && this.b) return; this.b = this.a; this.bt = this.at; this.at = lo ? this.at / this.a.dur * c.dur : c.loop ? 0 : rand(4); this.a = c; this.fade = 0; this.fr = 1 / fade; }
  /** Upper-body action on top of whatever the legs are doing. */
  gesture(n, secs = 3, from = 3) { const c = n && this.rig.clips[n]; if (!c) { this.owT = 0; this.gEnd = 0; return; } if (this.over !== c) { this.ot = rand(3); this.over = c; } this.overFrom = from; this.owT = 1; this.gEnd = secs; }
  lookAt(o) { this.look = o; }
  go(x, z, v) { const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz) || 1; this.mx = dx / d * v; this.mz = dz / d * v; return d; }
  stop() { this.mx = this.mz = 0; }
  turnTo(x, z) { this.fh = Math.atan2(x - this.x, z - this.z); }
  get down() { return this.state === 'down' || this.state === 'air'; } get off() { return this.hide || !!this.seat; } get dead() { return this.hp <= 0; }

  animate(dt) { // pick the clip that matches how fast the feet are moving, and keep it in step
    if (this.doll) return; if (this.d < 45 && !this.seat) sway(this, dt);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt * (this.fr || 4)); if (this.b) this.bt += dt * (this.br || 1); }
    if (!this.pose) { const v = this.speed, w = this.a.loop; if (v > (w ? .10 : .22)) { const run = v > (this.a.name.startsWith('run') ? 2.0 : 2.35), n = run ? (v > (this.a.name === 'run_fast_01' ? 4.1 : 4.6) ? 'run_fast_01' : 'run_neutral') : this.walk; this.clip(n, .22); } else this.clip(this.idle || this.rest, .3); }
    const c = this.a; let r = c.loop ? clamp(this.speed / c.speed, .55, 1.7) : 1; if (c.loop && this.back) r = -r; this.br = r; this.at += dt * r;
    if (this.over) { this.ot += dt; if (this.gEnd > 0 && (this.gEnd -= dt) <= 0) this.owT = 0; this.ow = damp(this.ow, this.owT, 7, dt); if (this.ow < .01 && !this.owT) this.over = null; }
    let tx = 0, ty = 0; const L = this.look; if (L && !this.down) { const dx = L.x - this.x, dz = L.z - this.z, a = wrap(Math.atan2(dx, dz) - this.h); if (Math.abs(a) < 2.0) { tx = clamp(a, -1.15, 1.15); ty = clamp(-Math.atan2((L.av ? L.y + 1.6 * (L.scale || 1) - (L.dip || 0) - (L.down ? 1.3 : 0) : L.y ?? this.y + 1.6) - (this.y + 1.62 * this.scale), Math.hypot(dx, dz) + .2), -.5, .6); } } this.hx = damp(this.hx, tx, 6, dt); this.hy = damp(this.hy, ty, 6, dt);
  }
}

export class People {
  constructor(view, city, net, street) {
    this.view = view; this.city = city; this.net = net; this.street = street; this.root = new THREE.Group(); view.scene.add(this.root); this.bones = new Bones(); this.list = []; this.av = new Map(); this.cross = []; this.density = 1; this.hourK = 1; this.time = 0; this.o = {}; this.o2 = {}; this.fleet = null; this.player = null; this.bumpT = 0; this.carts = new Map();
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); this.depth.onBeforeCompile = (s) => { s.uniforms.tBone = { value: this.bones.t }; s.vertexShader = SKIN_PARS + s.vertexShader.replace('#include <begin_vertex>', 'bones_(); vWho = aWho;\n' + SKIN_P); }; this.depth.customProgramCacheKey = () => 'personDepth';
    bus.on('square+', (e) => { const q = e.props.p_cart; if (q) for (let i = 0; i < q.a.length; i += q.n) this.carts.set(Math.round(q.a[i] * 8) + ',' + Math.round(q.a[i + 2] * 8), { x: q.a[i], z: q.a[i + 2], h: q.a[i + 3], v: q.a[i + 5], k: e.k, p: null }); }); bus.on('square-', (e) => { for (const [k, c] of this.carts) if (c.k === e.k) { if (c.p) this.remove(c.p); this.carts.delete(k); } });
  }
  async load(say) {
    this.chars = await (await fetch('assets/people/chars.json')).json(); this.rigs = await loadRigs(); this.rigs.m.city = this.rigs.f.city = this.city; this.pool = Object.keys(this.chars).filter((n) => !RESERVED.has(n)).sort(() => Math.random() - .5);
    say?.(.6, 'Waking the neighbours'); const first = this.pool.slice(0, 16); let k = 0; await Promise.all([this.avatar(CAST.danny, true), ...first.map((n) => this.avatar(n).then(() => say?.(.6 + ++k / 16 * .3)))]);
  }
  /** Load (or find) someone's body. */
  avatar(name, hi = false) { let a = this.av.get(name); if (!a) { a = new Avatar(this, name); a.keep = hi; a.p = a.load(hi && this.view.astc).then(() => a); this.av.set(name, a); } return a.p; }
  _mesh(attr, id, start, count, mat, cap, shadow) {
    const g = new THREE.BufferGeometry(); for (const k in attr) g.setAttribute(k, attr[k]); g.setIndex(id); g.setDrawRange(start, count); const who = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); who.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aWho', who); g.boundingSphere = EVER; settle(g);
    const m = new THREE.InstancedMesh(g, mat, cap); m.who = who; m.cap = cap; m.count = 0; m.n = 0; m.visible = false; m.frustumCulled = false; m.boundingSphere = EVER; m.castShadow = shadow; m.customDepthMaterial = this.depth; m.matrixAutoUpdate = false; m.renderOrder = 9; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(m); return m;
  }
  add(name, o) { const a = this.av.get(name); if (!a || !a.live) return null; const p = new Person(this, a, o); this.list.push(p); return p; }
  /** Bring a named character on stage, loading them first if need be. */
  async cast(name, o) { const n = CAST[name] || name; await this.avatar(n, !!CAST[name]); return this.add(n, { kind: 'cast', scale: 1, ...o }); }
  remove(p) { if (G.inside?.forget(p)) { p.av.users--; p.gone = true; return; } const i = this.list.indexOf(p); if (i < 0) return; G.multi?.lost(p); this.list.splice(i, 1); p.av.users--; p.gone = true; const c = this.cross.indexOf(p); if (c >= 0) this.cross.splice(c, 1); if (p.cart) p.cart.p = null; if (p.seat?.c.real === p) p.seat.c.real = null; }

  // ------------------------------------------------------------ walking the pavements
  _lat(E, sd, k) { const q = sd > 0 ? E.wr : E.wl; if (q) return q[0] + (q[1] - q[0]) * k; const w = sd > 0 ? E.sr : E.sl, a = Math.min(1.6, w * .42), b = Math.max(a + .1, w - .6); return a + (b - a) * k; }
  _pt(e, s, sd, k, o) { const E = this.net.edges[e]; this.net.on(E, clamp(s, 0, E.len), o); const off = sd > 0 ? E.hr + this._lat(E, 1, k) : -E.hl - this._lat(E, -1, k); o.x -= o.dz * off; o.z += o.dx * off; return o; }
  _ok(E, sd) { return E.r <= 2 && !E.inner && (sd > 0 ? E.sr : E.sl) > 1.3; }
  _mouth(E, end) { return end > 0 ? Math.max(E.len / 2, E.len - E.tb - (E.c & 2 ? 2.9 : .4)) : Math.min(E.len / 2, E.ta + (E.c & 1 ? 2.9 : .4)); }   // where the crossing is
  /** At the corner: carry on round, or cross one of the two streets. */
  _corner(p) {
    const N = this.net, E = N.edges[p.e], n = p.dir > 0 ? E.b : E.a, R = N.nodes[n].ring, k = R.findIndex((r) => r.e === p.e && r.d === -p.dir), out = p.sd * -p.dir, st = out > 0 ? 1 : -1, L = R.length, nb = R[(k + st + L) % L], O = [], F = p.state === 'flee'; const B = N.edges[nb.e], bs = -st * nb.d, be = -nb.d;
    if (nb.e !== p.e) { if (this._ok(B, bs)) O.push([F ? 4 : 1.5, 0]); if (this._ok(B, bs) && this._ok(B, -bs) && B.c & (be > 0 ? 2 : 1)) O.push([3.4, 1]); } if (!p.crossed && this._ok(E, -p.sd) && E.c & (p.dir > 0 ? 2 : 1)) O.push([F ? .4 : 1, 2]); if (!O.length) O.push([1, 3]);
    let r = Math.random() * O.reduce((a, b) => a + b[0], 0), c = O[0][1]; for (const [w, i] of O) if ((r -= w) <= 0) { c = i; break; } p.q = p.q || []; const pt = (e, s, sd) => { const o = this._pt(e, s, sd, p.lane, {}); return { x: o.x, z: o.z }; }; p.crossed = false;
    if (c === 0) { p.e = nb.e; p.sd = bs; p.dir = nb.d; p.s = this._mouth(B, be); p.q.push(pt(nb.e, p.s, bs)); }
    else if (c === 1) { const s = this._mouth(B, be); p.q.push(pt(nb.e, s, bs), { ...pt(nb.e, s, -bs), c: [nb.e, be], w: B.hl + B.hr }); const n2 = R[(k + 2 * st + 2 * L) % L], C = N.edges[n2.e], cs = -st * n2.d; if (n2.e !== p.e && this._ok(C, cs)) { p.e = n2.e; p.sd = cs; p.dir = n2.d; p.s = this._mouth(C, -n2.d); p.q.push(pt(p.e, p.s, cs)); } else { p.e = nb.e; p.sd = -bs; p.dir = nb.d; p.s = s; } }
    else if (c === 2) { const s = this._mouth(E, p.dir); p.q.push({ ...pt(p.e, s, -p.sd), c: [p.e, p.dir], w: E.hl + E.hr }); p.sd = -p.sd; p.s = s; p.crossed = true; if (chance(.4)) { p.dir = -p.dir; p.crossed = false; } }
    else p.dir = -p.dir;
  }
  _stroll(p, dt, v) { // follow the pavement; returns the point to walk towards
    if (p.q && p.q.length) { const g = p.q[0]; if (g.c && !p.road) { // stand at the kerb until it is safe
      const [e, d] = g.c, E = this.net.edges[e], nd = this.net.nodes[d > 0 ? E.b : E.a]; p.waited = (p.waited || 0) + dt; const need = g.w / 1.45 * .62, sig = this.net.walk(e, d, this.time); const jay = p.seed < .22 || p.state === 'flee' || p.waited > 50; let go = nd.sig ? sig >= need : p.waited > .5; if ((!go && jay) || !nd.sig) go = p.waited > .7 && this._quiet(p, g) ; if (!go) { p.stop(); p.fh = Math.atan2(g.x - p.x, g.z - p.z); if (p.waited > 2 && !p.over && chance(dt * .06)) p.gesture('cell_phone_textmessage', rand(6, 14), 3); return; } p.road = true; p.waited = 0; this.cross.push(p); if (p.over && p.over.name.startsWith('cell_phone_text')) p.gesture(null); }
      const d = p.go(g.x, g.z, p.road ? Math.max(v, 1.45) : v); if (d < .55) { if (p.road) { p.road = false; const i = this.cross.indexOf(p); if (i >= 0) this.cross.splice(i, 1); } p.q.shift(); } return; }
    const E = this.net.edges[p.e], end = this._mouth(E, p.dir); p.s = clamp(this.net.project(p.e, p.x, p.z).s, 0, E.len); if ((end - p.s) * p.dir < .9) { this._corner(p); return; } const o = this._pt(p.e, p.s + p.dir * 2.6, p.sd, clamp(p.lane + (p.sway || 0), 0, 1), this.o); const Z = this.zone; if (Z && p.d < 24) { let ux = o.x - p.x, uz = o.z - p.z; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; const rx = Z.x - p.x, rz = Z.z - p.z, al = rx * ux + rz * uz, la = rx * uz - rz * ux; if (al > -1.2 && al < 5 && Math.abs(la) < 1.9) { const q = this._pt(p.e, p.s, p.sd, 0, {}), side = (q.x - p.x) * uz - (q.z - p.z) * ux, g = Math.abs(side) > .2 ? Math.sign(side) : -Math.sign(la || 1), k = clamp(1.9 + la * g, 0, 2.6); o.x += uz * g * k; o.z -= ux * g * k; } } p.go(o.x, o.z, v);
  }
  _quiet(p, g) { if (!this.fleet) return true; for (const c of this.fleet.cars) { const d2 = dist2(c.x, c.z, p.x, p.z); if (d2 > 34 * 34) continue; const v = c.speed || c.v || 0; if (v < 1) { if (d2 < 9) return false; continue; } const fx = Math.sin(c.h), fz = Math.cos(c.h), mx = (p.x + g.x) / 2 - c.x, mz = (p.z + g.z) / 2 - c.z, a = mx * fx + mz * fz; if (a > -3 && a < 6 + v * 3.2 && Math.abs(mx * fz - mz * fx) < 9) return false; } return true; }
  // what drivers ask: is somebody on the crossing I am turning over, or standing in my way?
  crossing(t, pad, from = 0) { const P = t.p, n = P.length; for (const p of this.cross) { if (Math.abs(p.x - P[n - 2]) > 26 || Math.abs(p.z - P[n - 1]) > 26) continue; for (let i = 0; i < n; i += 2) { if (t.c[i / 2] < from) continue; if (dist2(P[i], P[i + 1], p.x, p.z) < (pad + 1.4) ** 2) return true; } const o = t.next && t.next.at(Math.min(5, t.next.len), this.o2); if (o && dist2(o.x, o.z, p.x, p.z) < 9) return true; } return false; }
  inRoad(x, z, r, f) { for (const p of this.cross) if (dist2(p.x, p.z, x, z) < r * r) f(p); if (this.strays) for (const p of this.strays) if (dist2(p.x, p.z, x, z) < r * r) f(p); }

  // ------------------------------------------------------------ who is around
  _place(p, e, s, sd) { p.e = e; p.sd = sd; p.dir = chance(.5) ? 1 : -1; p.lane = rand(0, 1); p.s = s; const o = this._pt(e, s, sd, p.lane, this.o); p.x = o.x; p.z = o.z; p.y = this.city.ground(p.x, p.z, p.y); p.h = Math.atan2(o.dx * p.dir, o.dz * p.dir); p.state = 'walk'; }
  _hidden(x, z, C, look, far) { if (G.multi && !G.multi.may(x, z, 120, 70)) return false; const d = Math.hypot(x - C.x, z - C.z); if (look === null || d > far) return true; if ((x - C.x) * Math.sin(look) + (z - C.z) * Math.cos(look) < d * .5) return d > 16; return !this.city.clear(C.x, this.city.terrain(C.x, C.z, C.y) + 2, C.z, x, this.city.terrain(x, z) + 1.2, z); }
  _spawn(C, r0, r1, look) {
    const L = this.net.around(C.x, C.z, r0, r1); if (!L.length) return null; const live = this.crowd || (this.crowd = []); for (let k = 0; k < 14; k++) {
      const [e, s] = pick(L), E = this.net.edges[e], sd = chance(.5) ? 1 : -1; if (!this._ok(E, sd) || E.len < 14 || Math.random() > .12 + E.d * .75) continue; const at = clamp(s + rand(-6, 6), Math.min(E.ta + 2, E.len / 2), Math.max(E.len / 2, E.len - E.tb - 2)), o = this._pt(e, at, sd, .5, this.o2); if (!this._hidden(o.x, o.z, C, look, 88)) continue; const px = o.x, pz = o.z; const av = this._pick(px, pz); if (!av) return null; const p = this.add(av.name, { x: px, z: pz, kind: 'crowd' }); this._place(p, e, at, sd); const r = Math.random(), S = this.life && r < .30 && this.life.sight(px, pz); if (S && this.hourK > .4 && this.life.photo(p, E, at, sd, S)) return p;
      if (r < .13) this._stand(p, E, at, sd); else if (r < .20) { const b = this._pick(px, pz, av); const q = b && this.add(b.name, { x: px, z: pz, kind: 'crowd' }); if (q) { this._place(q, e, at, sd); this._stand(p, E, at, sd); const a = p.h + rand(-1.2, 1.2); q.x = p.x + Math.sin(a) * 1.15; q.z = p.z + Math.cos(a) * 1.15; q.state = 'stand'; p.fh = a; q.fh = a + Math.PI; p.pal = q; q.pal = p; p.idle = q.idle = null; p.t = q.t = rand(25, 80); q.lane = p.lane; if (this.life && chance(.42)) this.life.third(p, q); } } else if (r < .29) p.gesture(chance(.45) ? 'cell_phone_talk_01' : 'cell_phone_textmessage', rand(20, 90), 3); return p; }
    return null;
  }
  _pick(x, z, not) { const L = []; for (const a of this.av.values()) if (a.live && !RESERVED.has(a.name) && a !== not && !a.retire && a.users < 12) { const biz = a.name.startsWith('Business'), uptown = z < -900 || z > 2350; L.push(a); if (biz && uptown && this.workday) L.push(a, a); if (!biz && !uptown) L.push(a, a); } return L.length ? pick(L) : null; }
  _stand(p, E, s, sd) { p.state = 'stand'; p.lane = .97; const o = this._pt(p.e, s, sd, .97, this.o); p.x = o.x; p.z = o.z; p.fh = p.h = Math.atan2(o.dz * sd, -o.dx * sd) + rand(-.7, .7); p.t = rand(18, 90); p.y = this.city.ground(p.x, p.z, p.y); const r = Math.random(); if (r < .34) p.gesture('cell_phone_textmessage', 999, 3); else if (r < .5) p.gesture('cell_phone_talk_01', 999, 3); else if (r < .62) p.idle = 'drink_idle'; }
  fill(C) { const want = this._want(C); for (let i = 0; i < want * 2 && this._count() < want; i++) this._spawn(C, 6, 105, null); this._vendors(C); this.life?.fill(C); }
  _count() { let n = 0; for (const p of this.list) if (p.kind === 'crowd' && !p.plaza) n++; return n; }
  _want(C) { const r = this.net.nearest(C.x, C.z); let d = .25; if (r) { const E = this.net.edges[r.e]; d = clamp(.25 + E.d * .8, .15, 1.35) * smooth(140, 30, r.d); } this.local = this.local === undefined ? d : lerp(this.local, d, .2); return Math.round(clamp(62 * (1 + .5 * hotAt(C.x, C.z)) * this.view.q.crowd * this.density * this.hourK * this.local, 3, 105)); }
  _vendors(C) { for (const c of this.carts.values()) { const d = dist2(c.x, c.z, C.x, C.z); if (!c.p && d < 95 * 95 && this.hourK > .3 && !G.multi?.senior(c.x, c.z, 125)) { const n = c.v % 2 ? 'Chef_Female_01' : 'Wood_Male_01', a = this.av.get(n); if (!a) { this.avatar(n); continue; } if (!a.live) continue; const s = Math.sin(c.h), k = Math.cos(c.h); const p = this.add(n, { x: c.x - s * 1.15, z: c.z - k * 1.15, h: c.h, kind: 'vendor', tone: 0, scale: 1 }); p.cart = c; c.p = p; p.fh = c.h; } else if (c.p && !c.p.ghost && d > 130 * 130 && !G.multi?.hand(c.p)) this.remove(c.p); } }
  _roll(C) { if (G.multi && !G.multi.leads) return; // swap faces in and out so nobody sees the same crowd for long
    const loaded = [...this.av.values()].filter((a) => a.live && !RESERVED.has(a.name) && !a.keep), max = this.view.q.crowd > .9 ? 22 : 15; for (const a of loaded) if (a.retire && !a.users) { a.drop(); this.av.delete(a.name); } const act = loaded.filter((a) => !a.retire); if (act.length > max - 1) { act.sort((a, b) => a.born - b.born || 0); act[0].retire = true; } else { const n = this.pool.find((q) => !this.av.has(q)); if (n) { this.pool.splice(this.pool.indexOf(n), 1); this.pool.push(n); this.avatar(n).then((a) => { a.born = this.time; }); } }
  }

  // ------------------------------------------------------------ noticing things
  /** Something frightening: people near it run, further away they stare or film. */
  scare(x, z, r, level = 1, src = null) { if (this.city.room) { G.inside.scare(x, z, r, level); return; } G.multi?.scared(x, z, r, level); for (const p of this.list) if (p.kind === 'crowd' && !p.ghost && !p.down && p.state !== 'talk') { const d = Math.hypot(p.x - x, p.z - z); if (d > r) continue; if (d < r * (level > 1 ? .85 : .5) && !(level < 2 && p.seed > .93)) this.flee(p, x, z, rand(7, 15)); else if (p.state === 'walk' || p.state === 'stand') { p.look = src || { x, z }; p.lookT = rand(3, 7); if (d < 45 && chance(.35)) { p.state = 'gawp'; p.t = rand(5, 12); p.turnTo(x, z); p.gesture('take_picture', 8, 3); } } } }
  flee(p, x, z, t) { if (this.city.room) { G.inside.scare(x, z, 60, 1); return; } if (p.ghost) { G.multi.fled(p, x, z, t); return; } if (p.state === 'flee') { p.t = Math.max(p.t, t); return; } this._break(p); p.state = 'flee'; p.t = t; p.idle = null; p.gesture(null); const r = this.net.nearest(p.x, p.z, (E) => this._ok(E, 1) || this._ok(E, -1)); if (r) { const E = this.net.edges[r.e], o = this.net.on(E, r.s, this.o); p.e = r.e; p.sd = this._ok(E, r.side) ? r.side : -r.side; p.dir = o.dx * (p.x - x) + o.dz * (p.z - z) > 0 ? 1 : -1; p.s = r.s; p.lane = rand(.1, .9); p.q = []; } if (chance(.4)) bus.emit('scream', p); }
  _break(p) { this.life?.quit(p); if (p.pal) { p.pal.pal = null; if (p.pal.state === 'stand') p.pal.t = Math.min(p.pal.t, 2); p.pal = null; } if (p.road) { p.road = false; const i = this.cross.indexOf(p); if (i >= 0) this.cross.splice(i, 1); } p.q = []; }
  /** Who could describe what just happened at this spot? */
  witnesses(x, z, r = 38) { return this.list.filter((p) => (p.kind === 'crowd' || p.kind === 'vendor' || p.kind === 'cop') && !p.seat && !p.down && !p.dead && dist2(p.x, p.z, x, z) < r * r && this.city.clear(p.x, p.y + 1.6, p.z, x, this.city.terrain(x, z) + 1.3, z)); }

  // ------------------------------------------------------------ getting hurt
  hurt(p, dmg, by = null, dx = 0, dz = 0, force = 0, soft = false) { if (this.safe && (p === this.safe || p.kind === 'player')) return; if (p.god || p.dead && p.down) return; if (p.ghost) { G.multi.hurt(p, dmg, by, dx, dz, force, soft); return; } if (p.kind === 'player' && this.fleet?.player?.vest > 0) { const P = this.fleet.player, a = Math.min(P.vest, dmg * .75); P.vest -= a; dmg -= a; } p.hp -= dmg; p.hitT = .25; p.lastBy = by; if (soft && p.hp <= 0 && p.kind !== 'player') { p.hp = 1; p.ko = rand(22, 36); } bus.emit('hurt', p, dmg, by); if (p.ko && soft) { this.knock(p, dx, dz, Math.max(force, 1.6), .6); if (p.kind !== 'cop') { p.out = true; p.foe = p.keepFoe = false; p.brain = null; } bus.emit('ko', p, by); } else if (p.hp <= 0) { this.knock(p, dx, dz, Math.max(force, 1.6), .6); bus.emit('died', p, by); } else if (force > 2.4) this.knock(p, dx, dz, force, .8); else { p.flinch = .3; const l = Math.hypot(dx, dz) || 1; p.vx += dx / l * force; p.vz += dz / l * force; shove(p, dx, dz, 2.6 + force * 1.6); } }
  /** Off your feet. Near the camera the body falls by itself, joint by joint; far away it simply topples. p.by: the car that did it, if any. */
  knock(p, dx, dz, v, up) { if (G.multi && !p.ghost) G.multi.knocked(p, dx, dz, v, up); if (p.seat) rise(p); this._break(p); const car = p.by; p.by = null; if (p.av.live && !p.hide && (p.kind === 'player' || p.d < 60)) {
      const lift = up * Math.min(v, 7) * .55, y0 = car ? .55 : 1.25; if (p.doll) p.doll.push(dx, dz, v, lift, y0); else { if (p.state !== 'rise') p.prevState = p.state; p.pitch = p.limp = p.dip = 0; p.froz = null; p.gesture(null); p.over = null; p.reachR = p.reachL = p.holdR = p.holdL = null; p.grip = 0; p.hipY = p.lunge = p.twist = p.bend = 0; p.doll = p.rig.drop(p); p.doll.push(dx, dz, v, lift, y0, p.vx, p.vz); }
      p.doll.car = car; p.state = 'air'; p.t = 0; p.vx = p.vz = p.vy = p.mx = p.mz = 0; return; }
    const l = Math.hypot(dx, dz) || 1; p.vx = dx / l * v; p.vz = dz / l * v; p.vy = up * Math.min(v, 7) * .55; const face = Math.sin(p.h) * dx + Math.cos(p.h) * dz; p.fall = face > 0 ? 1 : -1; p.h = Math.atan2(dx, dz) + (p.fall > 0 ? 0 : Math.PI); p.prevState = p.state === 'air' || p.state === 'down' ? p.prevState : p.state; p.state = 'air'; p.t = 0; p.gesture(null); p.spin = clamp(v * .7, 2.6, 8) * p.fall; p.mx = p.mz = 0; p.reachR = p.reachL = p.holdR = p.holdL = null; p.grip = 0; p.hipY = p.lunge = p.twist = p.bend = 0; }
  _fallen(p, dt) {
    if (p.doll) { // a real fall: follow the body
      const D = p.doll; if (!D.asleep && this.fleet && (D.nt = (D.nt || 0) - dt) <= 0) { D.nt = .12; const L = D.near = []; for (const c of this.fleet.cars) if (dist2(c.x, c.z, p.x, p.z) < 30) L.push(c); this.fleet.nearParked(p.x, p.z, 5.4, (c) => L.push(c)); } D.step(dt); const [x, , z] = D.world(0); p.x = x; p.z = z; p.y = D.sea ? 0 : D.roof ? this.city.deck(x, z, D.y + .8) : Math.max(this.city.ground(x, z, p.y), D.y + D.s * D.P[1] - 1.3); p.speed = 0; if (!D.hit && D.P[1] < D.g[0] + .24) { D.hit = true; if (D.v > 1.2) bus.emit('thud', p); }
      if (p.state === 'air') { p.t += dt; if (D.asleep) { p.state = 'down'; p.t = p.dead ? 45 : p.ko || rand(1.2, 2.8); } } else if ((p.t -= dt) <= 0 && !p.dead) this._getUp(p); return; }
    const g = this.city.ground(p.x, p.z, p.y); if (p.state === 'air') { p.t += dt; p.vy -= 13 * dt; p.y += p.vy * dt; p.pitch += p.spin * dt; p.limp = Math.min(1, p.limp + dt * 5); if (Math.abs(p.pitch) > Math.PI / 2) { p.pitch = Math.sign(p.pitch) * Math.PI / 2; } if (p.y <= g) { p.y = g; if (p.vy < -3) { p.vy *= -.22; bus.emit('thud', p); } else p.vy = 0; const f = Math.exp(-dt * 3.4); p.vx *= f; p.vz *= f; if (Math.abs(p.pitch) >= Math.PI / 2 - .01 && Math.hypot(p.vx, p.vz) < .5 && p.t > .5) { p.state = 'down'; p.t = p.dead ? 45 : p.ko || rand(1.8, 4); p.vx = p.vz = 0; } } }
    else { p.y = damp(p.y, g, 10, dt); p.t -= dt; if (p.t <= 0 && !p.dead) { p.state = 'rise'; p.t = 1.25; } }
    p.x += p.vx * dt; p.z += p.vz * dt; const q = { x: p.x, z: p.z }; this.city.push(q, .35, p.y + .5); p.x = q.x; p.z = q.z; p.speed = 0;
  }

  _getUp(p) { const D = p.doll, F = D.facing(); p.h = p.fh = F.h; p.ph = undefined; p.froz = p.rig.freeze(D, p.x, p.y, p.z, p.h); p.doll = null; p.state = 'rise'; p.t = 1.7; p.pose = 'up'; p.a = p.rig.clips.crouch_idle; p.at = rand(4); p.b = null; p.fade = 1; }
  _rose(p, C) { if (p.ko) { p.ko = 0; p.hp = Math.max(p.hp, 40); } p.state = p.kind === 'crowd' ? 'walk' : (p.prevState || 'idle'); if (p.kind === 'crowd') this.flee(p, C.x, C.z, rand(4, 8)); bus.emit('rose', p); }

  // ------------------------------------------------------------ frame
  update(dt, C, look, now) {
    this.time = now; this.strays = []; const PL = this.player, L = this.list; for (const p of L) { p.d = Math.hypot(p.x - C.x, p.z - C.z); }
    for (const p of [...L]) {
      if (p.ghost) { G.multi.person(p, dt); p.d = Math.hypot(p.x - C.x, p.z - C.z); continue; }
      if (p.seat) { ride(p, dt); if (p.seat) p.d = Math.hypot(p.x - C.x, p.z - C.z); continue; } if (p.shut) push(p, dt);
      if (p.state === 'air' || p.state === 'down') { this._fallen(p, dt); if (p.kind !== 'player' && p.dead && (p.t < 0 && !this._seen(p, C, look) || p.t < -60 || p.d > 170)) this.remove(p); continue; }
      if (p.state === 'rise' && p.froz) { // from lying, through a crouch, to standing
        p.t -= dt; const u = 1 - p.t / 1.7; p.froz.w = 1 - smooth(0, .60, u); if (u > .56) p.pose = null; p.y = this.city.ground(p.x, p.z, p.y); p.vx = p.vz = 0; p.stop(); p.speed = 0; if (p.t > 0) continue; p.froz = null; p.pose = null; this._rose(p, C); continue; }
      if (p.state === 'rise') { p.t -= dt; p.pitch = damp(p.pitch, 0, 5, dt); p.limp = damp(p.limp, 0, 4, dt); p.dip = .45 * smooth(0, .8, p.t); p.stop(); p.speed = 0; if (p.t <= 0) { p.pitch = p.limp = p.dip = 0; this._rose(p, C); } continue; }
      if (p.kind === 'player') continue; if (p.kind === 'crowd') { if (p.d > 150 + (p.state === 'talk' ? 200 : 0)) { if (G.multi?.hand(p)) continue; this._break(p); this.remove(p); continue; } this._crowd(p, dt, C, PL); } else if (p.brain) p.brain(p, dt); else if (p.kind === 'vendor') { p.look = p.d < 7 ? PL : null; if (p.d < 5 && PL) p.turnTo(PL.x, PL.z); else p.fh = p.cart?.h; }
      this._move(p, dt);
    }
    // give each other room
    const n = L.length; for (let i = 0; i < n; i++) { const a = L[i]; if (a.down || a.d > 90 || a.car || a.seat || a.hide && a.kind !== 'player') continue; for (let j = i + 1; j < n; j++) { const b = L[j]; if (b.car || b.seat || b.hide && b.kind !== 'player') continue; const dx = b.x - a.x, dz = b.z - a.z; if (dx > 1.6 || dx < -1.6 || dz > 1.6 || dz < -1.6 || b.down) continue; const d2 = dx * dx + dz * dz, R = .62; if (d2 < R * R) { const d = Math.sqrt(d2) || .01, m = (R - d) / d * .5, pa = a.kind === 'player', pb = b.kind === 'player', ga = a.ghost, gb = b.ghost, wa = ga ? 0 : gb ? 1 : pa ? .25 : pb ? .9 : .5; if (ga && gb) continue; a.x -= dx * m * 2 * wa; a.z -= dz * m * 2 * wa; b.x += dx * m * 2 * (1 - wa); b.z += dz * m * 2 * (1 - wa); if ((pa || pb) && !ga && !gb && (pa ? a : b).speed > 1.2) this._bump(pa ? b : a, pa ? a : b); } else if (a.speed > .5 && b.speed > .5 && a.vx * b.vx + a.vz * b.vz < 0) { a.sway = clamp((a.sway || 0) + dt * 1.6 * (a.sd * a.dir > 0 ? 1 : -1), -.6, .6); b.sway = clamp((b.sway || 0) + dt * 1.6 * (b.sd * b.dir > 0 ? 1 : -1), -.6, .6); } } }
    this._cars(dt); if (this.city.room || G.inside?.away) return;
    if ((this.tick = (this.tick || 0) - dt) <= 0) { this.tick = .28; const want = this._want(C), k = this._count(); for (let i = 0; i < 3 && k + i < want; i++) this._spawn(C, 34, 112, look); if (k > want * 1.15 + 4) this.thin(C, look, false); this._vendors(C); } if ((this.rollT = (this.rollT ?? 20) - dt) <= 0) { this.rollT = 11; this._roll(C); }
  }
  /** One person too many: somebody behind you, or far away, has gone home. */
  thin(C, look, plaza) { const p = this.list.find((p) => p.kind === 'crowd' && !p.ghost && !!p.plaza === plaza && !p.seat && !p.shut && p.state !== 'talk' && !p.down && !p.dead && (p.d > 104 || p.d > 16 && (p.x - C.x) * Math.sin(look || 0) + (p.z - C.z) * Math.cos(look || 0) < -p.d * .25)); if (p) { this._break(p); this.remove(p); } }
  _seen(p, C, look) { return p.d < 60 && (p.x - C.x) * Math.sin(look || 0) + (p.z - C.z) * Math.cos(look || 0) > 0; }
  _bump(p, by) { if (p.kind !== 'crowd' || (p.bumped || 0) > this.time) return; p.bumped = this.time + 6; p.flinch = .25; shove(p, p.x - by.x, p.z - by.z, 2.6); shove(by, by.x - p.x, by.z - p.z, 1.3); p.look = by; p.lookT = 2.5; bus.emit('bump', p, by); }
  _crowd(p, dt, C, PL) {
    if (p.lookT > 0) { p.lookT -= dt; if (p.lookT <= 0) p.look = null; } else if (!p.look && PL && p.d < 6 && !PL.car && chance(dt * .35)) { p.look = PL; p.lookT = rand(.8, 2); } p.sway = damp(p.sway || 0, 0, .8, dt); p.t -= dt;
    switch (p.state) {
      case 'walk': if ((p.stuckT = (p.stuckT || 0) + dt) > 1.8) { const far = Math.hypot(p.x - (p.sx ?? 1e9), p.z - (p.sz ?? 1e9)); p.stuckT = 0; p.sx = p.x; p.sz = p.z; if (far < .5 && !(p.q && p.q[0] && p.q[0].c && !p.road)) { p.dir = -p.dir; p.q = []; p.lane = rand(0, 1); } } this._stroll(p, dt, p.pace * (p.over && p.over.name.startsWith('cell_phone_text') ? .78 : 1) * (this.wet > .4 ? 1.25 : 1)); break;
      case 'stand': p.stop(); if (p.pal) { const q = p.pal, turn = Math.floor(this.time / 4.2 + p.seed * 0) % 2 === (p.seed > q.seed ? 0 : 1); p.look = q; if (turn && !p.over) { p.gesture(pick(['gestic_talk_neutral_01', 'gestic_talk_neutral_02', 'gestic_talk_relaxed_01', 'gestic_talk_excited_01']), 3.9, 2); if (p.d < 13 && chance(.3)) bus.emit('chatter', p, q); } else if (!turn && !p.over && chance(.02)) p.gesture(pick(['gestic_listen_accept_01', 'gestic_laugh_low', 'gestic_listen_neutral_01']), 2.6, 3); } if (p.t < 0) { if (p.pal) this._break(p); p.idle = null; p.look = null; p.gesture(null); p.state = 'walk'; p.lane = rand(0, .8); p.q = []; } break;
      case 'gawp': p.stop(); if (p.t < 0) { p.state = 'walk'; p.look = null; p.gesture(null); } break;
      case 'flee': this._stroll(p, dt, 3.6 + p.seed * 1.8); if (p.t < 0) { p.state = 'walk'; p.look = null; } break;
      case 'group': case 'photo': case 'wait': case 'roam': case 'leave': this.life ? this.life.act(p, dt) : p.stop(); break;
      case 'hail': break; // the taxi shift moves them
      case 'dodge': if (p.t < 0) { p.state = p.after || 'walk'; p.q = p.q || []; } break;
      case 'cower': p.stop(); p.dip = damp(p.dip || 0, .0, 5, dt); if (p.t < 0) { p.state = 'walk'; p.pose = null; } break;
      default: p.stop(); if (p.state === 'done') { p.state = 'walk'; p.idle = null; p.look = null; p.gesture(null); p.q = p.q || []; }
    }
    if (p.road === undefined || !p.road) { if (p.d < 60 && this.city.surface(p.x, p.z, p.y) === 1) this.strays.push(p); }
  }
  _move(p, dt) {
    const ox = p.x, oz = p.z, ac = p.kind === 'crowd' ? 5 : 9; p.vx = damp(p.vx, p.mx, ac, dt); p.vz = damp(p.vz, p.mz, ac, dt); p.x += p.vx * dt; p.z += p.vz * dt; const v = Math.hypot(p.vx, p.vz); p.speed = v < .04 ? 0 : v;
    if (p.d < 70) { const free = p.kind !== 'crowd' || p.state !== 'walk'; if (free || ((p.tk = (p.tk || 0) + 1) & 3) === 0) { const q = this.q || (this.q = {}); q.x = p.x; q.z = p.z; this.street.push(q, .26); if ((free || p.d < 40) && !(p.bench && this.city.room)) this.city.push(q, .28, p.y + .8); p.x = q.x; p.z = q.z; if (free && p.kind !== 'player') this._real(p, ox, oz, dt); } }
    const to = p.strafe !== undefined ? p.strafe : v > .3 ? Math.atan2(p.vx, p.vz) : p.fh; if (to !== undefined) { const d = wrap(to - p.h); p.h += clamp(d * (1 - Math.exp(-dt * (v > .3 ? p.kind === 'player' ? 9 : 6.5 : 5))), -7 * dt, 7 * dt); } p.y = damp(p.y, this.city.ground(p.x, p.z, p.y), 16, dt); p.back = p.strafe !== undefined && v > .3 && Math.cos(Math.atan2(p.vx, p.vz) - p.h) < -.2; if (p.flinch > 0) p.flinch -= dt; if (p.hitT > 0) p.hitT -= dt;
  }
  /** Legs keep time with the ground actually covered, so nobody jogs on the spot against a wall. */
  _real(p, ox, oz, dt) { const r = Math.hypot(p.x - ox, p.z - oz) / dt; p.rv = damp(p.rv ?? r, r, 9, dt); const v = p.speed; if (p.rv + .12 < v) { p.speed = p.rv < .12 ? 0 : p.rv; const k = Math.max(.35, p.speed / v); p.vx *= k; p.vz *= k; } }
  /** A car that is standing still is walked around, not through. */
  _round(p, c, dt) {
    const s = Math.sin(c.h), k = Math.cos(c.h), dx = p.x - c.x, dz = p.z - c.z, a = dx * s + dz * k - (c.off || 0), l = dx * k - dz * s, A = c.hl + .24 - Math.abs(a), B = c.hw + .24 - Math.abs(l); if (A <= 0 || B <= 0) return;
    const mx = p.mx || 0, mz = p.mz || 0, v = Math.max(p.speed || 0, Math.hypot(mx, mz)), flank = B < A, q = flank ? a : l, old = p.rc === c && this.time - p.rt < .8; if (!old || p.rf !== flank) { const w = flank ? mx * s + mz * k : mx * k - mz * s; p.rc = c; p.rf = flank; p.rd = Math.abs(w) > .35 * v ? Math.sign(w) : (q >= 0 ? 1 : -1) * (old ? -1 : 1); } p.rt = this.time;
    const out = (flank ? l : a) < 0 ? -1 : 1, tx = (flank ? s : k) * p.rd, tz = (flank ? k : -s) * p.rd, nx = (flank ? k : s) * out, nz = (flank ? -s : k) * out, d = flank ? B : A; p.x += nx * d + (tx * v - p.vx) * dt; p.z += nz * d + (tz * v - p.vz) * dt; p.vx = tx * v; p.vz = tz * v;
  }
  _cars(dt) { // jump clear of anything bearing down on you, or get hit by it
    if (!this.fleet) return; for (const p of this.list) if (!p.ghost && p.d < 45 && (p.kind !== 'crowd' ? p.kind !== 'player' : p.state !== 'walk' && p.state !== 'stand') && p.speed > .2 && !p.down && !p.seat && !p.hide) this.fleet.nearParked(p.x, p.z, 3.4, (o) => Math.abs(o.y - p.y) < 2.6 && this._round(p, o, dt));
    for (const c of this.fleet.cars) { if (c.wing?.high > 2.2) continue; const v = Math.hypot(c.vx, c.vz); if (v < 1.6 && c.d < 45) { const R = c.hl + .6; for (const p of this.list) { const dx = p.x - c.x, dz = p.z - c.z; if (dx > R || dx < -R || dz > R || dz < -R || Math.abs(p.y - c.y) > 2.6 || p.kind === 'player' || p.ghost || p.down || p.seat || p.hide || p.bd?.c === c || p.state === 'rise') continue; this._round(p, c, dt); } } if (v < 1.6 || c.d > 80) continue; const ph = c.mode === 'phys', far = c.ghost, spare = far && c.pilot && !G.multi.pvp, fx = c.vx / v, fz = c.vz / v, R = c.hl + v * 1.05 + 1;
      for (const p of this.list) { if (p.mate || p.ghost && !ph || spare && p.kind === 'player' || p.down || p.state === 'rise' || p.car || p.seat || p.hide && p.kind !== 'player' || p.y > c.y + (c.V.H || 1.5) + .3 || p.y < c.y - 2.4) continue; const dx = p.x - c.x, dz = p.z - c.z; if (dx > R || dx < -R || dz > R || dz < -R) continue; const s = Math.sin(c.h), k = Math.cos(c.h), a = dx * s + dz * k - c.off, l = dx * k - dz * s;
        if (Math.abs(a) < c.hl + .22 && Math.abs(l) < c.hw + .22) { const side = Math.abs(l) > c.hw - .15 && Math.abs(a) < c.hl * .85, n = side ? 0 : v; if (n > 2.4 && (ph || p.kind === 'player')) { const mine = c === this.player?.car; p.by = c; this.hurt(p, n * n * .42 + n * 1.5, mine ? this.player : c.pilot && G.multi.mates.get(c.pilot)?.p || c, c.vx + l * .4, c.vz, Math.min(n * 1.05, 14)); if (!p.down) { p.by = c; this.knock(p, c.vx, c.vz, n, .9); } p.by = null; if (!p.doll) p.vy = Math.min(5, n * .32); c.vx *= .94; c.vz *= .94; bus.emit('ranover', p, c, n, mine); } else if (!p.ghost) { const g = l > 0 ? 1 : -1, m = c.hw + .26 - Math.abs(l); p.x += k * g * m; p.z -= s * g * m; } continue; }
        if (p.kind === 'player' || p.ghost || !ph && !(far && c.loose_)) continue; const ah = dx * fx + dz * fz, la = dx * fz - dz * fx; if (ah > 0 && ah < c.hl + v * .95 && Math.abs(la) < c.hw + .75 && v > 3 && p.state !== 'dodge') { p.after = p.state === 'talk' ? 'walk' : p.state; if (p.kind !== 'crowd' && !p.brain) continue; const g = la >= 0 ? 1 : -1; if (p.kind === 'crowd') { this._break(p); p.state = 'dodge'; p.t = .75; p.gesture(null); } p.mx = fz * g * 5.2; p.mz = -fx * g * 5.2; p.vx = p.mx * .7; p.vz = p.mz * .7; bus.emit('dodge', p, c); } } }
  }

  // ------------------------------------------------------------ drawing
  /** Pose and queue everyone who can be seen. */
  draw(cam, dt, fr) {
    const B = this.bones, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, zoom = Math.tan(cam.fov * Math.PI / 360) / Math.tan(.5236 * 1.05), f = this._f || (this._f = new THREE.Vector3()); cam.getWorldDirection(f); let row = 0; this.fr = (this.fr || 0) + 1; for (const a of this.av.values()) { if (!a.live) continue; for (const m of a.pools) m.n = 0; if (a.f) { a.f.m.n = 0; } }
    const S = this.list.filter((p) => !p.hide); this.lk = damp(this.lk ?? 1, clamp(Math.sqrt(S.length / 80), 1, 1.4), 1, dt); for (const p of S) { if (p.seat) seated(p, 0); p.cd = Math.hypot(p.x - cx, p.y - cy, p.z - cz) * zoom; } if (S.length > B.rows) S.sort((a, b) => a.cd - b.cd);
    for (const p of S) {
      p.animate(dt); p.vis = false; if (p.cd > (p.seat ? 60 : 175) || !p.av.live) continue; if (p.seat) seated(p, dt); const dx = p.x - cx, dz = p.z - cz; if (dx * f.x + dz * f.z < -6 && p.cd > 9 && !(this.view.glass && p.cd < 55)) continue; const cd = p.cd * (p.kind === 'player' || p.kind === 'cast' || p.mate ? 1 : this.lk), i = cd < LOD[0] ? 0 : cd < LOD[1] ? 1 : cd < LOD[2] ? 2 : 3; let m = p.av.pools[i]; if (p.speaking || p.close) { const F = p.av.face(); if (F.who === undefined || F.who === p || !F.who.speaking && !F.who.close) { F.who = p; m = F.m; this._face(p, F, dt); } } if (m.n >= m.cap || row >= B.rows) continue;
      const skip = i === 3 ? 4 : i === 2 ? 2 : 1; if (p.row !== row || p.stale === undefined || (this.fr + (p.seed * 8 | 0)) % skip === 0) { p.leapT = p.leap ? (p.leapT || 0) + dt : 0; p.plantT = i <= 1 && p.cd < 26 && !p.doll && !p.seat && !p.pitch && p.leapT < .35 && p.state !== 'rise' ? Math.max(dt, .001) : 0; p.rig.pose(p, B.a, row); p.row = row; p.stale = 0; } p.vis = true;
      // stand upright, or lie along the fall
      const D = p.doll, X = D ? D.x : p.x, Y = D ? D.y : p.y, Z = D ? D.z : p.z, yaw = D ? D.h : p.h, o = m.n * 16, M = m.instanceMatrix.array, s = p.scale, c = Math.cos(yaw), sn = Math.sin(yaw), cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), hip = p.rig.hip * s, py = p.pitch && !p.leap ? lerp(hip, .15, Math.abs(sp)) : hip; M[o] = c * s; M[o + 1] = 0; M[o + 2] = -sn * s; M[o + 3] = 0; M[o + 4] = sn * sp * s; M[o + 5] = cp * s; M[o + 6] = c * sp * s; M[o + 7] = 0; M[o + 8] = sn * cp * s; M[o + 9] = -sp * s; M[o + 10] = c * cp * s; M[o + 11] = 0; M[o + 12] = X - sn * sp * hip; M[o + 13] = Y + py - cp * hip; M[o + 14] = Z - c * sp * hip; M[o + 15] = 1;
      const w = m.who.array, q = m.n * 4; w[q] = row; w[q + 1] = p.seed; w[q + 2] = p.tone; w[q + 3] = p.hitT > 0 ? 1 : 0; this.view.track(p, M.subarray(o, o + 16), 64 + row); if (p.pack) (p.mat || (p.mat = new Float32Array(16))).set(M.subarray(o, o + 16)); m.n++; row++;
    }
    for (const a of this.av.values()) if (a.live) for (const m of a.f ? [...a.pools, a.f.m] : a.pools) { m.count = m.n; m.visible = m.n > 0; if (m.n) for (const [b, k] of [[m.instanceMatrix, 16], [m.who, 4]]) { b.clearUpdateRanges(); b.addUpdateRange(0, m.n * k); b.needsUpdate = true; } } if (row) B.t.needsUpdate = true; this.drawn = row;
  }
  /** Lips, eyelids and brows for the person speaking. */
  _face(p, F, dt) {
    const av = p.av, w = p.mouth || (p.mouth = {}), W = F.w; p.blinkT = (p.blinkT ?? rand(1, 4)) - dt; if (p.blinkT < -.13) p.blinkT = rand(1.6, 5); const T = { ...(p.express || {}) }; for (const k in w) T[k] = Math.max(T[k] || 0, w[k]); if (p.blinkT < 0) T.blink = 1; let ch = false; for (const [k] of av.meta.morphs) { const t = T[k] || 0, a = W[k] || 0, v = Math.abs(t - a) < .004 ? t : damp(a, t, k === 'blink' ? 45 : 19, dt); if (v !== a) { W[k] = v; ch = true; } } if (!ch) return;
    const P = F.p.array, B = av.pos, mi = av.mi, md = av.md; for (let i = 0; i < mi.length; i++) { const v = mi[i] * 4; P[v] = B[v]; P[v + 1] = B[v + 1]; P[v + 2] = B[v + 2]; } const D = this.fa && this.fa.length >= P.length ? this.fa : (this.fa = new Float32Array(P.length)); for (let i = 0; i < mi.length; i++) { const v = mi[i] * 4; D[v] = D[v + 1] = D[v + 2] = 0; } for (const [k, a, n] of av.meta.morphs) { const g = (W[k] || 0) * .1; if (g > .0004) for (let i = a; i < a + n; i++) { const v = mi[i] * 4; D[v] += md[i * 3] * g; D[v + 1] += md[i * 3 + 1] * g; D[v + 2] += md[i * 3 + 2] * g; } } for (let i = 0; i < mi.length; i++) { const v = mi[i] * 4; P[v] = B[v] + D[v]; P[v + 1] = B[v + 1] + D[v + 1]; P[v + 2] = B[v + 2] + D[v + 2]; } F.p.needsUpdate = true;
  }
  /** World position of a hand or head after posing. */
  joint(p, k, o = {}) { const J = p.joints; if (!J) { o.x = p.x; o.y = p.y + 1.3; o.z = p.z; return o; } const x = J[k * 3] * p.scale, y = J[k * 3 + 1] * p.scale, z = J[k * 3 + 2] * p.scale, D = p.doll || p, c = Math.cos(D.h), s = Math.sin(D.h); o.x = D.x + c * x + s * z; o.y = D.y + y; o.z = D.z - s * x + c * z; return o; }
}
