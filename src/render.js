// Renderer: sun and shadows, the captured street, and the chain that turns many small frames into one sharp picture.
import * as THREE from 'three';
import { U } from './light.js';
import { Sky } from './sky.js';
import { Atmos, lum, slot } from './atmos.js';
import { passes } from './post.js';
import { clamp, lerp, smooth, damp, bus } from './core.js';

// Colours by sun height in degrees: [height, sunRGB, zenithRGB, horizonRGB, ambientRGB, bounceRGB, exposure]
const KEYS = [
  [-18, [.030, .038, .060], [.0035, .0055, .013], [.030, .024, .026], [.030, .034, .050], [.018, .015, .013], 1.75],
  [-7, [.030, .036, .055], [.022, .040, .105], [.150, .100, .120], [.090, .105, .170], [.040, .036, .040], 1.45],
  [-1, [.55, .22, .08], [.090, .150, .330], [.850, .400, .200], [.300, .290, .360], [.130, .105, .090], 1.05],
  [6, [2.30, 1.38, .72], [.170, .310, .640], [.980, .700, .450], [.560, .590, .690], [.260, .215, .170], .82],
  [18, [4.10, 3.30, 2.45], [.200, .400, .860], [.800, .860, .900], [.860, .970, 1.16], [.400, .360, .310], .70],
  [45, [5.00, 4.55, 3.95], [.170, .390, .920], [.660, .820, 1.00], [.960, 1.10, 1.32], [.500, .470, .420], .64],
];
const tint = new THREE.Color();
/** How bright the sky is, overhead and at the horizon, for a height of the sun. */
const skyBright = (el) => { let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1][0]) i++; const a = KEYS[i], b = KEYS[i + 1], t = clamp((el - a[0]) / (b[0] - a[0]), 0, 1); return [2, 3].map((k) => Math.exp(lerp(Math.log(lum(...a[k])), Math.log(lum(...b[k])), t))); };
const mix3 = (a, b, t, o) => o.setRGB(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));

/** The camera's light meter: [brightness to aim for, how strongly, least, most] by day and by night. */
export const METER = { day: [.20, .55, .72, 1.9], night: [.045, .35, .75, 1.35] };

const FLOOR = .66;   // least share of the usual resolution the automatic mode goes down to
/** out: picture size; acc: size it is gathered at over time; ratio: how much of it each frame really draws; the rest comes from earlier frames. */
export const QUALITY = {
  low: { out: 1, acc: 1, ratio: .67, ao: 0, air: 0, mirror: 0, shadow: 1024, far: 1024, view: 1100, crowd: .5, cars: .6, props: .6 },
  medium: { out: 1.5, acc: 1, ratio: .62, ao: 1, air: 1, mirror: 0, shadow: 1536, far: 1536, view: 1700, crowd: .8, cars: .85, props: .85 },
  high: { out: 2, acc: .8, ratio: .58, ao: 1, air: 1, mirror: 1, shadow: 2048, far: 2048, view: 2600, crowd: 1, cars: 1, props: 1 },
  ultra: { out: 2, acc: 1, ratio: .78, ao: 1, air: 1, mirror: 1, shadow: 3072, far: 3072, view: 3600, crowd: 1.3, cars: 1.15, props: 1.25 },
};
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const HF = THREE.HalfFloatType, LN = THREE.LinearFilter, NN = THREE.NearestFilter;

export class View {
  constructor(parent) {
    const r = this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', depth: false, stencil: false });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.info.autoReset = false; r.shadowMap.enabled = true; r.shadowMap.type = THREE.BasicShadowMap;
    r.debug.checkShaderErrors = false;
    parent.appendChild(r.domElement); this.canvas = r.domElement;
    this.scene = new THREE.Scene(); this.over = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(60, 1, .12, 9000);
    this.astc = !!r.extensions.get('WEBGL_compressed_texture_astc'); r.extensions.get('EXT_color_buffer_float');
    this.name = 'high'; this.q = { ...QUALITY.high }; this.scale = 1; this.auto = true; this.tick = 0; this.fresh = true;
    this.hour = 17.2; this.cloud = .26; this.wet = 0; this.exposure = 1; this.hurt = 0; this.fade = 0; this.desat = 0; this.shake = 0; this.dof = null;
    this.sunEl = 0; this.night = 0;
    this._sun(); this._noise(); this.sky = new Sky(r, this.scene, this.noise); this.p = passes(); this._setup(); this.resize();
    addEventListener('resize', () => this.resize());
    // the system can take the graphics memory away at any time: let go of everything, then stream it back in
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; bus.emit('gpu-lost'); });
  }
  async load() {}

  _shadow(size) {
    const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = LN;
    return new THREE.WebGLRenderTarget(size, size, { depthTexture: d, format: THREE.RedFormat, minFilter: NN, magFilter: NN, generateMipmaps: false });
  }
  _sun() {
    const mk = (half, near, far, size) => {
      const l = new THREE.DirectionalLight(0xffffff, 1), c = l.shadow.camera;
      Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near, far }); c.updateProjectionMatrix();
      l.shadow.mapSize.set(size, size); l.shadow.map = this._shadow(size); l.shadow.bias = 0; l.shadow.normalBias = 0; l.half = half;
      return l;
    };
    this.near = mk(46, 1, 1500, this.q.shadow); this.near.castShadow = true;
    this.far = mk(720, 1, 2600, this.q.far); this.far.shadow.autoUpdate = false;
    this.scene.add(this.near, this.near.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); this.scene.add(this.hemi);
    this.farAt = new THREE.Vector3(1e9, 0, 0); this.farDir = new THREE.Vector3();
    this.depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this._bindShadows();
  }
  _bindShadows() {
    U.tShN.value = this.near.shadow.map.depthTexture; U.tShF.value = this.far.shadow.map.depthTexture;
    U.uShN.value = this.near.shadow.matrix; U.uShF.value = this.far.shadow.matrix;
    U.uShT.value.x = 1 / this.near.shadow.mapSize.x; U.uShT.value.y = 1 / this.far.shadow.mapSize.x;
  }
  _noise() {
    const n = 128, d = new Uint8Array(n * n * 4); // tiling value noise, four sizes in four channels
    const g = [4, 8, 16, 32].map((k) => { const a = new Float32Array(k * k); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return [k, a]; });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) {
      const [k, a] = g[c], fx = x / n * k, fy = y / n * k, ix = fx | 0, iy = fy | 0; let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const q = (i, j) => a[(j % k) * k + (i % k)];
      d[(y * n + x) * 4 + c] = 255 * lerp(lerp(q(ix, iy), q(ix + 1, iy), tx), lerp(q(ix, iy + 1), q(ix + 1, iy + 1), tx), ty);
    }
    const t = this.noise = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = LN; t.generateMipmaps = true; t.needsUpdate = true;
  }

  _setup() {
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), this.p.out); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    // what each moving thing did since the last frame: three rows of a matrix per thing
    this.objA = new Float32Array(256 * 12); this.objT = new THREE.DataTexture(this.objA, 3, 256, THREE.RGBAFormat, THREE.FloatType); this.objT.needsUpdate = true; this.p.resolve.uniforms.tO.value = U.tMove.value = this.objT; this.moved = []; this.cars = 0;
    // the street around you, seen from where you stand, one side of the cube per frame
    const cube = () => new THREE.WebGLCubeRenderTarget(192, { type: HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: LN }); this.cubes = [cube(), cube()]; this.face = 0; this.eyes = [[1, 0, 0, 0, 1, 0], [-1, 0, 0, 0, 1, 0], [0, 1, 0, 0, 0, -1], [0, -1, 0, 0, 0, 1], [0, 0, 1, 0, 1, 0], [0, 0, -1, 0, 1, 0]].map(([x, y, z, a, b, c]) => { const e = new THREE.PerspectiveCamera(-90, 1, .3, 900); e.up.set(a, b, c); e.lookAt(x, y, z); e.layers.set(2); return e; }); U.tCube.value = this.cubes[1].texture;
    const n = this.lampN = 96; this.lampA = new Float32Array(n * n * 12); const t = this.lampT = new THREE.DataTexture(this.lampA, n * 3, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; U.tLamp.value = t;
    this.meter = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: HF, depthBuffer: false, minFilter: NN, magFilter: NN, generateMipmaps: false }));
    this.last = { cam: new THREE.Vector3(1e9, 0, 0), rot: new THREE.Matrix3(), tan: new THREE.Vector2(1, 1), dir: new THREE.Vector3() }; U.uCamWas.value = this.last.cam; this.jP = new THREE.Matrix4();
  }

  setQuality(name, auto = false) {
    this.auto = auto || name === 'auto'; if (name === 'auto') name = 'high';
    this.name = name; this.q = { ...QUALITY[name] }; this.scale = 1; this.roof = 1;
    for (const [l, s] of [[this.near, this.q.shadow], [this.far, this.q.far]]) if (l.shadow.mapSize.x !== s) { l.shadow.map.depthTexture.dispose(); l.shadow.map.dispose(); l.shadow.mapSize.set(s, s); l.shadow.map = this._shadow(s); }
    this._bindShadows(); this.farAt.x = 1e9; this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(this.q.out, Math.max(devicePixelRatio, 1)); const W = Math.max(320, Math.round(w * d)), H = Math.max(200, Math.round(h * d)), q = this.q.ratio;
    this.r.setSize(W, H, false); this.canvas.style.width = '100%'; this.canvas.style.height = '100%'; this.W = W; this.H = H;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); for (const t of this.rts || []) { t.depthTexture?.dispose(); t.dispose(); }
    const L = this.rts = [], mk = (a, b, o) => { const t = new THREE.WebGLRenderTarget(Math.max(2, Math.ceil(a)), Math.max(2, Math.ceil(b)), { type: HF, depthBuffer: false, minFilter: LN, magFilter: LN, generateMipmaps: false, ...o }); L.push(t); return t; };
    const A = W * q, B = H * q, dt = new THREE.DepthTexture(Math.ceil(A), Math.ceil(B), THREE.UnsignedIntType); dt.minFilter = dt.magFilter = NN;
    this.rt = mk(A, B, { depthBuffer: true, depthTexture: dt, minFilter: NN, magFilter: NN }); const k = d > 1.6 ? this.q.acc : 1; this.hW = Math.ceil(W * k); this.hH = Math.ceil(H * k); this.hist = [mk(this.hW, this.hH), mk(this.hW, this.hH)]; this.ld = mk(A / 2, B / 2, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: NN, magFilter: NN });
    this.ao = [mk(A / 2, B / 2, { format: THREE.RGFormat }), mk(A / 2, B / 2)]; this.air = [mk(A / 3, B / 3), mk(A / 3, B / 3)]; this.steamT = [mk(A / 2, B / 2), mk(A / 2, B / 2)]; this.halfT = mk(W / 2, H / 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.mips = []; let a = W / 2, b = H / 2; for (let i = 0; i < 6; i++) { a = Math.max(2, a / 2); b = Math.max(2, b / 2); this.mips.push({ a: mk(a, b), b: mk(a, b) }); }
    this.fresh = true; this.dry = true;
  }

  /** Sun position and every colour that depends on it. Hours are New York local solar-ish time in early October. */
  daylight(dt) {
    const lat = 40.73 * Math.PI / 180, dec = -5 * Math.PI / 180, H = (this.hour - 12.8) / 24 * Math.PI * 2;
    const sy = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
    const sx = -Math.cos(dec) * Math.sin(H), sz = -(Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H));
    const el = this.sunEl = Math.asin(clamp(sy, -1, 1)) * 57.2958; const V = this.sunVec || (this.sunVec = new THREE.Vector3()); V.set(sx, sy, sz).normalize();
    const day = el > -3, L = U.uSunDir.value;
    if (day) L.set(V.x, Math.max(V.y, .035), V.z).normalize(); else L.set(-V.x * .7 + .2, .72, -V.z * .7 - .1).normalize();  // moonlight
    let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((el - a[0]) / (b[0] - a[0]), 0, 1);
    const over = clamp((this.cloud - .55) / .45, 0, 1), dim = 1 - over * .82, K = this.K || (this.K = [0, 1, 2, 3, 4].map(() => new THREE.Color()));
    for (let k = 0; k < 5; k++) mix3(a[k + 1], b[k + 1], t, K[k]);
    const F = this.atmos || (this.atmos = new Atmos(skyBright)), S = this.sky.u, at = F.layer(el), deep = 1 - smooth(-13, -7.5, el), hs = U.uHorS.value, hf = U.uHorF.value;   // late at night the city's own glow takes over from the sun
    const flat = Math.hypot(V.x, V.z) || 1; U.uSunAz.value.set(V.x / flat, V.z / flat); S.tS.value = F.tex; S.slot.value = slot(at); S.plain.value = 1 - (1 - over) * (1 - deep);
    F.at(0, 90, at, tint); K[1].lerp(tint, 1 - deep); F.at(.06, 3, at, hs).lerp(K[2], deep); F.at(.9, 3, at, hf).lerp(K[2], deep); K[2].copy(hf).lerp(hs, .36);
    { const c = tint.copy(K[1]).lerp(K[2], .22), l = lum(K[3].r, K[3].g, K[3].b) / lum(c.r, c.g, c.b); K[3].lerp(c.multiplyScalar(l), .45 * (1 - deep)); }   // what the sky sheds into the shade has the sky's colour
    const g = (c, f) => { const l = (c.r + c.g + c.b) / 3; c.lerp(new THREE.Color(l, l, l), f); };
    if (over > 0) { g(K[1], over * .94); g(K[2], over * .94); K[1].multiplyScalar(1 - over * .15).lerp(K[2], over * .6); K[2].multiplyScalar(1 - over * .25); g(K[3], over * .6); K[3].multiplyScalar(1 + over * .15); const cool = over * .5 * (1 - smooth(14, 34, el)); for (const k of [1, 2, 3]) { g(K[k], cool); K[k].r *= 1 - .20 * cool; K[k].b *= 1 + .24 * cool; } }   // a wet dusk is blue, not brown
    const edge = day ? smooth(-3, 1.5, el) : smooth(-3, -7, el);
    this.near.color.copy(K[0]); this.near.intensity = dim * edge * 1.12; U.uSunCol.value.copy(K[0]).multiplyScalar(dim * edge);
    U.uZen.value.copy(K[1]); U.uHor.value.copy(K[2]); hs.lerp(K[2], over); hf.lerp(K[2], over); S.sun.value.copy(K[0]).multiplyScalar(dim * edge); S.cover.value = this.cloud;
    this.hemi.color.copy(K[3]); this.hemi.groundColor.copy(K[4]); this.hemi.intensity = 1.9; U.uSkyA.value.copy(K[3]);
    const night = this.night = smooth(3, -6, el); U.uNight.value = night; S.glow.value = night * (.75 + this.cloud * .6); U.uWet.value = this.wet; U.uHour.value = this.hour % 24;
    U.uHaze.value.copy(hf).multiplyScalar(.86).lerp(K[1], .22); U.uHazeSun.value.copy(hs).multiplyScalar(.92).lerp(K[0], .06 * dim * edge); U.uHazeD.value = lerp(.00026, .0011, Math.max(over * .55, this.wet * .8)) * (1 + night * .5);
    this.baseExp = lerp(a[6], b[6], t) * (1 + over * .35); if (this.room) this._indoors(this.room);
  }
  /** A room brings its own light: lamps instead of street lamps, a little glow from the walls, no sun, no haze. */
  enterRoom(R) { this.room = R; this.fresh = this.dry = true; this.farAt.x = 1e9; if (R) { this.scene.add(R.group); this.thick0 = this.thick; this.thick = .00002; this.lamps(R.lamps, R.mid[0], R.mid[1]); } else { this.thick = this.thick0; U.uLamp.value.setRGB(1, .79, .56); } }
  _indoors(R) { const l = R.lampTint, k = R.soft ?? 1; U.uSunDir.value.set(.18, 1, .12).normalize(); this.near.color.setRGB(...l); this.near.intensity = .30 * k; U.uSunCol.value.setRGB(l[0] * .3, l[1] * .3, l[2] * .3); this.hemi.color.setRGB(.42 * l[0], .42 * l[1], .44 * l[2]); this.hemi.groundColor.setRGB(.26 * l[0], .22 * l[1], .18 * l[2]); this.hemi.intensity = .85 * k; U.uSkyA.value.copy(this.hemi.color); U.uZen.value.setRGB(.10, .10, .11); U.uHor.value.setRGB(.16, .15, .14); U.uHorS.value.copy(U.uHor.value); U.uHorF.value.copy(U.uHor.value); U.uNight.value = 1; this.night = .25; U.uWet.value = 0; U.uHazeD.value = 0; U.uLamp.value.setRGB(...l); this.baseExp = R.exp; }

  _place(l, c, dir) { // follow the player in whole texels so shadow edges never crawl
    const h = l.half, tx = 2 * h / l.shadow.mapSize.x, z = dir, up = Math.abs(z.y) > .99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(up, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
    const u = Math.round(c.dot(x) / tx) * tx, v = Math.round(c.dot(y) / tx) * tx, w = c.dot(z);
    const p = new THREE.Vector3().addScaledVector(x, u).addScaledVector(y, v).addScaledVector(z, w);
    l.target.position.copy(p); l.position.copy(p).addScaledVector(z, l.shadow.camera.far * .62); l.target.updateMatrixWorld(); l.updateMatrixWorld();
  }

  /** Work out what the camera can see, once per frame; `sees` then answers for a sphere. */
  look(focus) { const c = this.camera; c.updateMatrixWorld(); if (focus) this._sunFrame(focus); (this.fr || (this.fr = new THREE.Frustum())).setFromProjectionMatrix(this.jP.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); if (this.glass) { const g = this.mirC; g.updateMatrixWorld(); (this.gr || (this.gr = new THREE.Frustum())).setFromProjectionMatrix(this.jP.multiplyMatrices(g.projectionMatrix, g.matrixWorldInverse)); } }
  /** The rear-view mirror: an eye behind the glass, looking out through it. m: the car's matrix, q: the glass in car space, e: whoever is looking. Null puts it away. */
  mirror(m, q, ex, ey, ez) {
    this.glass = !!m; U.uMir.value = m ? 1 : 0; if (!m) return; const g = this.mirC || (this.mirC = new THREE.PerspectiveCamera()); if (!this.mirT) { this.mirT = new THREE.WebGLRenderTarget(512, 148, { type: HF, samples: 4, minFilter: LN, magFilter: LN, generateMipmaps: false }); U.tMir.value = this.mirT.texture; g.matrixAutoUpdate = false; }
    const V = (x, y, z) => new THREE.Vector3(m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z), n = V(...q.n).normalize(), C = V(...q.at); C.x += m[12]; C.y += m[13]; C.z += m[14]; const R = V(-q.n[2], 0, q.n[0]).normalize(), u = new THREE.Vector3().crossVectors(R, n).normalize();
    const E = new THREE.Vector3(ex, ey, ez), d = E.clone().sub(C).dot(n); E.addScaledVector(n, -2 * d); const o = C.sub(E), x = o.dot(R), y = o.dot(u); g.near = Math.max(.05, d); g.far = 600; g.matrix.makeBasis(R, u, n.clone().negate()).setPosition(E); g.matrixWorldNeedsUpdate = true; g.projectionMatrix.makePerspective(x - q.W, x + q.W, y + q.h, y - q.h, g.near, g.far); g.projectionMatrixInverse.copy(g.projectionMatrix).invert();
  }
  /** Could something here throw a shadow into the sharp shadow map? */
  casts(x, y, z, r) { const S = this.sf; return !S || Math.abs(x * S[0] + z * S[1] - S[5]) < S[7] + r && Math.abs(x * S[2] + y * S[3] + z * S[4] - S[6]) < S[7] + r; }
  _sunFrame(f) { const d = U.uSunDir.value, c = this.camera, S = this.sf || (this.sf = new Float32Array(8)), l = Math.hypot(d.z, d.x) || 1, xx = d.z / l, xz = -d.x / l, e = c.matrixWorld.elements, q = Math.hypot(e[8], e[10]) || 1, x = f.x - e[8] / q * 24, z = f.z - e[10] / q * 24; S[0] = xx; S[1] = xz; S[2] = d.y * xz; S[3] = d.z * xx - d.x * xz; S[4] = -d.y * xx; S[5] = x * xx + z * xz; S[6] = x * S[2] + f.y * S[3] + z * S[4]; S[7] = this.near.half + 1; }
  sees(x, y, z, r) { return this._in(this.fr.planes, x, y, z, r) || !!this.glass && this._in(this.gr.planes, x, y, z, r); }
  _in(P, x, y, z, r) { for (let i = 0; i < 4; i++) { const p = P[i]; if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -r) return false; } return true; }
  /** Remember where a moving thing is, so its pixels can be followed. Returns the number its pixels should carry. */
  track(o, m, id = 0) {
    let t = o._tr; if (!t) t = o._tr = { a: new THREE.Matrix4(), b: new THREE.Matrix4(), tick: -1, seen: -9, id: 0 };
    if (t.tick !== this.tick) { if (!id && this.cars >= 63) return 0; t.tick = this.tick; t.id = id || ++this.cars; this.moved.push(t); } else if (id) t.id = id; t.b.fromArray(m); return t.id;
  }
  _objects(cam) {
    const A = this.objA, D = this._D || (this._D = new THREE.Matrix4()), I = this._I || (this._I = new THREE.Matrix4()), c = cam.position, p = this.last.cam;
    for (const t of this.moved) { const o = t.id * 12; if (t.seen !== this.tick - 1) t.a.copy(t.b); D.multiplyMatrices(t.a, I.copy(t.b).invert()); const e = D.elements; for (let i = 0; i < 3; i++) { A[o + i * 4] = e[i]; A[o + i * 4 + 1] = e[4 + i]; A[o + i * 4 + 2] = e[8 + i]; A[o + i * 4 + 3] = e[i] * c.x + e[4 + i] * c.y + e[8 + i] * c.z + e[12 + i] - (i ? i > 1 ? p.z : p.y : p.x); } t.a.copy(t.b); t.seen = this.tick; }
    if (this.moved.length) this.objT.needsUpdate = true; this.moved.length = 0; this.cars = 0;
  }
  /** Street lamps near you, sorted into a small grid so every pixel can find its nearest three. L: [x, y, z, power]... */
  lamps(L, x, z) {
    const n = this.lampN, c = 4, A = this.lampA, ox = Math.round(x / c - n / 2) * c, oz = Math.round(z / c - n / 2) * c, D = this._ld || (this._ld = new Float32Array(n * n * 3)); A.fill(0); D.fill(1e9);
    for (let i = 0; i < L.length; i += 4) { const gx = (L[i] - ox) / c, gz = (L[i + 2] - oz) / c, R = 9; for (let b = Math.max(0, Math.floor(gz - R)); b <= Math.min(n - 1, gz + R); b++) for (let a = Math.max(0, Math.floor(gx - R)); a <= Math.min(n - 1, gx + R); a++) { const d = (a + .5 - gx) ** 2 + (b + .5 - gz) ** 2, k = (b * n + a) * 3, o = k * 4; if (d >= D[k + 2]) continue; let q = 2; while (q > 0 && d < D[k + q - 1]) { D[k + q] = D[k + q - 1]; A.copyWithin(o + q * 4, o + q * 4 - 4, o + q * 4); q--; } D[k + q] = d; for (let e = 0; e < 4; e++) A[o + q * 4 + e] = L[i + e]; } }
    U.uLG.value.set(ox, oz, 1 / c, n); this.lampT.needsUpdate = true;
  }

  render(dt, focus) {
    if (this.lost) return;
    const r = this.r, cam = this.camera, dir = U.uSunDir.value, P = this.p, Q = this.q, S = P.shared; r.info.reset(); this.tick++; U.uFrame.value = this.tick % 64; this._objects(cam);
    const f = this._f || (this._f = new THREE.Vector3()); cam.getWorldDirection(f); const cut = this.fresh || cam.position.distanceToSquared(this.last.cam) > 36 || f.dot(this.last.dir) < .35; this.last.dir.copy(f); f.y = 0; f.normalize();
    const c = this._c || (this._c = new THREE.Vector3()); c.copy(focus).addScaledVector(f, 24); this._place(this.near, c, dir);
    if (this.pools && this.fr) for (const p of this.pools) p.cull(this);
    r.shadowMap.autoUpdate = false;
    if (this.farAt.distanceToSquared(focus) > 90 * 90 || this.farDir.dot(dir) < .99995 && (this.farT = (this.farT || 0) + dt) > 1.2) {
      this.farT = 0; this.farAt.copy(focus); this.farDir.copy(dir); this._place(this.far, focus, dir);
      const s = this.far.shadow; s.updateMatrices(this.far); s.camera.layers.set(1);          // layer 1 = building walls only
      this.scene.overrideMaterial = this.depthOnly; r.setRenderTarget(s.map); r.clear(); r.render(this.scene, s.camera); this.scene.overrideMaterial = null;
    }
    this.sky.update();
    const scr = U.uScr.value; scr.z = scr.w = 0; if (this.glass) { this.sky.u.disc.value = 0; r.setRenderTarget(this.mirT); r.render(this.scene, this.mirC); this.sky.u.disc.value = 1; } if (!this.glass || this.dry || this.tick % 3 === 0) for (let k = this.dry ? 6 : 1; k > 0; k--) { // one side of the surroundings per frame (all six after a jump)
      const e = this.eyes[this.face], B = this.cubes[0]; e.position.set(focus.x, focus.y + 2.4, focus.z); e.updateMatrixWorld(); B.texture.generateMipmaps = this.face === 5; this.sky.u.disc.value = 0; r.setRenderTarget(B, this.face); r.render(this.scene, e); this.sky.u.disc.value = 1;
      if (++this.face > 5) { this.face = 0; this.cubes.reverse(); U.tCube.value = this.cubes[1].texture; }
    } this.dry = false;
    // the frame itself: small, and nudged by a fraction of a pixel
    const rt = this.rt, W = Math.max(64, Math.round(rt.width * this.scale)), H = Math.max(48, Math.round(rt.height * this.scale)), E = cam.projectionMatrix.elements, i = this.tick % 24 + 1, jx = halton(i, 2) - .5, jy = halton(i, 3) - .5, p8 = E[8], p9 = E[9]; this.iW = W; this.iH = H; U.uBias.value = Math.log2(W / this.hW) - .15;
    const ls = this.last, zw = Math.ceil(W / 2), zh = Math.ceil(H / 2); if (!cut) scr.set(ls.zx, ls.zy, Q.ao, Q.mirror); E[8] -= 2 * jx / W; E[9] -= 2 * jy / H; r.shadowMap.autoUpdate = true;
    rt.viewport.set(0, 0, W, H); r.setRenderTarget(rt); r.render(this.scene, cam); r.shadowMap.autoUpdate = false; U.uPVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); E[8] = p8; E[9] = p9;
    const pass = (m, to, w, h) => { this.quad.material = m; if (to && w) to.viewport.set(0, 0, w, h); r.setRenderTarget(to); r.render(this.qs, this.qc); };
    S.nf.value.set(cam.near, cam.far); S.tan.value.set(1 / E[0], 1 / E[5]); S.inr.value.set(W, H, 1 / rt.width, 1 / rt.height); S.tD.value = rt.depthTexture; S.rot.value.setFromMatrix4(cam.matrixWorld); const sx = W / rt.width, sy = H / rt.height;
    // light in the air
    const [va, vb] = this.air, vw = Math.ceil(W / 3), vh = Math.ceil(H / 3); if (Q.air) { const A = P.air.uniforms, B = P.airBlur.uniforms; A.ds.value.set(sx, sy); A.cam.value.copy(cam.position); A.dens.value = this.thick ?? .0011; pass(P.air, va, vw, vh); B.t.value = va.texture; B.zs.value.set(vw / va.width, vh / va.height); B.zp.value.set(1 / vw, 1 / vh); pass(P.airBlur, vb, vw, vh); }
    const az = this._az || (this._az = new THREE.Vector2()); az.set(Q.air ? vw / vb.width : 1, Q.air ? vh / vb.height : 1); let airT = Q.air ? vb.texture : this._clear(); const st = this.steam?.draw(pass, sx, sy, W, H, airT, az); if (st) { airT = st; az.copy(this.steam.z); }
    // many frames into one
    const R = P.resolve.uniforms, [h0, h1] = this.hist; R.tC.value = rt.texture; R.tH.value = h0.texture; R.tV.value = airT; R.vs.value.copy(az); R.jit.value.set(jx, jy); R.outr.value.set(this.hW, this.hH); R.ptan.value.copy(ls.tan); R.prot.value.copy(ls.rot); R.dcam.value.copy(cam.position).sub(ls.cam); R.fresh.value = cut ? 1 : 0; pass(P.resolve, h1); this.hist.reverse(); this.fresh = false;
    ls.cam.copy(cam.position); ls.tan.copy(S.tan.value); ls.rot.setFromMatrix4(cam.matrixWorld).transpose(); ls.zx = zw / this.ld.width; ls.zy = zh / this.ld.height;
    // what the next frame's lighting wants to know about this one
    if (Q.ao) { const A = P.ao.uniforms, B = P.aoBlur.uniforms; pass(P.depth, this.ld, zw, zh); A.tZ.value = this.ld.texture; A.zs.value.set(ls.zx, ls.zy); A.zp.value.set(1 / zw, 1 / zh); pass(P.ao, this.ao[0], zw, zh); B.t.value = this.ao[0].texture; B.tC.value = rt.texture; B.dcam.value.copy(R.dcam.value); B.zs.value.copy(A.zs.value); B.zp.value.copy(A.zp.value); pass(P.aoBlur, this.ao[1], zw, zh); U.tAO.value = this.ao[1].texture; U.tLD.value = this.ld.texture; }
    const img = h1.texture, F = P.half.uniforms; F.t.value = img; F.px.value.set(1 / this.hW, 1 / this.hH); pass(P.half, this.halfT); U.tCol.value = this.halfT.texture;
    // glow: progressively smaller copies of the picture, then back up
    const M = this.mips, D = P.down.uniforms, G = P.up.uniforms; let src = this.halfT; D.first.value = 1; for (const m of M) { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); pass(P.down, m.a); src = m.a; D.first.value = 0; }
    for (let k = M.length - 2; k >= 0; k--) { G.t.value = src.texture; G.b.value = M[k].a.texture; G.px.value.set(1 / src.width, 1 / src.height); pass(P.up, M[k].b); src = M[k].b; }
    const O = P.out.uniforms; O.t.value = img; O.b.value = src.texture; O.tM.value = this.halfT.texture; O.px.value.set(1 / this.hW, 1 / this.hH); O.ds.value.set(sx, sy); if (this.dof) O.dof.value.set(this.dof.d, this.dof.a, this.dof.max || .016); else O.dof.value.set(1, 0, 0);
    this.exposure = damp(this.exposure, this.baseExp, 1.6, dt); { const Z = P.meter.uniforms, [m0, m1] = this.meter, n = this.night, K = METER; Z.t.value = M[3].a.texture; Z.p.value = m0.texture; Z.base.value = this.exposure; Z.k.value.set(cut ? 1 : 1 - Math.exp(-dt * 3.2), cut ? 1 : 1 - Math.exp(-dt * 1.3)); Z.key.value.set(lerp(K.day[0], K.night[0], n), lerp(K.day[1], K.night[1], n), Math.log(lerp(K.day[2], K.night[2], n)), Math.log(lerp(K.day[3], K.night[3], n))); pass(P.meter, m1); this.meter.reverse(); O.tE.value = m1.texture; } O.exposure.value = this.exposure; O.bloom.value = lerp(.045, .085, this.night); O.time.value = U.uTime.value % 10; O.hurt.value = this.hurt; O.fade.value = this.fade; O.desat.value = this.desat; O.aspect.value = cam.aspect; O.night.value = this.night;
    pass(P.out, null); if (this.over.children.some((o) => o.visible)) { r.autoClear = false; r.render(this.over, cam); r.autoClear = true; } r.shadowMap.autoUpdate = true;
  }
  _clear() { if (!this.none) { this.none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.none.needsUpdate = true; } return this.none; }

  /** Trade resolution for smoothness: down as soon as frames run late, cautiously up again, remembering what turned out to be
      too much. A single late frame counts for little, and if a smaller picture does not help, the sharp one comes back. */
  pace(ms) {
    if (!this.auto || ms > 120) return; this.avg = this.avg ? this.avg + (Math.min(ms, 23) - this.avg) * .06 : ms; this.mean = this.mean ? this.mean + (ms - this.mean) * .05 : ms; this.cool = (this.cool || 0) - ms; if (this.cool > 0) return; this.roof = Math.min(1, (this.roof ?? 1) + ms * 1e-6);
    if (this.avg > 17.4) {
      const F = this.fall || (this.fall = { s: this.scale, a: this.mean }); // mean is the true frame time; avg is capped, so it cannot tell 40 ms from 25
      if (this.scale > FLOOR) { if (this.rose) this.roof = Math.max(FLOOR, this.scale - .03); this.rose = false; this.scale = Math.max(FLOOR, this.scale * clamp(16.6 / this.avg, .88, .97)); this.cool = this.scale > FLOOR ? 420 : 1600; }
      else if (F.a - this.mean < Math.max(.8, F.a * .07)) { this.scale = Math.max(.85, F.s); this.fall = null; this.cool = 20000; }
    } else if (this.avg < 17) { this.fall = null; if (this.scale < this.roof - .01) { this.scale = Math.min(this.roof, this.scale + .03); this.rose = true; this.cool = 1600; } }
  }
}
