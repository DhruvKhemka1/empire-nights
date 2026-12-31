// Street trees in four habits, from the species the city actually planted. Each is a trunk, limbs, and sprigs of leaves
// gathered in clumps at the limb ends, so there is sky between them; light comes through the leaves as well as off them.
import * as THREE from 'three';
import { lit } from './light.js';
import { Kit } from './build.js';
import { picture } from './art.js';
import { hash } from './core.js';

const TAU = Math.PI * 2;

/** Four sprigs. Red: light and shade on the leaf. Green: how early this leaf turns. Blue: wood. */
function leafDrawing() {
  const N = 1024, H = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const shape = [
    (r) => { g.moveTo(0, -r); g.quadraticCurveTo(r * .42, 0, 0, r); g.quadraticCurveTo(-r * .42, 0, 0, -r); },                                                        // locust leaflet
    (r) => { g.moveTo(0, -r); g.bezierCurveTo(r * .30, -r * .72, r * .86, -r * .30, r * .60, r * .42); g.quadraticCurveTo(r * .36, r * .88, 0, r * .84); g.quadraticCurveTo(-r * .36, r * .88, -r * .60, r * .42); g.bezierCurveTo(-r * .86, -r * .30, -r * .30, -r * .72, 0, -r); },   // pear, linden
    (r) => { g.moveTo(0, r); g.quadraticCurveTo(r * .18, r * .1, r * .98, -r * .35); g.quadraticCurveTo(r * .62, -r * .86, r * .12, -r * .82); g.lineTo(0, -r * .45); g.lineTo(-r * .12, -r * .82); g.quadraticCurveTo(-r * .62, -r * .86, -r * .98, -r * .35); g.quadraticCurveTo(-r * .18, r * .1, 0, r); }, // ginkgo fan
    (r) => { const P = [[0, -1], [.20, -.52], [.62, -.72], [.55, -.28], [1, -.05], [.56, .16], [.60, .52], [.22, .46], [0, .72]]; g.moveTo(0, -r); for (const [x, y] of P.slice(1)) g.lineTo(x * r, y * r); for (const [x, y] of P.slice(1, -1).reverse()) g.lineTo(-x * r, y * r); g.closePath(); }, // plane
  ];
  const leaf = (q, x, y, r, a, l, h) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${l | 0},${h | 0},0)`; g.beginPath(); shape[q](r); g.fill(); g.save(); g.clip(); g.fillStyle = `rgba(${l * .66 | 0},${h | 0},0,.72)`; g.fillRect(0, -r, r, r * 2); g.restore(); if (r > 10) { g.strokeStyle = `rgba(${Math.min(255, l * 1.28) | 0},${h | 0},0,.8)`; g.lineWidth = r * .07; g.beginPath(); g.moveTo(0, -r * .85); g.lineTo(0, r); g.stroke(); } g.restore(); };
  const R = [11, 24, 23, 34], COUNT = [15, 9, 9, 6], SHOOTS = [15, 13, 13, 10];
  for (let q = 0; q < 4; q++) {
    const ox = q % 2 * H, oy = (q >> 1) * H, h = (i, j = 0) => hash(i * 7 + q * 131, j, 11); g.save(); g.beginPath(); g.rect(ox + 3, oy + 3, H - 6, H - 6); g.clip(); g.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < SHOOTS[q]; i++) { // shoots fan out from the foot of the card; the ones behind are in shade
      const k = i + pass * 40, t = .10 + .82 * (i / SHOOTS[q]), sx = ox + H / 2 + (h(k, 1) - .5) * 34, sy = oy + H - 8 - t * H * .60, side = i % 2 ? 1 : -1, a = side * (1.25 - t * .95 + (h(k, 2) - .5) * .7), len = H * (.24 + .24 * h(k, 3)) * (1.15 - t * .35), n = COUNT[q];
      const ex = sx + Math.sin(a) * len, ey = sy - Math.cos(a) * len, mx = (sx + ex) / 2 + (h(k, 4) - .5) * 30, my = (sy + ey) / 2 + len * .10; g.strokeStyle = 'rgb(70,0,255)'; g.lineWidth = q ? 3.2 : 2.2; g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
      for (let j = 0; j <= n; j++) { const u = j / n, v = 1 - u, x = v * v * sx + 2 * v * u * mx + u * u * ex, y = v * v * sy + 2 * v * u * my + u * u * ey, dir = Math.atan2(2 * v * (mx - sx) + 2 * u * (ex - mx), -(2 * v * (my - sy) + 2 * u * (ey - my))); for (const s of q === 0 ? [-1, 1] : [j % 2 ? 1 : -1]) { const r = R[q] * (.72 + .5 * h(k * 31 + j, 5 + s)), b = dir + s * (j === n ? .1 : 1.05) + (h(k * 17 + j, 6) - .5) * .6, l = (pass ? 158 : 78) + h(k * 13 + j, 7) * (pass ? 97 : 62), hu = 255 * Math.pow(h(k * 3 + (j >> 2), 8), .8) * (.8 + .2 * h(k + j, 9)); leaf(q, x + Math.sin(b) * r * .9, y - Math.cos(b) * r * .9, r, b, l, hu); } }
    }
    g.strokeStyle = 'rgb(62,0,255)'; g.lineWidth = 5; g.beginPath(); g.moveTo(ox + H / 2, oy + H); g.quadraticCurveTo(ox + H / 2 + 14, oy + H * .6, ox + H / 2 - 6, oy + H * .34); g.stroke(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

// trunk height, crown centre, crown radii, clumps, clump radius, texture quarter, sprig size
const HABIT = [
  { th: 3.0, cy: 6.7, rx: 3.5, ry: 2.8, cl: 19, cr: 1.15, q: 0, s: 1.60, lean: .30 },   // honey locust: open and flat-topped
  { th: 2.5, cy: 6.1, rx: 2.35, ry: 3.5, cl: 20, cr: 1.02, q: 1, s: 1.32, lean: .12 },  // pear, linden: a tight egg
  { th: 2.6, cy: 6.6, rx: 1.95, ry: 3.9, cl: 18, cr: .95, q: 2, s: 1.30, lean: .08 },   // ginkgo, pin oak: a spire
  { th: 3.5, cy: 7.4, rx: 4.0, ry: 3.4, cl: 23, cr: 1.32, q: 3, s: 1.72, lean: .22 },   // plane, zelkova: broad
];

/** lod 0: right beside you; 1: across the street; 2: down the avenue. */
function build(h, lod, seed) {
  const p = [], n = [], uv = [], k = [], id = [], V = (x, y, z) => new THREE.Vector3(x, y, z), R = (i, j = 0) => hash(seed * 17 + i, j, 3);
  const limb = (P, r, seg) => { // a tapering round limb through points P with radii r
    const o = p.length / 3; let N = V(1, 0, .01); P.forEach((c, i) => { const t = V(0, 0, 0).subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize(), B = V(0, 0, 0).crossVectors(t, N).normalize(); N = V(0, 0, 0).crossVectors(B, t).normalize(); for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, x = N.x * Math.cos(a) + B.x * Math.sin(a), y = N.y * Math.cos(a) + B.y * Math.sin(a), z = N.z * Math.cos(a) + B.z * Math.sin(a); p.push(c.x + x * r[i], c.y + y * r[i], c.z + z * r[i]); n.push(x, y, z); uv.push(j / seg, c.y); k.push(0, r[i]); } });
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < seg; j++) { const a = o + i * (seg + 1) + j, b = a + seg + 1; id.push(a, a + 1, b, b, a + 1, b + 1); }
  };
  const lx = (R(1) - .5) * h.lean * 2, lz = (R(2) - .5) * h.lean * 2, fork = V(lx, h.th, lz), head = V(lx * 1.6, h.cy + h.ry * .45, lz * 1.6);
  if (lod < 2) limb([V(0, -.15, 0), V(lx * .1, .22, lz * .1), V(lx * .4, h.th * .5, lz * .4), fork, V(lx * 1.3, (h.th + h.cy) / 2, lz * 1.3), head], [.30, .175, .15, .135, .085, .025], lod ? 5 : 9); else limb([V(0, -.1, 0), fork, V(lx, h.cy, lz)], [.19, .13, .05], 4);
  const C = []; for (let i = 0; i < h.cl; i++) { const inner = i >= h.cl - 3, y = 1 - 1.78 * (i + .5) / (h.cl - 3), rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + R(i, 7) * .9, f = inner ? .30 : .62 + .34 * R(i, 8); C.push(inner ? V(Math.cos(a) * h.rx * f, h.cy + (R(i, 9) - .5) * h.ry * .9, Math.sin(a) * h.rx * f) : V(Math.cos(a) * rr * h.rx * f, h.cy + y * h.ry * f, Math.sin(a) * rr * h.rx * f)); }
  C.forEach((c, i) => { if (lod === 2 || (lod === 1 && i % 3)) return; const t = .05 + .75 * Math.max(0, Math.min(1, (c.y - h.th) / (h.ry * 1.6))), a = V(0, 0, 0).lerpVectors(fork, head, t), m = V(0, 0, 0).lerpVectors(a, c, .52); m.y += (c.y - a.y) * .12 + .22; limb([a, m, c], [.062 * (1.25 - t), .040, .014], lod ? 3 : 5); });
  const per = [17, 5, 1][lod], S = h.s * [.92, 1.5, 2.75][lod], qx = h.q % 2 * .5, qy = .5 - (h.q >> 1) * .5;
  C.forEach((c, i) => { for (let j = 0; j < per; j++) {
    const z0 = i * 40 + j, y = 1 - 2 * R(z0, 20), rr = Math.sqrt(1 - y * y), a = R(z0, 21) * TAU, d = V(Math.cos(a) * rr, y * .85 + .1, Math.sin(a) * rr), out = V(c.x / h.rx, (c.y - h.cy) / h.ry + .12, c.z / h.rx), crown = out.clone().normalize();
    const up = d.clone().multiplyScalar(lod === 2 ? .35 : .55).addScaledVector(out, .85).add(V((R(z0, 28) - .5) * 1.1, (R(z0, 29) - .5) * .9 + .12, (R(z0, 30) - .5) * 1.1)).normalize(), side = V(R(z0, 22) - .5, R(z0, 23) - .5, R(z0, 24) - .5).cross(up).normalize(), s = S * (.78 + .44 * R(z0, 25)), foot = c.clone().addScaledVector(d, h.cr * (.10 + .95 * Math.sqrt(R(z0, 26))) * (lod === 2 ? .4 : 1)).addScaledVector(up, lod === 2 ? -s * .5 : -s * .42), o = p.length / 3, rnd = R(z0, 27), face = V(0, 0, 0).crossVectors(side, up); if (face.dot(crown) < 0) face.negate();
    for (const [x, v] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { const q = foot.clone().addScaledVector(side, x * s).addScaledVector(up, v * s); if (v) q.y -= s * .07; p.push(q.x, q.y, q.z); const m = V((q.x - c.x) / h.cr, (q.y - c.y) / h.cr, (q.z - c.z) / h.cr).normalize().multiplyScalar(.75).addScaledVector(crown, .62).addScaledVector(face, .55).normalize(); n.push(m.x, m.y, m.z); uv.push(qx + .004 + (x + .5) * .492, qy + .004 + v * .492);
      const deep = Math.min(1, Math.hypot(q.x / h.rx, (q.y - h.cy) / h.ry, q.z / h.rx)); k.push(Math.max(.12, .22 + .78 * deep * (.72 + .28 * Math.min(1, (q.y - h.cy) / h.ry + .7))), rnd); } id.push(o, o + 1, o + 2, o, o + 2, o + 3);
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 2)); g.setIndex(id); return g;
}
export function treeModels() { return HABIT.map((h, i) => [0, 1, 2].map((l) => build(h, l, i + 1))); }

export function treeMaterial(noise) {
  const m = new THREE.MeshStandardMaterial({ map: picture('leaves', leafDrawing), side: THREE.DoubleSide, roughness: .6 });
  return lit(m, (s) => {
    s.uniforms.tN = { value: noise };
    s.vertexShader = 'attribute vec2 aK; attribute vec4 aTint; varying vec2 vK; varying vec4 vT; varying float vH; varying float instanceBase; uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vK = aK; vT = aTint; instanceBase = instanceMatrix[3].y; vH = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z; { vec3 o = instanceMatrix[3].xyz; float w = smoothstep(2.0, 8.0, position.y), l = aK.x > 0.0 ? w : 0.35 * w, g = 0.75 + 0.5 * sin(uTime * 0.23 + o.x * 0.013 + o.z * 0.017); transformed.x += (sin(uTime * 1.3 + o.x * 0.7 + position.y * 0.6) * 0.055 * l + sin(uTime * 3.7 + aK.y * 40.0) * 0.022 * (aK.x > 0.0 ? w : 0.0)) * g; transformed.z += (cos(uTime * 1.1 + o.z * 0.5 + position.y * 0.5) * 0.05 * l + cos(uTime * 3.1 + aK.y * 61.0) * 0.018 * (aK.x > 0.0 ? w : 0.0)) * g; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vK; varying vec4 vT; varying float vH; varying float instanceBase; uniform sampler2D tN;\n#define LEAF vK.x')
      .replace('#include <map_fragment>', `
      if (vK.x > 0.01) {
        vec4 t = texture2D(map, vMapUv); vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv); float lod = max(0.5 * log2(max(dot(dx, dx), dot(dy, dy)) * 1048576.0) + uBias, 0.0);
        if (t.a * (1.0 + lod * 0.30) < 0.30 + 0.36 * ign_(gl_FragCoord.xy)) discard;                              // the edge is dithered over time, which the picture then smooths
        t.rgb /= max(t.a, 0.2) * step(t.a, 0.999) + step(0.999, t.a); float pal = floor(vT.a), tu = fract(vT.a);
        vec3 au = pal < 0.5 ? vec3(0.400, 0.255, 0.022) : pal < 1.5 ? vec3(0.235, 0.120, 0.026) : vec3(0.215, 0.062, 0.020); au = mix(vec3(0.190, 0.150, 0.026), au, smoothstep(0.22, 0.62, tu));      // olive and bronze first, the full colour only on trees that are far along
        vec3 c = mix(vT.rgb, au, smoothstep(-0.26, 0.26, tu * 1.18 - t.g * 0.38 - fract(vK.y * 7.3) * 0.55 - 0.05));
        c *= (0.34 + 0.92 * t.r) * (0.86 + 0.28 * fract(vK.y * 13.7)); if (t.b > 0.5) c = vec3(0.050, 0.038, 0.026); diffuseColor.rgb = c * (0.42 + 0.58 * vK.x); diffuseColor.a = 1.0;
      } else {
        float r = max(vK.y, 0.02), a = vMapUv.x * 6.2831853; float up = vWPos.y - instanceBase; vec2 q = vec2(vMapUv.x, up * 0.23 + vH); vec4 z = texture2D(tN, vec2(q.x * 3.0, q.y * 1.1)), y = texture2D(tN, q + 0.3), z2 = texture2D(tN, vec2(q.x * 9.0, q.y * 2.6) + 0.7);
        vec3 c = mix(vec3(0.055, 0.044, 0.034), vec3(0.135, 0.115, 0.092), smoothstep(0.30, 0.72, z.a * 0.35 + z.b * 0.3 + z2.b * 0.38)); c *= 1.0 - 0.55 * smoothstep(0.16, 0.0, abs(z.b * 0.7 + z2.b * 0.3 - 0.46)) ; c *= mix(0.62, 1.0, smoothstep(0.0, 0.5, up)); if (vT.a >= 1.0 && vT.a < 2.0) c = mix(c, vec3(0.225, 0.215, 0.165), smoothstep(0.50, 0.56, y.b * 0.6 + y.g * 0.4 + (z2.b - 0.5) * 0.10) * 0.85); if (vT.a >= 1.0 && vT.a < 2.0) c = mix(c, vec3(0.15, 0.165, 0.10), smoothstep(0.55, 0.60, z.g * 0.6 + y.r * 0.4) * 0.6); diffuseColor.rgb = c; diffuseColor.a = 1.0;
      }`)
      .replace('#include <alphatest_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vK.x > 0.01 ? 0.52 : 0.92; roughnessFactor *= 1.0 - 0.35 * uWet;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n if (vK.x > 0.01) { material.specularColor *= 0.30; material.roughness = max(material.roughness, 0.6); }')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  }, 'tree');
}
// shadows need the leaf shapes too
export function treeShadow(m) { const d = new THREE.MeshDepthMaterial({ map: m.map, alphaTest: .40, side: THREE.DoubleSide }); d.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec2 aK; varying float vKx;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKx = aK.x;'); s.fragmentShader = 'varying float vKx;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', 'if (vKx > 0.01 && diffuseColor.a < 0.40) discard;'); }; return d; }

/** Early October: green on the whole, locusts and ginkgos going gold, a few pears red. The last number is palette + how far along. */
export function leafColour(habit, h) {
  const r = hash(h, 1), v = .82 + .36 * hash(h, 2), G = [[.115, .150, .022], [.044, .088, .018], [.088, .122, .020], [.066, .104, .022]][habit], turn = [.22 + .70 * r, .04 + .50 * r * r * r, .10 + .75 * r * r, .10 + .52 * r * r][habit], pal = [0, 2, hash(h, 3) < .6 ? 0 : 2, 1][habit];
  return [G[0] * v * 1.45, G[1] * v * 1.18, G[2] * v * .9, pal + Math.min(.97, turn)];
}

/** What is at the foot of a street tree: a cut in the pavement edged with setts, perhaps a low iron guard. Long side along the kerb (z). */
export function pitModel(guard) {
  const k = new Kit(), X = .66, Z = 1.0; k.paint(0x2b2019, .97).quad([-X, .012, Z], [X, .012, Z], [X, .012, -Z], [-X, .012, -Z]); for (let i = 0; i < 34; i++) { const a = hash(i, 1) * TAU, r = .15 + hash(i, 2) * .5, s = .02 + hash(i, 3) * .035; k.paint(hash(i, 4) < .5 ? 0x3a2c22 : 0x211812, .97).sphere(s, Math.cos(a) * r, .012, Math.sin(a) * r * 1.4, 5, 3, .6); }
  const st = (x, z, w, d, i) => { const g = 82 + hash(i, 9) * 46 | 0; k.paint((g << 16) | (g << 8) | (g - 6), .88).box(w - .012, .045 + hash(i, 8) * .012, d - .012, x, -.01, z, 'd'); };
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) st(s * (X + .05), -Z + .05 + i * .1, .1, .1, i * 3 + s); for (let i = 0; i < 15; i++) for (const s of [-1, 1]) st(-X - .05 + i * .1, s * (Z + .05), .1, .1, 90 + i * 3 + s);
  if (guard) { k.paint(0x17191a, .5, .5); const H = .42; for (const s of [-1, 1]) { k.bar(-X, H, s * Z, X, H, s * Z, .013, 4).bar(-X, .1, s * Z, X, .1, s * Z, .010, 4); for (let i = 0; i <= 8; i++) k.bar(-X + i * X / 4, .0, s * Z, -X + i * X / 4, H + (i % 2 ? 0 : .06), s * Z, .008, 4); } k.bar(X, H, -Z, X, H, Z, .013, 4).bar(X, .1, -Z, X, .1, Z, .010, 4); for (let i = 0; i <= 12; i++) k.bar(X, 0, -Z + i * Z / 6, X, H + (i % 2 ? 0 : .06), -Z + i * Z / 6, .008, 4); for (const x of [-X, X]) for (const z of [-Z, Z]) k.sphere(.028, x, H + .06, z, 6, 4); }
  else { k.paint(0x35502a, .9); for (let i = 0; i < 16; i++) { const a = hash(i, 21) * TAU, r = .25 + hash(i, 22) * .35, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.35, h = .10 + .12 * hash(i, 23), b = a + 1.2; k.quad([x - Math.cos(b) * .05, .01, z - Math.sin(b) * .05], [x + Math.cos(b) * .05, .01, z + Math.sin(b) * .05], [x + Math.cos(b) * .02 + .03, h, z + Math.sin(b) * .02], [x - Math.cos(b) * .02 + .03, h, z - Math.sin(b) * .02], true); } }
  return k;
}
/** A scatter of fallen leaves; tinted per tree. */
export function fallenLeaves() {
  const k = new Kit(); for (let i = 0; i < 64; i++) { const a = hash(i, 31) * TAU, r = Math.pow(hash(i, 32), .7) * 2.7, x = Math.cos(a) * r, z = Math.sin(a) * r, s = .030 + .026 * hash(i, 33), b = hash(i, 34) * TAU, c = Math.cos(b) * s, d = Math.sin(b) * s, y = .012 + .010 * hash(i, 35), t = .018 * hash(i, 36), v = .55 + .75 * hash(i, 37), col = hash(i, 38); k.paint(0xffffff, .8, 0, 0, 1); k.col = [v, v * (col < .3 ? 1.35 : 1), v]; k.quad([x - c * 1.25, y, z - d * 1.25], [x + d * .8, y + t, z - c * .8], [x + c * 1.25, y + t * .4, z + d * 1.25], [x - d * .8, y + t * .7, z + c * .8], true); }
  return k;
}
