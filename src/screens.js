// The big electric corner: walls of moving light around Times Square. Every advert is invented and drawn right here.
// Nothing exists until you get close; the pictures are painted on the way in and thrown away again once you leave.
import { picture } from './art.js';
import * as THREE from 'three';
import { lit, U } from './light.js';
import { hash, clamp, bus } from './core.js';
import { Pool } from './build.js';
import { WN } from './walls.js';

const A = [172, -2572], B = [370, -3046], LEN = Math.hypot(B[0] - A[0], B[1] - A[1]), DX = (B[0] - A[0]) / LEN, DZ = (B[1] - A[1]) / LEN;
/** Metres from the middle of the square. */
export function toSquare(x, z) { const s = clamp((x - A[0]) * DX + (z - A[1]) * DZ, 0, LEN); return Math.hypot(x - A[0] - DX * s, z - A[1] - DZ * s); }

const sans = '"Avenir Next", "Helvetica Neue", Arial, sans-serif', serif = 'Didot, "Bodoni 72", Georgia, serif', heavy = '"Arial Black", "Avenir Next", "Helvetica Neue", Arial, sans-serif';
const grad = (g, x0, y0, x1, y1, ...s) => { const q = g.createLinearGradient(x0, y0, x1, y1); s.forEach(([t, c]) => q.addColorStop(t, c)); return q; };
const glow = (g, x, y, r, ...s) => { const q = g.createRadialGradient(x, y, 0, x, y, r); s.forEach(([t, c]) => q.addColorStop(t, c)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
const text = (g, t, x, y, font, fill, space = 0, max = 0) => { g.font = font; g.fillStyle = fill; g.textBaseline = 'alphabetic'; const ch = [...t], w = ch.map((c) => g.measureText(c).width + space), W = w.reduce((a, b) => a + b, -space), k = max && W > max ? max / W : 1; g.save(); g.translate(x, y); g.scale(k, 1); let u = -W / 2; g.textAlign = 'left'; ch.forEach((c, i) => { g.fillText(c, u, 0); u += w[i]; }); g.restore(); };

const TALL = [ // 512 x 1024
  (g, W, H) => { // perfume
    g.fillStyle = grad(g, 0, 0, W, H, [0, '#3a0b3f'], [.55, '#a61e5b'], [1, '#ff9c6b']); g.fillRect(0, 0, W, H); glow(g, W * .55, H * .50, 460, [0, 'rgba(255,214,150,.75)'], [1, 'rgba(255,120,90,0)']);
    for (let i = 0; i < 9; i++) { g.save(); g.translate(W * (.1 + .1 * i), H * .84 + 34 * Math.sin(i * 2.1)); g.rotate(-1.3 + i * .32); g.fillStyle = `rgba(${40 + i * 9},8,${50 + i * 4},.72)`; g.beginPath(); g.ellipse(0, -120, 34, 150, 0, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = grad(g, 150, 0, 362, 0, [0, '#7a2f1a'], [.18, '#ffcf86'], [.42, '#f2934a'], [.72, '#ffdca2'], [1, '#6e2413']); g.beginPath(); g.moveTo(176, 440); g.quadraticCurveTo(136, 560, 168, 690); g.quadraticCurveTo(256, 736, 344, 690); g.quadraticCurveTo(376, 560, 336, 440); g.quadraticCurveTo(256, 408, 176, 440); g.fill(); g.fillStyle = 'rgba(255,250,235,.55)'; g.fillRect(190, 466, 14, 190); g.fillStyle = grad(g, 214, 0, 298, 0, [0, '#4a3b16'], [.4, '#f7e3a3'], [1, '#6d551c']); g.fillRect(226, 366, 60, 54); g.beginPath(); g.arc(256, 336, 46, 0, 7); g.fill();
    text(g, 'Oleandra', W / 2, 196, `italic 400 118px ${serif}`, '#fff3e2', 0, 452); text(g, 'WEAR THE WEATHER', W / 2, 246, `500 25px ${sans}`, '#ffe2c8', 8, 420);
  },
  (g, W, H) => { // a musical
    g.fillStyle = '#07060b'; g.fillRect(0, 0, W, H); glow(g, 256, 420, 520, [0, 'rgba(255,196,96,.95)'], [.12, 'rgba(226,120,40,.6)'], [.5, 'rgba(96,24,40,.35)'], [1, 'rgba(7,6,11,0)']);
    for (let i = 0; i < 13; i++) { const x = (i - 6) * 48 + 256; g.fillStyle = grad(g, x - 24, 0, x + 24, 0, [0, '#23030a'], [.5, i % 2 ? '#8b1220' : '#a01a26'], [1, '#22030a']); const open = 150 - Math.abs(i - 6) * 26; if (Math.abs(i - 6) > 2) g.fillRect(x - 25, 0, 50, 860 - Math.max(0, open)); }
    g.strokeStyle = '#17120d'; g.lineWidth = 9; g.beginPath(); g.moveTo(256, 460); g.lineTo(256, 812); g.moveTo(196, 830); g.lineTo(256, 800); g.lineTo(316, 830); g.stroke(); g.fillStyle = '#fff8dd'; g.beginPath(); g.arc(256, 416, 36, 0, 7); g.fill(); glow(g, 256, 416, 150, [0, 'rgba(255,246,205,1)'], [.3, 'rgba(255,214,120,.6)'], [1, 'rgba(255,170,60,0)']);
    text(g, 'THE', 256, 118, `500 40px ${serif}`, '#ffe9bd', 14); text(g, 'GHOST LIGHT', 256, 204, `700 88px ${serif}`, '#ffe9bd', 2, 470); text(g, 'A NEW MUSICAL', 256, 900, `600 34px ${sans}`, '#fff', 9, 430); text(g, 'NOW AT THE ORPHEON', 256, 952, `500 24px ${sans}`, '#ffcf7d', 6, 430); text(g, '“I forgot to breathe.”', 256, 994, `italic 400 26px ${serif}`, '#ead9c0', 0, 430);
  },
  (g, W, H) => { // a soda
    g.save(); g.translate(256, 560); for (let i = 0; i < 28; i++) { g.fillStyle = i % 2 ? '#ffd21f' : '#ff4a1c'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 900, i / 28 * 6.2832, (i + 1) / 28 * 6.2832); g.fill(); } g.restore(); glow(g, 256, 560, 420, [0, 'rgba(255,255,255,.9)'], [1, 'rgba(255,220,60,0)']);
    g.save(); g.translate(256, 590); g.rotate(-.13); g.fillStyle = grad(g, -118, 0, 118, 0, [0, '#07505f'], [.16, '#37e0d3'], [.36, '#eafffb'], [.5, '#19bdb5'], [.86, '#0b7f8c'], [1, '#053d49']); g.beginPath(); g.moveTo(-98, -250); g.lineTo(98, -250); g.lineTo(118, -212); g.lineTo(118, 214); g.lineTo(96, 256); g.lineTo(-96, 256); g.lineTo(-118, 214); g.lineTo(-118, -212); g.closePath(); g.fill(); g.fillStyle = grad(g, -98, 0, 98, 0, [0, '#777'], [.4, '#fff'], [1, '#666']); g.fillRect(-98, -262, 196, 16); g.fillRect(-94, 250, 188, 14);
    g.save(); g.rotate(-Math.PI / 2); text(g, 'ZIPPLE', 0, 40, `900 124px ${heavy}`, '#ff2f55', -4, 420); g.restore(); for (let i = 0; i < 34; i++) { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc((hash(i, 1) - .5) * 210, (hash(i, 2) - .5) * 440, 2 + hash(i, 3) * 6, 0, 7); g.fill(); } g.restore();
    text(g, 'LOUD', 256, 190, `900 176px ${heavy}`, '#10151f', -6, 470); text(g, 'ON PURPOSE', 256, 262, `900 62px ${heavy}`, '#10151f', 0, 460); text(g, 'CHERRY · LIME · STATIC', 256, 974, `800 32px ${sans}`, '#10151f', 3, 460);
  },
  (g, W, H) => { // a fashion house
    g.fillStyle = grad(g, 0, 0, 0, H, [0, '#dfe7ea'], [.6, '#aebfc7'], [1, '#5d747f']); g.fillRect(0, 0, W, H); g.fillStyle = '#e8412a'; g.beginPath(); g.arc(300, 420, 206, 0, 7); g.fill();
    g.fillStyle = '#12161b'; g.beginPath(); g.moveTo(60, 1024); g.bezierCurveTo(70, 800, 150, 742, 214, 716); g.lineTo(216, 640); g.bezierCurveTo(160, 600, 150, 520, 164, 452); g.bezierCurveTo(176, 400, 330, 392, 344, 452); g.bezierCurveTo(352, 500, 352, 520, 372, 556); g.bezierCurveTo(380, 572, 356, 578, 354, 590); g.bezierCurveTo(356, 640, 340, 660, 296, 656); g.lineTo(300, 716); g.bezierCurveTo(380, 744, 440, 800, 452, 1024); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(258, 436, 236, 38, -.10, 0, 7); g.fill(); g.beginPath(); g.moveTo(146, 440); g.bezierCurveTo(150, 330, 200, 300, 262, 312); g.bezierCurveTo(330, 298, 352, 350, 356, 424); g.closePath(); g.fill(); g.strokeStyle = '#e8412a'; g.lineWidth = 15; g.beginPath(); g.moveTo(148, 428); g.quadraticCurveTo(250, 402, 356, 412); g.stroke();
    text(g, 'ATELIER', 256, 118, `400 44px ${serif}`, '#12161b', 22, 430); text(g, 'VOSS', 256, 236, `400 142px ${serif}`, '#12161b', 16, 450); text(g, 'autumn, eventually', 256, 984, `italic 400 38px ${serif}`, '#f2ede2', 0, 430);
  },
];
const WIDE = [ // 1024 x 512
  (g, W, H) => { // a car
    g.fillStyle = grad(g, 0, 0, 0, H, [0, '#030611'], [.62, '#0c2447'], [.63, '#05080f'], [1, '#0b1424']); g.fillRect(0, 0, W, H); glow(g, 640, 316, 420, [0, 'rgba(96,170,255,.55)'], [1, 'rgba(20,60,140,0)']);
    const body = () => { g.beginPath(); g.moveTo(300, 352); g.bezierCurveTo(300, 306, 372, 292, 454, 282); g.bezierCurveTo(520, 214, 610, 196, 706, 200); g.bezierCurveTo(796, 204, 838, 250, 868, 270); g.bezierCurveTo(930, 278, 952, 306, 950, 352); g.closePath(); }; g.fillStyle = grad(g, 0, 196, 0, 352, [0, '#1d3a63'], [.5, '#0a1526'], [1, '#04070d']); body(); g.fill(); g.strokeStyle = '#bfe2ff'; g.lineWidth = 4; g.shadowColor = '#69b8ff'; g.shadowBlur = 24; body(); g.stroke(); g.beginPath(); g.moveTo(316, 318); g.lineTo(404, 310); g.stroke(); g.strokeStyle = '#ff3b30'; g.shadowColor = '#ff3b30'; g.beginPath(); g.moveTo(900, 300); g.lineTo(946, 306); g.stroke(); g.shadowBlur = 0;
    for (const x of [410, 838]) { g.fillStyle = '#05070b'; g.beginPath(); g.arc(x, 350, 44, 0, 7); g.fill(); g.strokeStyle = '#7fa9d6'; g.lineWidth = 5; g.beginPath(); g.arc(x, 350, 30, 0, 7); g.stroke(); } g.globalAlpha = .22; g.save(); g.translate(0, 744); g.scale(1, -1); g.strokeStyle = '#7cc4ff'; g.lineWidth = 6; body(); g.stroke(); g.restore(); g.globalAlpha = 1;
    text(g, 'HALCYON', 250, 128, `600 76px ${sans}`, '#eef7ff', 16, 420); text(g, 'quietly fast.', 206, 184, `300 42px ${sans}`, '#9fd0ff', 1, 420); text(g, 'ALL-ELECTRIC · FROM SPRING', 640, 462, `500 24px ${sans}`, '#9fb7d2', 7, 620);
  },
  (g, W, H) => { // an airline
    g.fillStyle = grad(g, 0, 0, 0, H, [0, '#152a6b'], [.42, '#e4577a'], [.72, '#ffb05c'], [1, '#ffe2a8']); g.fillRect(0, 0, W, H); glow(g, 740, 350, 300, [0, 'rgba(255,250,220,1)'], [.2, 'rgba(255,226,150,.7)'], [1, 'rgba(255,180,90,0)']);
    for (let i = 0; i < 46; i++) { const x = hash(i, 1) * W, y = 372 + hash(i, 2) * 150, r = 40 + hash(i, 3) * 90; g.fillStyle = `rgba(255,${206 + 40 * hash(i, 4) | 0},${190 + 40 * hash(i, 5) | 0},.30)`; g.beginPath(); g.ellipse(x, y, r * 1.8, r * .5, 0, 0, 7); g.fill(); }
    g.save(); g.translate(690, 214); g.rotate(-.16); g.fillStyle = '#fbfaf6'; g.beginPath(); g.moveTo(-190, 6); g.bezierCurveTo(-180, -16, 120, -26, 186, -4); g.bezierCurveTo(204, 4, 196, 16, 168, 20); g.lineTo(-150, 24); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-178, 4); g.lineTo(-222, -72); g.lineTo(-184, -72); g.lineTo(-128, -6); g.fill(); g.fillStyle = '#c9ced8'; g.beginPath(); g.moveTo(20, 8); g.lineTo(-90, 120); g.lineTo(-44, 120); g.lineTo(88, 10); g.fill(); g.fillStyle = '#1f4fd8'; g.beginPath(); g.moveTo(-196, -30); g.lineTo(-222, -72); g.lineTo(-184, -72); g.lineTo(-152, -30); g.fill(); for (let i = 0; i < 17; i++) g.fillRect(-104 + i * 15, -4, 6, 7); g.restore();
    text(g, 'BLUEFIN AIR', 262, 120, `800 60px ${sans}`, '#fff', 3, 440); text(g, '41 cities.', 170, 206, `300 50px ${sans}`, '#fff', 0, 420); text(g, 'One of them is yours.', 252, 262, `300 42px ${sans}`, '#fff', 0, 420);
  },
  (g, W, H) => { // the radio
    g.fillStyle = '#0b0620'; g.fillRect(0, 0, W, H); glow(g, 270, 260, 420, [0, 'rgba(130,60,255,.8)'], [1, 'rgba(40,10,90,0)']); glow(g, 860, 420, 420, [0, 'rgba(0,220,200,.45)'], [1, 'rgba(0,60,90,0)']);
    g.fillStyle = '#150a34'; g.beginPath(); g.ellipse(262, 300, 128, 168, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(150, 210); g.lineTo(158, 96); g.lineTo(238, 156); g.lineTo(288, 156); g.lineTo(368, 96); g.lineTo(374, 210); g.fill(); for (const x of [208, 316]) { g.fillStyle = '#ffcf33'; g.beginPath(); g.arc(x, 226, 50, 0, 7); g.fill(); g.fillStyle = '#0b0620'; g.beginPath(); g.arc(x + 4, 228, 25, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 14, 216, 8, 0, 7); g.fill(); } g.fillStyle = '#ff7a2f'; g.beginPath(); g.moveTo(244, 256); g.lineTo(280, 256); g.lineTo(262, 298); g.fill();
    g.strokeStyle = '#ff3d8b'; g.lineWidth = 17; g.beginPath(); g.arc(262, 214, 146, Math.PI * 1.03, Math.PI * 1.97); g.stroke(); g.fillStyle = '#ff3d8b'; for (const x of [98, 392]) { g.beginPath(); g.roundRect(x, 186, 36, 96, 14); g.fill(); } g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 4; for (let k = 0; k < 4; k++) for (let i = 0; i < 5 - k % 2; i++) { g.beginPath(); g.arc(188 + i * 37 + (k % 2) * 18, 330 + k * 30, 17, .2, 2.94); g.stroke(); }
    text(g, 'NIGHT OWL', 710, 210, `900 94px ${heavy}`, '#fff', 0, 520); text(g, '88', 710, 366, `900 178px ${heavy}`, '#2ef2d6', 0, 520); text(g, 'THE CITY, AFTER HOURS', 710, 438, `600 31px ${sans}`, '#ffcf33', 6, 520);
  },
  (g, W, H) => { // noodles
    g.fillStyle = grad(g, 0, 0, W, H, [0, '#d8191f'], [1, '#7f0712']); g.fillRect(0, 0, W, H); g.globalAlpha = .10; g.fillStyle = '#ffd86b'; for (let y = 0; y < 9; y++) for (let x = 0; x < 18; x++) { g.beginPath(); g.arc(x * 64 + (y % 2) * 32, y * 64 + 20, 30, Math.PI, 0); g.lineWidth = 6; g.strokeStyle = '#ffd86b'; g.stroke(); } g.globalAlpha = 1;
    glow(g, 736, 250, 300, [0, 'rgba(255,190,90,.6)'], [1, 'rgba(255,100,40,0)']); g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = 17; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(636 + i * 66, 236); g.bezierCurveTo(600 + i * 66, 180, 690 + i * 66, 140, 640 + i * 66, 60); g.stroke(); }
    g.fillStyle = '#ffe3a1'; g.beginPath(); g.ellipse(736, 272, 200, 44, 0, 0, 7); g.fill(); g.strokeStyle = '#f0b545'; g.lineWidth = 7; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(566 + i * 30, 270); g.bezierCurveTo(590 + i * 28, 240, 600 + i * 28, 306, 626 + i * 27, 268); g.stroke(); } for (const [x, r] of [[676, 30], [806, 26]]) { g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(x, 264, r * 1.2, r * .74, 0, 0, 7); g.fill(); g.fillStyle = '#ff9f1c'; g.beginPath(); g.ellipse(x, 263, r * .58, r * .38, 0, 0, 7); g.fill(); } g.fillStyle = '#2f8f3a'; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(600 + hash(i, 1) * 270, 256 + hash(i, 2) * 34, 5, 0, 7); g.fill(); }
    g.fillStyle = grad(g, 0, 272, 0, 440, [0, '#14213d'], [1, '#0a1020']); g.beginPath(); g.moveTo(534, 272); g.bezierCurveTo(560, 420, 640, 446, 736, 446); g.bezierCurveTo(832, 446, 912, 420, 938, 272); g.bezierCurveTo(850, 330, 622, 330, 534, 272); g.fill(); g.strokeStyle = '#d9a35a'; g.lineWidth = 11; g.beginPath(); g.moveTo(760, 256); g.lineTo(1000, 96); g.moveTo(790, 266); g.lineTo(1018, 130); g.stroke();
    text(g, 'TENPENNY', 262, 176, `900 82px ${heavy}`, '#fff1c9', 0, 440); text(g, 'NOODLE', 262, 262, `900 82px ${heavy}`, '#ffd23f', 0, 440); text(g, 'open till you are', 262, 338, `italic 500 42px ${serif}`, '#fff1c9', 0, 440); text(g, '46TH ST · DOWN THE STAIRS', 262, 420, `700 25px ${sans}`, '#ffd23f', 4, 420);
  },
];
export const NEWS = ['HALE TOWER VOTE PUSHED BACK A THIRD TIME', 'CITY SAYS SUBWAY DELAYS “BASICALLY A TRADITION NOW”', 'PIGEON RIDES L TRAIN TO WORK, GETS OFF AT BEDFORD', 'CAB MEDALLION PRICES HIT 20-YEAR LOW', 'DOLLAR SLICE NOW $1.75, MAYOR CALLS FOR CALM', 'RAIN BY EVENING, UMBRELLAS $5 UNTIL IT STARTS, THEN $20', 'KOREATOWN BAR NAMED BEST PLACE TO MIND YOUR OWN BUSINESS', 'RAT SEEN PAYING FOR OWN BAGEL', 'PIER 17 DEVELOPERS DENY EVERYTHING, INCLUDING THE PIER'];

export class Screens {
  constructor(root, v) { this.root = root; this.v = v; this.live = false; this.glow = 0; }

  _make() {
    this.live = true; const sheet = (w, h, L, cols, cw, ch) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); L.forEach((f, i) => { g.save(); g.translate(i % cols * cw, Math.floor(i / cols) * ch); g.beginPath(); g.rect(0, 0, cw, ch); g.clip(); f(g, cw, ch); g.restore(); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t; };
    this.tT = picture('tall', () => sheet(2048, 1024, TALL, 4, 512, 1024)); this.tW = picture('wide', () => sheet(2048, 1024, WIDE, 2, 1024, 512));
    this.tN = picture('ticker', () => { const c = document.createElement('canvas'); c.width = 4096; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 4096, 256); g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `700 50px ${sans}`; let x = 30, row = 0; for (const n of [...NEWS, ...NEWS].slice(0, 16)) { const w = g.measureText(n).width; if (x + w > 4040) { if (++row > 3) break; x = 30; } g.fillStyle = '#fff'; g.fillText(n, x, row * 64 + 34); g.fillStyle = '#888'; g.fillText('◆', x + w + 34, row * 64 + 34); x += w + 110; } const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.flipY = false; return t; }); this.tN.wrapS = THREE.RepeatWrapping;
    const g3 = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, .5), m = lit(new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: .35, metalness: .2 }), (s) => {
      Object.assign(s.uniforms, { tT: { value: this.tT }, tW: { value: this.tW }, tN: { value: this.tN }, tZ: { value: this.v.noise } });
      s.vertexShader = 'attribute vec4 aTint; flat varying vec4 vT; varying vec3 vL; flat varying vec2 vS;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aTint; vL = vec3(position.xy + vec2(0.5, 0.0), normal.z); vS = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        flat varying vec4 vT; varying vec3 vL; flat varying vec2 vS; uniform sampler2D tT, tW, tN, tZ;
        float r1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        vec3 made(vec2 p, float kind, float s, float t) {                         // pictures that are only ever sums
          vec3 a = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + r1(s))), b = 0.5 + 0.5 * cos(6.2832 * (vec3(0.1, 0.42, 0.72) + r1(s + 3.0)));
          if (kind < 0.5) { vec3 c = a * 0.10; for (int i = 0; i < 5; i++) { float f = float(i), y = 0.5 + 0.34 * sin(p.x * (1.3 + f * 0.35) + t * (0.35 + 0.1 * f) + f * 1.9 + s) ; float w = 0.058 + 0.050 * sin(p.x * 2.1 + f + t * 0.4), g = (p.y - y) / w; c += mix(a, b, f / 4.0) * exp(-g * g) * 0.85; } return c; }
          if (kind < 1.5) { vec2 q = p - vec2(vS.x / vS.y * 0.5, 0.5); float d = length(q), r = fract(d * 3.2 - t * 0.35); return mix(a * 0.15, b, smoothstep(0.55, 0.5, r) * smoothstep(0.0, 0.05, r)) * (0.55 + 0.6 * smoothstep(1.1, 0.0, d)); }
          if (kind < 2.5) { vec2 g = p * vec2(9.0, 9.0); vec2 c = floor(g), f = fract(g); float h = r1(c.x * 7.1 + s), lvl = 0.25 + 0.65 * abs(sin(t * (1.1 + h * 2.3) + h * 20.0)) * (0.6 + 0.4 * sin(t * 0.7 + c.x)); return (c.y / 9.0 < lvl ? mix(b, a, c.y / 9.0) : a * 0.05) * smoothstep(0.0, 0.08, f.x) * smoothstep(1.0, 0.92, f.x) * smoothstep(0.0, 0.12, f.y) * smoothstep(1.0, 0.88, f.y); }
          vec2 g = p * 6.0; vec2 c = floor(g); float h = r1(c.x + c.y * 17.0 + s), k = floor(t * 0.8 + h * 5.0); return mix(a, b, r1(h * 91.0 + k)) * (0.35 + 0.65 * r1(h * 37.0 + k)) ;
        }`)
        .replace('#include <color_fragment>', `vec3 sE = vec3(0.0); float roughS = 0.35;
          if (vL.z > 0.5) {
            float as = vS.x / vS.y, t = uTime + vT.y * 60.0, hold = 7.0 + 5.0 * r1(vT.y * 31.0), slot = floor(t / hold), f = fract(t / hold) * hold; vec2 u = vec2(vL.x, 1.0 - vL.y), e = min(u, 1.0 - u) * vS; vec3 c;
            if (vT.x > 2.5) { vec2 q = vec2(u.x * vS.x / vS.y * 0.0156 + uTime * 0.0125 + vT.y, (floor(vT.y * 3.99) + clamp(u.y, 0.03, 0.97)) * 0.25); c = texture2D(tN, q).rgb * (vT.z < 0.5 ? vec3(1.0, 0.36, 0.05) : vec3(1.0, 0.95, 0.9)) + vec3(0.012, 0.006, 0.004); }
            else for (int k = 0; k < 2; k++) {                                                               // this one, and the one wiping in over it
              float n = slot + float(k), id = floor(r1(n * 3.7 + vT.y * 97.0) * (vT.x > 1.5 ? 3.99 : 5.4)); if (k == 1 && f < hold - 0.8) break; float zoom = 1.0 + 0.05 * (k == 0 ? f / hold : 0.0); vec2 q = (u - 0.5) / zoom + 0.5; vec3 d;
              if (vT.x > 1.5 || id > 3.5 || (vT.x < 0.5 ? as < 0.36 || as > 0.68 : as < 1.45 || as > 2.75)) d = made(vec2(u.x * as, 1.0 - u.y), floor(r1(n + vT.y * 13.0) * 3.99), n + vT.y * 50.0, uTime);
              else if (vT.x < 0.5) { float w = clamp(as * 2.0, 0.93, 1.0), h = clamp(0.5 / as, 0.96, 1.0); q = 0.5 + (q - 0.5) * vec2(w, h); d = texture(tT, vec2((q.x + id) * 0.25, q.y), uBias).rgb; }
              else { float w = clamp(as * 0.5, 0.95, 1.0), h = clamp(2.0 / as, 0.93, 1.0); q = 0.5 + (q - 0.5) * vec2(w, h); d = texture(tW, (q + vec2(mod(id, 2.0), floor(id * 0.5))) * 0.5, uBias).rgb; }
              if (k == 0) c = d; else { float w = (f - hold + 0.8) / 0.8; c = mix(c, d, step(r1(vT.y * 5.0 + slot) < 0.5 ? u.x : 1.0 - u.y, w)); }
            }
            c = pow(max(c, vec3(0.0)), vec3(1.12)); vec2 px = vL.xy * vS / 0.034; float fw = max(fwidth(px.x), fwidth(px.y)); vec2 g = abs(fract(px) - 0.5); float dots = mix(smoothstep(0.52, 0.30, length(g)) * 1.9, 1.0, smoothstep(0.25, 0.7, fw));  // separate lamps, if you walk right up
            vec2 mod_ = abs(fract(vL.xy * vS / 0.96) - 0.5) * 0.96; float seam = 1.0 - 0.10 * smoothstep(0.474, 0.480, max(mod_.x, mod_.y));
            float face = smoothstep(0.10, 0.16, min(e.x, e.y)); sE = c * dots * seam * face * mix(2.1, 1.35, uNight) * (0.72 + 0.56 * vT.w); diffuseColor.rgb = vec3(0.02); oid_ = -0.045;
          }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += sE;');
    }, 'screen');
    this.geo = g3; this.mat = m; this.pool = new Pool(this.root, g3, m, 260, { order: 4 }); this.pool.mesh.layers.enable(2);
  }
  _free() { if (!this.live) return; this.live = false; this.root.remove(this.pool.mesh); this.geo.dispose(); this.mat.dispose(); this.pool.mesh.dispose(); for (const t of [this.tT, this.tW, this.tN]) t.dispose(); this.pool = this.tT = this.tW = this.tN = null; }

  /** Where screens can hang: street walls that look onto the square. */
  _hang(squares) {
    const p = this.pool; p.begin(); this.list = [];
    for (const e of squares) { const W = e.walls; if (!W) continue; for (let i = 0; i < W.length; i += WN) {
      const [x, y, z, tx, tz, L, top, st, sd, , , , v0] = W.subarray(i, i + WN); if (L < 6 || top < 13 || v0 > 4) continue; const mx = x + tx * L / 2, mz = z + tz * L / 2, d = toSquare(mx, mz); if (d > 70) continue;
      const nx = -tz, nz = tx, s = clamp((mx - A[0]) * DX + (mz - A[1]) * DZ, 0, LEN), ex = A[0] + DX * s - mx, ez = A[1] + DZ * s - mz, in_ = d > 8 ? (ex * nx + ez * nz) / d : 0, end = Math.abs(nx * DX + nz * DZ); if (in_ < .25 && !(end > .75 && d < 34)) continue;
      const h = (k, j = 0) => hash(sd * 1.7 + Math.round(mx) * .31, k, j), yaw = Math.atan2(nx, nz), n = L > 34 ? 3 : L > 19 ? 2 : 1, lim = Math.min(top - .8, end > .75 && d < 34 ? 74 : 20 + h(1) * 34) * (1 - .25 * clamp((d - 40) / 30, 0, 1));
      if (L > 14 && h(2) < .5) p.add(x + tx * L / 2 + nx * .1, y + 5.2, z + tz * L / 2 + nz * .1, yaw, L * .94, 1.15, .7, 3, h(3), h(4), .8);
      for (let c = 0; c < n; c++) { const w = L / n - .9, u = L * (c + .5) / n; let v = 6.8 + h(5, c) * 1.6, k = 0; while (v + 4 < lim && k < 6 && p.n < p.cap) { let r = h(6 + k, c), H, kind; if (w < 8.5) { kind = 0; H = w * (r < .4 ? 1.15 : 2); } else if (r < .28) { kind = 2; H = w * .55; } else { kind = 1; H = w * (.5 + .16 * h(7 + k, c)); } if (v + H > lim) H = lim - v; if (H < 3.2) break; if (kind === 0 && w / H > 1.35) kind = 1; if (r > .12) p.add(x + tx * u + nx * .06, y + v, z + tz * u + nz * .06, yaw, w * (.9 + .1 * h(8 + k, c)), H, .55 + .5 * h(9 + k, c), kind, h(10 + k, c), 0, h(11 + k, c)); v += H + .5 + 2.2 * h(12 + k, c) * h(13 + k, c); k++; } }
    } }
    p.end();
  }
  update(pos, squares, fresh, dt) {
    const d = toSquare(pos.x, pos.z); if (d < 430 && !this.live && !this.v.lost) { this._make(); fresh = true; } else if (d > 620 && this.live) this._free();
    if (this.live && fresh) this._hang(squares); this.glow = this.live ? clamp(1 - (d - 45) / 60, 0, 1) : 0; U.uGlow.value = this.glow * (U.uNight.value * .95 + .05);
  }
}
