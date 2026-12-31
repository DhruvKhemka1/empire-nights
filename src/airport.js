// LaGuardia: paint and lights on the real runways and taxiways, jet bridges, the control tower's cab, aircraft at the
// gates, airliners coming and going, and the shuttle bus to and from the city.
import * as THREE from 'three';
import { G } from './g.js';
import { bus, damp, hash, lerp, rand } from './core.js';
import { Kit, kitMaterial, blocks } from './build.js';
import { U } from './light.js';

const YEL = 0xd9a520, WHT = 0xe4e3dc, NEAR = 3600;
const DIGIT = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
export const SHUTTLES = [ // where the airport bus stops in the city; the last one is outside the terminals
  { name: 'Grand Central shuttle', x: 948, z: -2150 }, { name: 'Port Authority shuttle', x: -140, z: -2640 }, { name: 'Downtown Brooklyn shuttle', x: 60, z: 4560 }, { name: 'LaGuardia shuttle', x: 10330, z: -4240, air: true },
];

export class Airport {
  constructor(data) {
    this.D = data; this.up = false; this.root = new THREE.Group(); this.root.visible = false; this.root.matrixAutoUpdate = false; G.view.scene.add(this.root); this.fly = []; this.next = 6; this.x = 9800; this.z = -4800;
    this.run = data.runways.map((r) => { const p = r.p, n = p.length, a = [p[0], p[1]], b = [p[n - 2], p[n - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, l, w: r.w, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l, names: r.ref === '13/31' ? ['13', '31'] : ['22', '04'] }; });
    this.stops = SHUTTLES.map((s) => ({ ...s }));
  }
  y(x, z) { return G.city.terrain(x, z); }
  /** One painted strip lying on the ground from a to b, w wide. Long ones follow the ground. */
  _line(K, ax, az, bx, bz, w, lift = .045) {
    const l = Math.hypot(bx - ax, bz - az); if (l < .05) return; const n = Math.max(1, Math.ceil(l / 14)), nx = -(bz - az) / l * w / 2, nz = (bx - ax) / l * w / 2; let q = null; for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = this.y(x, z) + lift, r = [K.vert(x + nx, y, z + nz, 0, 1, 0), K.vert(x - nx, y, z - nz, 0, 1, 0)]; if (q) K.i.push(q[0], r[0], q[1], q[1], r[0], r[1]); q = r; }
  }
  _poly(K, P, w, lift) { for (let i = 0; i + 3 < P.length; i += 2) this._line(K, P[i], P[i + 1], P[i + 2], P[i + 3], w, lift); }

  // ------------------------------------------------------------ building it, once, the first time you come near
  _build() {
    this.built = true; const D = this.D, W = new Kit(), L = new Kit(), S = new Kit(); W.paint(WHT, .8);
    for (const R of this.run) {
      const P = (s, o) => [R.a[0] + R.ux * s - R.uz * o, R.a[1] + R.uz * s + R.ux * o], line = (s0, o0, s1, o1, w) => { const a = P(s0, o0), b = P(s1, o1); this._line(W, a[0], a[1], b[0], b[1], w); }, h = R.w / 2;
      W.paint(0x55565a, .92); line(0, 0, R.l, 0, 15); W.paint(0x35363a, .95); for (const s of [330, R.l - 330]) for (let k = -3; k <= 3; k++) this._line(W, ...P(s - 190, k * 2.1), ...P(s + 230, k * 2.1), 1.5, .055); W.paint(WHT, .8); const T = (...q) => { const a = P(q[0], q[1]), b = P(q[2], q[3]); this._line(W, a[0], a[1], b[0], b[1], q[4], .07); };
      for (const o of [-1, 1]) T(8, o * (h - 1), R.l - 8, o * (h - 1), .9); for (let s = 95; s < R.l - 110; s += 61) T(s, 0, s + 36.5, 0, .9);
      for (const e of [0, 1]) { const f = (s) => (e ? R.l - s : s); for (let k = 0; k < 6; k++) for (const o of [-1, 1]) T(f(12), o * (2.4 + k * 3.35), f(57), o * (2.4 + k * 3.35), 1.75); T(f(8), -h + 1, f(8), h - 1, 3); for (const o of [-1, 1]) { T(f(320), o * 9, f(365), o * 9, 8); for (const [s, n] of [[170, 3], [470, 2], [620, 1]]) for (let k = 0; k < n; k++) T(f(s), o * (8 + k * 3.2), f(s + 22.5), o * (8 + k * 3.2), 1.8); } this._number(T, f, e, R.names[e]); }
    }
    W.paint(YEL, .75); for (const q of D.taxi) this._poly(W, q, .32, .085); for (const q of D.stands) this._poly(W, q, .24, .085);
    for (const q of D.hold) { const [ax, az, bx, bz] = q, l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l; for (const o of [0, .6]) this._line(W, ax + nx * o, az + nz * o, bx + nx * o, bz + nz * o, .28, .09); for (let s = 0; s < l; s += 1.8) for (const o of [1.2, 1.8]) { const a = s / l, b = Math.min(1, (s + .9) / l); this._line(W, lerp(ax, bx, a) + nx * o, lerp(az, bz, a) + nz * o, lerp(ax, bx, b) + nx * o, lerp(az, bz, b) + nz * o, .28, .09); } }
    // lights that come on after dark: white down the runways, green and red at the ends, blue along the taxiways
    const GP = [], GC = [], glow = (x, y, z, c, s) => { const k = new THREE.Color(c); GP.push(x, y, z); GC.push(k.r, k.g, k.b, s); }; this.glowAt = glow; const lamp = (x, z, c, s = .22) => { glow(x, this.y(x, z) + .5, z, c, s * 4); const y = this.y(x, z); L.paint(0x24272a, .6).box(.10, .28, .10, x, y, z); L.paint(c, .3, 0, -5).box(s, s * .8, s, x, y + .28, z); };
    for (const R of this.run) { for (let s = 0; s <= R.l; s += 61) for (const o of [-1, 1]) lamp(R.a[0] + R.ux * s - R.uz * o * (R.w / 2 + 1.5), R.a[1] + R.uz * s + R.ux * o * (R.w / 2 + 1.5), s > R.l - 600 || s < 600 ? 0xffd9a0 : 0xfff2da, .26); for (const [s, d] of [[-2, -1], [R.l + 2, 1]]) for (let o = -5; o <= 5; o++) lamp(R.a[0] + R.ux * s - R.uz * o * 4.2, R.a[1] + R.uz * s + R.ux * o * 4.2, d < 0 ? 0x30ff70 : 0xff3a28, .3); for (const e of [-1, 1]) for (let k = 1; k < 9; k++) { const s = e < 0 ? -k * 30 : R.l + k * 30, x = R.a[0] + R.ux * s, z = R.a[1] + R.uz * s; for (let o = -2; o <= 2; o++) { const X = x - R.uz * o * 2.2, Z = z + R.ux * o * 2.2, y = Math.max(1.2, this.y(X, Z)); L.paint(0x3a3d40, .7).box(.14, y + 1.6, .14, X, -.5, Z); L.paint(0xfff6e4, .3, 0, -7).box(.34, .3, .34, X, y + 1.1, Z); glow(X, y + 1.25, Z, 0xfff0d8, 2.2); } } }
    for (const q of D.taxi) for (let i = 0; i + 3 < q.length; i += 2) { const l = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]); if (l < 18) continue; const nx = -(q[i + 3] - q[i + 1]) / l * 11.5, nz = (q[i + 2] - q[i]) / l * 11.5; for (let s = 12; s < l - 6; s += 30) for (const o of [-1, 1]) { const x = lerp(q[i], q[i + 2], s / l) + nx * o, z = lerp(q[i + 1], q[i + 3], s / l) + nz * o; if (this._onRunway(x, z, 4) || G.city.surface(x, z) === 0) continue; lamp(x, z, 0x3a6cff, .18); } }
    for (const q of D.bridges) this._bridge(S, q); this._tower(S);
    const m = kitMaterial(), paint = kitMaterial({ two: true }); paint.polygonOffset = true; paint.polygonOffsetFactor = -3; paint.polygonOffsetUnits = -6; const mk = (K, mat, shadow, order) => { const g = blocks(K.geometry(), 260, (geo) => { const e = new THREE.Mesh(geo, mat); e.castShadow = shadow; e.renderOrder = order; return e; }); this.root.add(g); };
    mk(W, paint, false, 9); mk(L, m, false, 10); mk(S, m, true, 10); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(GP, 3)); pg.setAttribute('aG', new THREE.Float32BufferAttribute(GC, 4)); const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight }, vertexShader: 'attribute vec4 aG; varying vec3 vG; uniform float uNight; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; float d = -p.z, s = 700.0 * aG.w / d; gl_PointSize = clamp(s, 3.0, 26.0); vG = aG.rgb * uNight * clamp(s / 3.0, .35, 1.0) * (1.0 - smoothstep(2200.0, 4200.0, d)); if (uNight < .02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }', fragmentShader: 'varying vec3 vG; void main(){ float r = length(gl_PointCoord - .5) * 2.0; float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vG * (a * a * a * 3.2 + a * a * .35), 1.0); }' }); const pts = new THREE.Points(pg, gm); pts.frustumCulled = false; pts.renderOrder = 14; this.root.add(pts); this.root.updateMatrixWorld(true); this._planes();
  }
  _onRunway(x, z, pad = 0) { for (const R of this.run) { const dx = x - R.a[0], dz = z - R.a[1], s = dx * R.ux + dz * R.uz, o = Math.abs(dz * R.ux - dx * R.uz); if (s > -pad && s < R.l + pad && o < R.w / 2 + pad) return R; } return null; }
  /** The painted runway number: strokes 18 m tall, read from the approach. */
  _number(T, f, e, text) { const H = 18, B = 6.2, w = 1.5, base = 74; [...text].forEach((ch, i) => { const cx = (i - .5) * 9.4, seg = { a: [[-B / 2, H], [B / 2, H]], b: [[B / 2, H], [B / 2, H / 2]], c: [[B / 2, H / 2], [B / 2, 0]], d: [[-B / 2, 0], [B / 2, 0]], e: [[-B / 2, 0], [-B / 2, H / 2]], f: [[-B / 2, H / 2], [-B / 2, H]], g: [[-B / 2, H / 2], [B / 2, H / 2]] }; for (const k of DIGIT[ch]) { const [[x0, y0], [x1, y1]] = seg[k], s = e ? -1 : 1, ex = Math.abs(x1 - x0) > .1 ? w / 2 : 0, ey = ex ? 0 : w / 2; T(f(base + y0 + (y1 < y0 ? ey : -ey)), s * (cx + x0 - ex), f(base + y1 + (y1 < y0 ? -ey : ey)), s * (cx + x1 + ex), w); } }); }
  /** A covered walkway on legs from the terminal to the aeroplane's door. */
  _bridge(S, q) {
    const n = q.length / 2; for (let i = 0; i < n - 1; i++) { const ax = q[i * 2], az = q[i * 2 + 1], bx = q[i * 2 + 2], bz = q[i * 2 + 3], l = Math.hypot(bx - ax, bz - az); if (l < 1.5) continue; const x = (ax + bx) / 2, z = (az + bz) / 2, y = this.y(x, z) + 4.1, h = Math.atan2(bx - ax, bz - az); S.push(x, y, z, 0, h); S.paint(0xc9ccce, .5, .2).box(2.9, 2.75, l + 1.4, 0, 0, 0); S.paint(0x101820, .1, .5).box(2.94, .9, l * .94, 0, 1.15, 0); S.paint(0x8b8f92, .6, .3).box(3.05, .18, l + 1.5, 0, 2.72, 0).box(3.05, .16, l + 1.5, 0, -.12, 0); S.pop(); for (let s = 6; s < l; s += 14) { const t = s / l, X = lerp(ax, bx, t), Z = lerp(az, bz, t), g = this.y(X, Z); S.paint(0x7b8084, .5, .4).cyl(.24, .24, y - g, 8, X, g, Z); } }
    const [x, z] = [q[0], q[1]], g = this.y(x, z); S.paint(0x3c4043, .8).box(3.2, 3.1, 3.2, x, g + 4, z); S.paint(0x7b8084, .5, .4).box(.5, 4, .5, x, g, z); S.paint(0x151617, .9).box(2.4, .9, .9, x, g, z);
  }
  /** The control tower: a slim round shaft with portholes and a glass cab on top, 60 m tall, where the real one stands. */
  _tower(S) {
    const P = this.D.tower[0].p; let x = 0, z = 0; for (let i = 0; i < P.length; i += 2) { x += P[i] * 2 / P.length; z += P[i + 1] * 2 / P.length; } const b = this.y(x, z) - 1, g = b + 49; this.top = { x, z, y: g };
    S.paint(0xcfcac0, .82).cyl(6.6, 5.7, 49, 28, x, b, z); for (let f = 0; f < 11; f++) for (let k = 0; k < 6; k++) { const a = (k + (f % 2) / 2) * Math.PI / 3, r = lerp(6.6, 5.7, (f * 4 + 5) / 49) + .02; S.push(x + Math.sin(a) * r, b + 5 + f * 4, z + Math.cos(a) * r, 0, a); S.paint(0x8d8a83, .7).box(1.5, 2.1, .10, 0, 0, 0); S.paint(0x0e1b24, .08, .5, .5).box(1.1, 1.6, .14, 0, .25, 0); S.pop(); }
    S.paint(0xdedad0, .7).cyl(5.7, 9.6, 3.2, 28, x, g, z).cyl(9.6, 9.6, 1.1, 28, x, g + 3.2, z); S.paint(0x0b1a22, .06, .6).cyl(8.0, 9.3, 4.0, 14, x, g + 4.3, z); S.paint(0xe2e0d8, .6).cyl(9.9, 9.7, .8, 28, x, g + 8.3, z).cyl(3, 2.4, 2.0, 12, x, g + 9.1, z); S.paint(0xb8bbbd, .4, .6).cyl(.12, .06, 8, 6, x + 2, g + 10, z).cyl(.10, .05, 6, 6, x - 3, g + 9, z + 2).bar(x - 1.6, g + 11.6, z - 1.2, x + 1.6, g + 11.6, z - 1.2, .22, 6); S.paint(0xff2a1c, .3, 0, -8).box(.4, .4, .4, x + 2, g + 18, z); this.glowAt(x + 2, g + 18.2, z, 0xff3020, 4);
    G.city.block({ x, z, ux: 1, uz: 0, vx: 0, vz: 1, a: 5.8, b: 5.8, top: g + 9 });
  }

  /** Aeroplanes at their gates and on the private ramp. They are like parked cars: anybody can climb in. */
  _planes() {
    const F = G.fleet, L = [], put = (type, x, z, h, k) => { const V = F.view.types[type], id = 9e9 + Math.round(x * 4) * 65536 + Math.round(z * 4); if (F.taken.has(id) || L.some((q) => Math.hypot(q.x - x, q.z - z) < (type === 'liner' ? 33 : 14))) return; const P = PAINTS[type], c = P[Math.floor(hash(x, z, k) * P.length)], y = this.y(x, z), s = Math.sin(h), co = Math.cos(h); const q = { id, type, x, z, y, h, tint: new Float32Array([...c, 1]), m: new Float32Array([co, 0, -s, 0, 0, 1, 0, 0, s, 0, co, 0, x, y, z, 1]), hl: V.L / 2, hw: V.W / 2, H: V.H, off: 0 }; L.push(q); };
    this.D.stands.forEach((p, i) => { const n = p.length, ex = p[0], ez = p[1], px = p[2], pz = p[3], fx = ex - px, fz = ez - pz, end = this._terminal(ex, ez) < this._terminal(p[n - 2], p[n - 1]) ? [ex, ez, fx, fz] : [p[n - 2], p[n - 1], p[n - 2] - p[n - 4], p[n - 1] - p[n - 3]], l = Math.hypot(end[2], end[3]) || 1, ux = end[2] / l, uz = end[3] / l; if (hash(i, 3) > .74) return; const x = end[0] - ux * 17, z = end[1] - uz * 17; if (G.city.surface(x, z) === 7 || G.city.surface(x + ux * 15, z + uz * 15) === 7 || this._onRunway(x, z, 40)) return; put('liner', x, z, Math.atan2(ux, uz), 1); });
    const A = this.D.aprons.map((a) => { let x = 0, z = 0; for (let i = 0; i < a.p.length; i += 2) { x += a.p[i] * 2 / a.p.length; z += a.p[i + 1] * 2 / a.p.length; } return { x, z }; }); const ga = A[0]; if (ga) ['jet', 'prop', 'jet', 'prop', 'prop', 'jet'].forEach((t, i) => put(t, ga.x - 62 + i * 25, ga.z + (i % 2 ? 16 : -8), Math.PI + .3, 2)); const hp = this.D.helipad[0]?.p; if (hp) put('heli', (hp[0] + hp[4]) / 2, (hp[1] + hp[5]) / 2, 1, 3); this.L = L; this.ga = ga;
  }
  _terminal(x, z) { let b = 1e9; for (const t of this.D.terminals) for (let i = 0; i < t.p.length; i += 2) b = Math.min(b, Math.hypot(t.p[i] - x, t.p[i + 1] - z)); return b; }

  // ------------------------------------------------------------ arrivals and departures
  /** A scheduled flight on rails: down the glide path, along the runway and off it, or the other way about. */
  _spawn() { const R = this.run[this.turn = 1 - (this.turn || 0)], rev = this.turn === 0, land = Math.random() < .55, a = rev ? R.b : R.a, u = rev ? -1 : 1; this.fly.push({ R, x0: a[0], z0: a[1], ux: R.ux * u, uz: R.uz * u, land, s: land ? -5200 : 40, v: land ? 72 : 0, y: 0, t: 0, c: { type: 'liner', tint: PAINTS.liner[Math.floor(rand(PAINTS.liner.length))], spin: 0, id: 1, V: { craft: 'plane' } }, m: new Float32Array(16) }); }
  _flights(dt) {
    if ((this.next -= dt) < 0 && this.fly.length < 2) { this.next = rand(45, 95); this._spawn(); }
    for (const f of [...this.fly]) {
      f.t += dt; const L = f.R.l; let pitch = 0; if (f.land) { const td = 420; if (f.s < td) { f.h = Math.max(0, (td - f.s) * .0524); f.v = damp(f.v, 70, .4, dt); if (f.h < 14) f.h = 14 * Math.pow((td - f.s) / 267, 1.5); pitch = f.h > 14 ? .015 : .06; } else { if (f.h > 0) { f.h = 0; bus.emit('squeal', f.x, f.z); } f.v = Math.max(9, f.v - (f.v > 30 ? 2.6 : 1.6) * dt); } if (f.s > L - 60) f.gone = true; } else { f.v = Math.min(92, f.v + (f.t > 4 ? 2.6 : 0) * dt); const lift = 1150; if (f.v > 72 || f.s > lift) { f.rot = (f.rot || 0) + dt; f.h = (f.h || 0) + dt * Math.min(14, f.rot * 3.4); pitch = Math.min(.22, f.rot * .06); } if (f.s > 9500) f.gone = true; }
      f.s += f.v * dt; f.x = f.x0 + f.ux * f.s; f.z = f.z0 + f.uz * f.s; const g = f.s > -50 && f.s < L + 50 ? this.y(f.x, f.z) : f.s < 0 ? this.y(f.x0, f.z0) : this.y(f.x0 + f.ux * L, f.z0 + f.uz * L); f.y = g + (f.h || 0); f.p = damp(f.p || 0, pitch, 1.5, dt); const h = Math.atan2(f.ux, f.uz), s = Math.sin(h), c = Math.cos(h), sp = Math.sin(f.p), cp = Math.cos(f.p), m = f.m; m.set([c, 0, -s, 0, -s * sp, cp, -c * sp, 0, s * cp, sp, c * cp, 0, f.x, f.y, f.z, 1]);
      if (f.gone) this.fly.splice(this.fly.indexOf(f), 1); else { const P = G.player, C = P.car, dx = P.x - f.x, dz = P.z - f.z, al = dx * f.ux + dz * f.uz, sd = Math.abs(dx * f.uz - dz * f.ux); if (f.v > 8 && Math.abs(P.y - f.y - 2) < 4 && Math.abs(al) < 18 && sd < 2.6) { if (C) C.damage(900, false, true); else if (!P.p.down && !P.p.god) G.people.hurt(P.p, 300, null, f.ux, f.uz, 14); } }
    }
  }

  // ------------------------------------------------------------ the shuttle
  stop(p) { if (G.police.heat || G.story.busy || G.job) return null; for (const s of this.stops) if (Math.abs(s.x - p.x) < 6 && Math.abs(s.z - p.z) < 6) return s; return null; }
  async ride(s) {
    const P = G.player, to = s.air ? this.stops.filter((q) => !q.air) : this.stops.filter((q) => q.air); P.frozen = true; const i = await G.ui.choose([...to.map((q) => `${q.air ? 'LaGuardia Airport' : q.name.replace(' shuttle', '')}  $22`), 'Not now']); P.frozen = false; if (i < 0 || i >= to.length) return; if (G.money < 22) { G.ui.toast('You need $22 for the shuttle'); return; } const t = to[i]; G.black = true; try { await G.ui.fade(true); G.cash(-22, 'Airport shuttle'); G.pass(.6); await G.move(t.x, t.z, t.h ?? 0); G.ui.card(t.air ? 'LaGuardia Airport' : t.name.replace(' shuttle', ''), '35 minutes later'); } finally { await G.ui.fade(false); G.black = false; } G.save();
  }

  /** Stops stand on the pavement nearest to where they should be. */
  settle() { for (const s of this.stops) { const w = G.net.walkSpot(s.x, s.z, 1.6); s.x = w.x; s.z = w.z; s.h = w.h; } const S = new Kit(); S.paint(0x2c3033, .5, .4).cyl(.045, .045, 2.75, 8, 0, 0, 0); S.paint(0x14508f, .45).box(.62, .78, .05, 0, 2.05, 0); S.paint(0xf2f3f0, .45).box(.50, .10, .056, 0, 2.62, 0); for (const q of [[.06, .44, 0, 2.12], [.42, .07, 0, 2.30], [.20, .05, 0, 2.14]]) S.box(q[0], q[1], .058, q[2], q[3], 0); this.post = S; }
  update(dt) {
    const P = G.player, d = Math.hypot(P.x - this.x, P.z - this.z); if (!this.signs && G.net) { this.settle(); this.signs = this.stops.map((s) => { const e = new THREE.Mesh(this.sg || (this.sg = this.post.geometry()), this.sm || (this.sm = kitMaterial())); e.castShadow = true; e.visible = false; G.view.scene.add(e); return e; }); }
    if ((this.t = (this.t || 0) - dt) < 0) { this.t = .5; this.stops.forEach((s, i) => { const e = this.signs[i], v = Math.hypot(P.x - s.x, P.z - s.z) < 120; e.visible = v; if (v) { e.position.set(s.x + .5, G.city.ground(s.x, s.z), s.z); e.rotation.y = s.h || 0; e.updateMatrixWorld(); } }); }
    const on = d < NEAR && P.x > 5400; if (on && !this.built && G.city.ready(P.x, P.z)) this._build(); if (this.built) { if (on !== this.up) { this.up = on; this.root.visible = on; if (on) G.fleet.parked.set('lga', this.L); else G.fleet.parked.delete('lga'); } } if (d < 9000) this._flights(dt); else this.fly.length = 0;
  }
  draw(cam, W) { const K = G.fleet.kraft; for (const f of this.fly) { const d = Math.hypot(f.x - cam.x, f.z - cam.z, f.y - cam.y); if (d < 6500 && W.sees(f.x, f.y + 3, f.z, 22)) K.draw(f.c, f.m, W.track(f, f.m)); } }
  /** The loudest airliner around, for the ears. */
  roar(P) { let b = 0, q = null; for (const f of this.fly) { const d = Math.hypot(f.x - P.x, f.z - P.z, f.y - P.y), v = (f.land && f.h > 0 ? .55 : f.v > 5 ? 1 : .3) / (1 + d * d / 60000); if (v > b) { b = v; q = f; } } return q ? { k: b, x: q.x, z: q.z, c: q } : null; }
}
const PAINTS = { liner: [[.03, .12, .34], [.45, .05, .06], [.05, .26, .24], [.55, .30, .03]], jet: [[.03, .06, .16], [.30, .04, .05], [.10, .11, .12]], prop: [[.55, .04, .03], [.03, .10, .32], [.62, .42, .03]], heli: [[.42, .03, .03], [.02, .05, .16]] };
