// Where the map ends on dry land the streets are closed for construction (data/*/edges.json lists the stretches):
// green plywood hoarding from river to river, with barricades where a road runs into it. City.push() and City.ray() do the stopping.
import * as THREE from 'three';
import { Kit, kitMaterial, blocks } from './build.js';
import { lit } from './light.js';
import { G, key } from './g.js';
import { LINE, TALL, GAP } from './city.js';

const SHEET = 1.22, N = 8;                                   // one sheet of plywood; the picture shows eight side by side
const noise = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Eight sheets of painted plywood: seams, screws, rain streaks, a stencil, permits, a window to look through. */
function boards() {
  const w = 256, h = 512, c = document.createElement('canvas'); c.width = w * N; c.height = h; const g = c.getContext('2d'); let k = 0; const r = () => noise(++k);
  for (let i = 0; i < N; i++) {
    const x = i * w, l = 25 + r() * 4; g.fillStyle = `hsl(${148 + r() * 7}, ${27 + r() * 5}%, ${l}%)`; g.fillRect(x, 0, w, h);
    for (let j = 0; j < 90; j++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,240' : '0,14,6'},${.012 + r() * .030})`; g.fillRect(x + r() * w, 0, 2 + r() * 12, h); }
    for (let j = 0; j < 9; j++) { const a = x + r() * w, t = 40 + r() * 120, q = g.createLinearGradient(0, 24, 0, 24 + t * 2); q.addColorStop(0, 'rgba(20,24,18,.22)'); q.addColorStop(1, 'rgba(20,24,18,0)'); g.fillStyle = q; g.fillRect(a, 24, 2 + r() * 5, t * 2); }
    if (r() < .4) { g.fillStyle = `hsla(150, 24%, ${l + 6}%, .55)`; g.fillRect(x + 30 + r() * 60, 150 + r() * 120, 60 + r() * 90, 50 + r() * 60); }        // painted over
    g.fillStyle = 'rgba(6,12,8,.75)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(210,230,210,.16)'; g.fillRect(x + 2, 0, 2, h);
    for (let y = 44; y < h; y += 74) for (const a of [9, w - 9]) { g.fillStyle = 'rgba(12,18,12,.6)'; g.beginPath(); g.arc(x + a, y, 2.4, 0, 7); g.fill(); }
  }
  const stencil = (i, y) => { const x = i * w + w / 2; g.save(); g.textAlign = 'center'; g.fillStyle = 'rgba(226,226,212,.84)'; ['POST', 'NO', 'BILLS'].forEach((t, j) => { g.font = '900 58px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; g.fillText(t, x, y + j * 56); }); g.fillStyle = 'hsl(150, 29%, 27%)'; for (let j = 0; j < 3; j++) for (const a of [-52, -17, 18, 52]) g.fillRect(x + a + (j === 1 ? 8 : 0), y - 48 + j * 56, 4, 52); g.restore(); };
  stencil(1, 190); stencil(5, 205);
  { // a diamond cut into the fence, with wire across it
    const x = 3 * w + w / 2, y = 190, a = 50; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = '#c9b88c'; g.fillRect(-a - 8, -a - 8, a * 2 + 16, a * 2 + 16); const q = g.createLinearGradient(-a, -a, a, a); q.addColorStop(0, '#8d99a2'); q.addColorStop(.55, '#5a5a52'); q.addColorStop(1, '#4a3a2a'); g.fillStyle = q; g.fillRect(-a, -a, a * 2, a * 2); g.strokeStyle = 'rgba(190,196,196,.55)'; g.lineWidth = 1.5; for (let j = -a; j <= a; j += 10) { g.beginPath(); g.moveTo(j, -a); g.lineTo(j, a); g.moveTo(-a, j); g.lineTo(a, j); g.stroke(); } g.restore();
  }
  { // permits in plastic sleeves
    const x = 6 * w + 36; [['#e9ecec', 0, 0], ['#dfe8d4', 66, 4], ['#d6e2ee', 132, -3], ['#f0e6c8', 30, 96]].forEach(([f, a, b]) => { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + a + 2, 150 + b + 3, 56, 78); g.fillStyle = f; g.fillRect(x + a, 150 + b, 56, 78); g.fillStyle = 'rgba(40,44,50,.75)'; g.fillRect(x + a + 6, 158 + b, 34, 6); g.fillStyle = 'rgba(40,44,50,.32)'; for (let y = 172; y < 220; y += 7) g.fillRect(x + a + 6, y + b, 28 + noise(y + a) * 16, 2.5); });
  }
  { // keep out
    const x = 7 * w + 58, y = 140; g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + 3, y + 4, 140, 100); g.fillStyle = '#eceae2'; g.fillRect(x, y, 140, 100); g.fillStyle = '#b3241c'; g.fillRect(x + 5, y + 5, 130, 34); g.textAlign = 'center'; g.fillStyle = '#f4f2ea'; g.font = '900 27px "Arial Narrow", Arial, sans-serif'; g.fillText('DANGER', x + 70, y + 32); g.fillStyle = '#1b1b1b'; g.font = '800 18px "Arial Narrow", Arial, sans-serif'; g.fillText('CONSTRUCTION', x + 70, y + 62); g.fillText('KEEP OUT', x + 70, y + 86);
  }
  const d = g.createLinearGradient(0, h - 120, 0, h); d.addColorStop(0, 'rgba(58,50,38,0)'); d.addColorStop(1, 'rgba(58,50,38,.62)'); g.fillStyle = d; g.fillRect(0, h - 120, c.width, 120);
  g.fillStyle = '#8b7a58'; g.fillRect(0, 0, c.width, 20); g.fillStyle = 'rgba(40,30,16,.35)'; for (let i = 0; i < 60; i++) g.fillRect(noise(i + 900) * c.width, 3 + noise(i + 500) * 14, 40 + noise(i) * 160, 1.2); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 20, c.width, 5);     // the rail along the top
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
export function closedSign() { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#e9e9e4'; g.fillRect(0, 0, 256, 160); g.strokeStyle = '#16181a'; g.lineWidth = 5; g.strokeRect(9, 9, 238, 142); g.fillStyle = '#16181a'; g.textAlign = 'center'; g.font = '800 62px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; g.fillText('ROAD', 128, 74, 210); g.fillText('CLOSED', 128, 134, 210); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

/** One striped barricade, 1.8 m wide, facing +z. */
export function barricade(K) {
  for (const x of [-.8, .8]) { K.paint(0xb9bab4, .6, .2).bar(x, 0, .24, x, 1.05, .02, .022, 5).bar(x, 0, -.24, x, 1.05, -.02, .022, 5); }
  for (const [y, z] of [[.72, .10], [.34, .19]]) { K.paint(0xe8e6de, .55).box(1.8, .2, .022, 0, y, z); K.paint(0xd9561a, .5); for (let i = 0; i < 6; i++) { const a = -.88 + i * .3; K.quad([a, y, z + .0125], [a + .15, y, z + .0125], [a + .30, y + .2, z + .0125], [a + .15, y + .2, z + .0125]); } }
  for (const x of [-.8, .8]) { K.paint(0x2a2c2e, .6).box(.10, .13, .07, x, 1.03, 0); K.paint(0xffa21a, .3, 0, -5).push(x, 1.23, 0, Math.PI / 2); K.cyl(.075, .075, .05, 10, 0, -.025); K.pop(); }
}

export class Limits {
  constructor(view, city) {
    const P = [], U = [], I = [], Q = [], root = new THREE.Group(); let o = 0; this.t = 0;
    const quad = (a, b, c, d, n, uv) => { for (const p of [a, b, c, d]) { P.push(...p); Q.push(...n); } U.push(...uv); I.push(o, o + 1, o + 2, o, o + 2, o + 3); o += 4; };
    const run = (ax, az, dx, dz, len) => { // seen from the city, the run goes from left to right; n points at the viewer
      const nx = -dz, nz = dx; for (let i = 0; i < Math.floor(len / SHEET); i++) {
        const s0 = i * SHEET, s1 = s0 + SHEET, X = (s) => ax + dx * s, Z = (s) => az + dz * s, m = city.terrain(X(s0 + .6), Z(s0 + .6)), y0 = Math.min(city.terrain(X(s0), Z(s0)), city.terrain(X(s1), Z(s1))) - .2, y1 = m + TALL + (noise(i + ax) - .5) * .03, u0 = i % N / N + .0006, u1 = u0 + 1 / N - .0012, v = (y) => (y - y1 + TALL) / TALL;
        quad([X(s0), y0, Z(s0)], [X(s1), y0, Z(s1)], [X(s1), y1, Z(s1)], [X(s0), y1, Z(s0)], [nx, 0, nz], [u0, v(y0), u1, v(y0), u1, .999, u0, .999]);
        const b = (s, k) => [X(s) - nx * k, y1, Z(s) - nz * k]; quad(b(s0, 0), b(s1, 0), b(s1, .09), b(s0, .09), [0, 1, 0], [u0, .975, u1, .975, u1, .99, u0, .99]);
      }
    };
    const SIDES = (R) => ({ n: { o: [0, R.z0 + LINE], d: [1, 0] }, s: { o: [0, R.z1 - LINE], d: [-1, 0] }, e: { o: [R.x1 - LINE, 0], d: [0, 1] }, w: { o: [R.x0 + LINE, 0], d: [0, -1] } });     // d: from left to right as seen from inside
    for (const R of city.regions) for (const [k, q] of Object.entries(SIDES(R))) for (const [a, b] of R.edges[k].land) { const [dx, dz] = q.d, s = dx + dz > 0 ? a : b; run(dx ? s : q.o[0], dx ? q.o[1] : s, dx, dz, b - a); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1));
    const wood = lit(new THREE.MeshStandardMaterial({ map: boards(), roughness: .8 }), null, 'hoard'); root.add(blocks(g, 256, (q) => { const m = new THREE.Mesh(q, wood); m.castShadow = true; m.renderOrder = 8; return m; }));
    const K = new Kit(), S = { p: [], n: [], u: [], i: [] }; for (const R of city.regions) for (const [k, q] of Object.entries(SIDES(R))) for (const [a, b] of R.edges[k].roads) {
      const [dx, dz] = q.d, nx = -dz, nz = dx, turn = Math.atan2(nx, nz), n = Math.min(14, Math.max(1, Math.floor((b - a - .6) / 2.15))), mid = n >> 1, c = (a + b) / 2; for (let i = 0; i < n; i++) {
        const s = c + (i - (n - 1) / 2) * 2.15, off = .62 + noise(s) * .14, X = (dx ? s : q.o[0]) + nx * off, Z = (dx ? q.o[1] : s) + nz * off, y = city.terrain(X, Z); K.push(X, y, Z, 0, turn + (noise(s + 3) - .5) * .22); barricade(K); K.pop();
        if (i === mid) { const e = S.p.length / 3, v = (u, h, f) => S.p.push(X + dx * u + nx * f, y + h, Z + dz * u + nz * f); v(-.61, 1, .3); v(.61, 1, .3); v(.61, 1.76, .28); v(-.61, 1.76, .28); for (let j = 0; j < 4; j++) S.n.push(nx, 0, nz); S.u.push(0, 0, 1, 0, 1, 1, 0, 1); S.i.push(e, e + 1, e + 2, e, e + 2, e + 3); }
      }
    }
    const kit = kitMaterial(); root.add(blocks(K.geometry(), 256, (q) => { const m = new THREE.Mesh(q, kit); m.castShadow = true; m.renderOrder = 10; return m; }));
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(S.n, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(S.u, 2)); sg.setIndex(new THREE.BufferAttribute(new Uint32Array(S.i), 1)); root.add(new THREE.Mesh(sg, lit(new THREE.MeshStandardMaterial({ map: closedSign(), roughness: .45, side: THREE.DoubleSide }), null, 'hoard2')));
    view.scene.add(root); this.root = root;
  }
  /** Say why you are not getting any further. */
  update(dt) {
    this.t -= dt; if (this.t > 0 || G.mode !== 'play' || !key.size) return; const P = G.player, C = G.city, r = LINE + GAP + (P.car ? P.car.hl + .7 : .8);
const R = C.at(P.x); if (P.y > 40 || C.outside(P.x, P.z)) return; for (const [k, d, v] of [['n', P.z - R.z0, P.x], ['s', R.z1 - P.z, P.x], ['e', R.x1 - P.x, P.z], ['w', P.x - R.x0, P.z]]) if (d < r && R.edges[k].land.some(([a, b]) => v > a - 6 && v < b + 6)) { this.t = 40; G.ui.notice(k === 'n' && !R.i ? 'Closed for construction. Uptown will have to wait.' : 'Closed for construction. This is as far as the streets go.'); return; }
  }
}
