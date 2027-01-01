// The colour of a clear sky, worked out from how sunlight scatters in air, haze and ozone.
// It is done once while the game loads: a small block of colours by direction from the sun, height above the horizon and height of the sun.
// The simulation decides the colours and how they differ around the horizon; the hand-set table in render.js still decides how bright the sky is,
// so the camera and the street lighting stay balanced.
import * as THREE from 'three';

const R0 = 6360e3, R1 = 6420e3, AIR = [5.8e-6, 13.5e-6, 33.1e-6], HAZE = 4e-6, OZONE = [.65e-6, 1.88e-6, .085e-6], G_ = .76;
const W = 32, H = 20, SUNS = [-18, -12, -9, -7, -5.5, -4, -3, -2, -1, 0, 1, 2, 3.5, 5, 7.5, 10, 15, 22, 32, 46], D = SUNS.length, RAD = Math.PI / 180;
export const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
const cut = (y, m, R) => { const b = y * m, d = b * b - y * y + R * R; return d < 0 ? null : [-b - Math.sqrt(d), -b + Math.sqrt(d)]; };   // where a ray from height y, rising by m, meets a ball
const thick = (h, o) => { o[0] = Math.exp(-h / 8000); o[1] = Math.exp(-h / 1200); o[2] = Math.max(0, 1 - Math.abs(h - 25000) / 15000); return o; };

/** How rich the colours may get. Left alone, the blue and violet of dusk come out far stronger than a camera or an eye sees them. */
const RICH = [[-18, .72], [-7, .72], [-2, .74], [1, .84], [4, .97], [12, 1.06]], rate = (e) => { let i = 0; while (i < RICH.length - 2 && e > RICH[i + 1][0]) i++; const [a, b] = [RICH[i], RICH[i + 1]], t = Math.min(1, Math.max(0, (e - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; };

export class Atmos {
  /** bright(sunHeight) -> [overhead, horizon] brightness to match. */
  constructor(bright) {
    this._paths(); const f = this.f = new Float32Array(W * H * D * 3), c = [0, 0, 0];
    for (let k = 0; k < D; k++) {
      const row = new Float32Array(H), se = SUNS[k] * RAD, rich = rate(SUNS[k]);
      for (let j = 0; j < H; j++) { const el = Math.max((j / (H - 1)) ** 2 * Math.PI / 2, .004); for (let i = 0; i < W; i++) { this._look(i / (W - 1) * Math.PI, el, se, c); const n = (i + W * (j + H * k)) * 3, l = lum(...c), green = c[1] - (c[0] + c[2]) / 2; if (green > 0) c[1] -= green * .45;
        const warm = (Math.cos(i / (W - 1) * Math.PI) * .5 + .5) ** 2 * Math.exp(-((el / .42) ** 2)), mauve = c[2] > c[0] && c[0] > c[1] ? (c[0] - c[1]) * (1 - warm) : 0, rr = rich + (1.22 - rich) * warm; c[0] -= mauve * .78; c[1] += mauve * .10;   // glowing by the sun, calm and blue elsewhere
        for (let q = 0; q < 3; q++) f[n + q] = Math.max(0, l + (c[q] - l) * rr); row[j] += l / W; } }
      const [tz, th] = bright(SUNS[k]), jh = Math.round(Math.sqrt(3 / 90) * (H - 1)), a = Math.log(tz / row[H - 1]), b = Math.log(th / row[jh]), m = (a + b) / 2;
      for (let j = 0; j < H; j++) { const w = Math.pow(1 - Math.sin((j / (H - 1)) ** 2 * Math.PI / 2), 3.2), s = Math.exp(m * .3 + (a + (b - a) * w) * .7);
        for (let i = 0; i < W; i++) { const n = (i + W * (j + H * k)) * 3, r = lum(f[n], f[n + 1], f[n + 2]) / row[j], g = s * Math.pow(r, -.35); let l = lum(f[n], f[n + 1], f[n + 2]) * g; const soft = l > 1.1 ? (1.1 + (l - 1.1) / (1 + (l - 1.1) * .8)) / l : 1; for (let q = 0; q < 3; q++) f[n + q] *= g * soft; } }
    }
    const h = new Uint16Array(W * H * D * 4); for (let n = 0; n < W * H * D; n++) { for (let q = 0; q < 3; q++) h[n * 4 + q] = THREE.DataUtils.toHalfFloat(f[n * 3 + q]); h[n * 4 + 3] = 15360; }
    const t = this.tex = new THREE.Data3DTexture(h, W, H, D); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  }
  /** How much air, haze and ozone the sunlight crosses to reach a height, by the angle it comes in at. */
  _paths() {
    const A = 32, B = 128, q = [0, 0, 0]; this.P = [];
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) {
      const y = R0 + (i / (A - 1)) ** 2 * 60000 + 1, m = -.35 + 1.35 * j / (B - 1), g = cut(y, m, R0); if (g && g[0] > 0) { this.P.push(null); continue; }
      const L = cut(y, m, R1)[1], s = [0, 0, 0]; for (let k = 0; k < 20; k++) { const t = L * (k + .5) / 20; thick(Math.sqrt(y * y + t * t + 2 * y * t * m) - R0, q); for (let c = 0; c < 3; c++) s[c] += q[c] * L / 20; } this.P.push(s);
    }
  }
  _look(az, el, se, o) {
    const sy = Math.sin(se), sx = Math.cos(se), dy = Math.sin(el), dx = Math.cos(el) * Math.cos(az), dz = Math.cos(el) * Math.sin(az), mu = dx * sx + dy * sy, y0 = R0 + 50, L = cut(y0, dy, R1)[1], n = 20, g2 = G_ * G_;
    const pA = .0597 * (1 + mu * mu), pH = .1194 * (1 - g2) * (1 + mu * mu) / ((2 + g2) * Math.pow(1 + g2 - 2 * G_ * mu, 1.5)), od = [0, 0, 0], q = [0, 0, 0]; let t0 = 0; o[0] = o[1] = o[2] = 0;
    for (let k = 0; k < n; k++) {
      const t1 = L * ((k + 1) / n) ** 2, t = (t0 + t1) / 2, ds = t1 - t0; t0 = t1; const px = dx * t, py = y0 + dy * t, pz = dz * t, r = Math.sqrt(px * px + py * py + pz * pz), h = r - R0, m = (px * sx + py * sy) / r; thick(h, q); for (let c = 0; c < 3; c++) od[c] += q[c] * ds / 2;
      const i = Math.round(Math.sqrt(Math.min(1, Math.max(0, h / 60000))) * 31), ff = (m + .35) / 1.35 * 127, j = Math.min(126, Math.floor(ff)), u = ff - j, a = j < 0 ? null : this.P[i * 128 + j], b = j < 0 ? null : this.P[i * 128 + j + 1], S = b ? (a ? a.map((v, c) => v + (b[c] - v) * u) : b) : null;
      const again = .018 * Math.exp(-Math.max(0, -Math.asin(Math.max(-1, Math.min(1, m)))) * 28) * (.35 + .65 * Math.min(1, Math.max(0, m + .12) * 3));   // light that has bounced more than once
      for (let c = 0; c < 3; c++) { const see = Math.exp(-(AIR[c] * od[0] + HAZE * 1.1 * od[1] + OZONE[c] * od[2])), sun = S ? Math.exp(-(AIR[c] * S[0] + HAZE * 1.1 * S[1] + OZONE[c] * S[2])) : 0; o[c] += ds * see * (q[0] * AIR[c] * (pA * sun + again * [.55, .8, 1][c]) + q[1] * HAZE * (pH * sun + again * [.8, .9, 1][c])); od[c] += q[c] * ds / 2; }
    }
    o[0] += 1e-9; o[1] += 1.2e-9; o[2] += 2.4e-9;
  }
  /** Sun height in degrees -> place along the block, 0..D-1. */
  layer(el) { if (el <= SUNS[0]) return 0; for (let k = 1; k < D; k++) if (el < SUNS[k]) return k - 1 + (el - SUNS[k - 1]) / (SUNS[k] - SUNS[k - 1]); return D - 1; }
  /** The colour in one direction: az from the sun (0..1 = 0..180 degrees), up = height above the horizon in degrees, k = layer(). */
  at(az, up, k, o) { const x = az * (W - 1), y = Math.sqrt(up / 90) * (H - 1), i = Math.min(W - 2, x | 0), j = Math.min(H - 2, y | 0), l = Math.min(D - 2, k | 0), s = [0, 0, 0];
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) { const w = (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j) * (c ? k - l : 1 - k + l), n = (i + a + W * (j + b + H * (l + c))) * 3; for (let q = 0; q < 3; q++) s[q] += w * this.f[n + q]; } return o.setRGB(s[0], s[1], s[2]); }
}
/** Reads the block in a shader: v = direction, away = level direction to the sun, k = place along the block 0..1. */
export const ATMOS = `vec3 clearSky(highp sampler3D t, vec3 v, vec2 away, float k) { float a = acos(clamp(dot(normalize(v.xz + 1e-6), away), -1.0, 1.0)) * 0.31831, e = sqrt(asin(clamp(v.y, 0.0, 1.0)) * 0.63662); return texture(t, vec3((a * ${W - 1}.0 + 0.5) / ${W}.0, (e * ${H - 1}.0 + 0.5) / ${H}.0, k)).rgb; }`;
export const slot = (k) => (k + .5) / D;
